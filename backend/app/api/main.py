"""The HTTP API (PRD section 15).

Every POST needs an Idempotency-Key header. Changes to an assessed case also carry
the case version the officer was looking at, and are refused with 409 if it is old.
"""

import hashlib
import io
import json
import logging
from contextlib import asynccontextmanager
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Annotated, Any, Literal

import pdfplumber
import psycopg
from fastapi import Depends, FastAPI, File, Header, HTTPException, Response, UploadFile
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb
from pydantic import BaseModel, StringConstraints

from app import policy
from app.db import connect, migrate, store
from app.extract.documents import field_types
from app.extract.pdf import period_month, read_pdf
from app.extract.values import CONFIRMED, CORRECTED, parse_date, year_months
from app.llm import Gateway, ModelError
from app.money import parse_amount
from app.reading import REQUIRED
from app.rules import load_rules

log = logging.getLogger("api")

MAX_BYTES = 5 * 1024 * 1024
MAX_PAGES = 30

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class NewCase(BaseModel):
    name: Text


class Versioned(BaseModel):
    version: int


class ValueChange(Versioned):
    action: Literal["confirm", "correct"]
    value: str | None = None
    reason: Text | None = None


class Question(BaseModel):
    question: Text


class Dismissal(Versioned):
    reason: Text


class Decision(Versioned):
    decision: Literal["approve", "refer", "decline"]
    reason: Text


@asynccontextmanager
async def lifespan(app):
    with connect() as conn:
        migrate(conn)
    yield


app = FastAPI(title="SME Credit Appraisal Agent", lifespan=lifespan)


def database():
    with connect() as conn:
        yield conn


Db = Annotated[psycopg.Connection[Any], Depends(database)]
Key = Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)]


def once(conn, key, request, action, status=200):
    """Do the action once for each key. A repeat gets the first answer back.

    A refused request is rolled back with its key, so it can be tried again.
    """
    fingerprint = hashlib.sha256(json.dumps(request, default=str).encode()).hexdigest()
    with conn.transaction():
        new = conn.execute(
            "INSERT INTO idempotency_keys (key, request) VALUES (%s, %s)"
            " ON CONFLICT (key) DO NOTHING RETURNING key",
            [key, fingerprint],
        ).fetchone()
        if not new:
            stored = conn.execute("SELECT * FROM idempotency_keys WHERE key = %s", [key]).fetchone()
            if stored["request"] != fingerprint:
                raise HTTPException(422, "This Idempotency-Key was used for a different request")
            return JSONResponse(stored["response"], stored["status"])
        body = store.plain(action())
        conn.execute(
            "UPDATE idempotency_keys SET status = %s, response = %s WHERE key = %s",
            [status, Jsonb(body), key],
        )
    return JSONResponse(body, status)


def find(conn, case_id, lock=False):
    case = store.get_case(conn, case_id, lock)
    if not case:
        raise HTTPException(404, "No such case")
    return case


def check_version(case, version):
    if case["version"] != version:
        raise HTTPException(
            409,
            {"message": "The case changed. Reload it and try again.", "version": case["version"]},
        )


def assessed_case(conn, case_id, version):
    """Lock a case that the officer may still change."""
    case = find(conn, case_id, lock=True)
    check_version(case, version)
    if case["status"] != "review":
        raise HTTPException(409, f"The case is {case['status']}, so it cannot be changed")
    return case


def summary(conn, case):
    result = store.latest_result(conn, case["id"])
    unverified = conn.execute(
        "SELECT count(*) AS n FROM case_values WHERE case_id = %s AND status = 'escalated'",
        [case["id"]],
    ).fetchone()["n"]
    requested = conn.execute(
        "SELECT value FROM case_values WHERE case_id = %s AND key = 'application.amount_requested'",
        [case["id"]],
    ).fetchone()
    rows = conn.execute("SELECT kind FROM documents WHERE case_id = %s", [case["id"]])
    kinds = {row["kind"] for row in rows}
    open_flags = [f for f in result["flags"] if not f["dismissed"]] if result else []
    return {
        "amount_requested": requested and requested["value"],
        "missing_documents": [k for k in REQUIRED if k not in kinds],
        "first_flag": open_flags[0]["title"] if open_flags else None,
        "id": case["id"],
        "name": case["name"],
        "status": case["status"],
        "step": case["step"],
        "version": case["version"],
        "result": "ERROR" if case["status"] == "error" else result and result["result"],
        "open_flags": len(open_flags),
        "unverified": unverified,
        "decision": case["decision"],
        "created_at": case["created_at"].isoformat(),
    }


@app.get("/health")
def health(conn: Db):
    conn.execute("SELECT 1")
    return {"status": "ok"}


def model():
    """Makes a gateway when one is needed, so the API starts without a key."""
    return Gateway.from_env


@app.post("/policy/ask")
def ask_policy(body: Question, key: Key, conn: Db, gateway_factory=Depends(model)):
    """A question about the lending policy. It reads no case and changes none."""
    gateway = None
    try:
        gateway = gateway_factory()
        return once(
            conn,
            key,
            ["ask", body.question],
            lambda: policy.ask(conn, gateway, body.question),
        )
    except ModelError as error:
        log.warning("policy question failed: %s", error)
        raise HTTPException(503, "The model is not available. Try again later.") from error
    finally:
        if gateway:
            store.drain_model_calls(conn, None, gateway)


@app.post("/cases", status_code=201)
def create_case(body: NewCase, key: Key, conn: Db):
    def action():
        case = conn.execute("INSERT INTO cases (name) VALUES (%s) RETURNING *", [body.name])
        case = case.fetchone()
        store.audit(conn, case["id"], "created", name=body.name)
        return summary(conn, case)

    return once(conn, key, ["create", body.name], action, status=201)


@app.get("/cases")
def list_cases(conn: Db):
    cases = conn.execute("SELECT * FROM cases ORDER BY id DESC").fetchall()
    return [summary(conn, c) for c in cases]


@app.get("/cases/{case_id}")
def show_case(case_id: int, conn: Db):
    case = find(conn, case_id)
    documents = conn.execute(
        "SELECT id, name, kind, month, page_sizes, uploaded_at FROM documents"
        " WHERE case_id = %s ORDER BY id",
        [case_id],
    ).fetchall()
    job = conn.execute(
        "SELECT status, error FROM jobs WHERE case_id = %s AND kind = 'run'"
        " ORDER BY id DESC LIMIT 1",
        [case_id],
    ).fetchone()
    result = store.latest_result(conn, case_id)
    months = {d["month"] for d in documents if d["month"]}
    # The latest month uploaded says which financial year is expected.
    missing_months = []
    if months:
        year, month = map(int, max(months).split("-"))
        start = year if month >= 4 else year - 1
        missing_months = [m for m in year_months(f"{start}-00") if m not in months]
    return {
        **summary(conn, case),
        "documents": documents,
        "missing_months": missing_months,
        "job": job,
        "error": case["error"],
        "reasons": result["reasons"] if result else [],
        "decision_reason": case["decision_reason"],
    }


def inspect(content, name):
    """(kind, month, page sizes) of an uploaded PDF, or 422."""
    if not content.startswith(b"%PDF-"):
        raise HTTPException(422, "Only PDF files are accepted")
    try:
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            if len(pdf.pages) > MAX_PAGES:
                raise HTTPException(422, f"The file has more than {MAX_PAGES} pages")
        document = read_pdf(io.BytesIO(content), name)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(422, "The PDF could not be read") from error
    month = None
    if document.kind == "bank_statement":
        day = parse_date(period_month(document), ("%b %Y",))
        month = day.strftime("%Y-%m") if day else None
    return document.kind, month, document.sizes


@app.post("/cases/{case_id}/documents", status_code=201)
def upload(case_id: int, key: Key, conn: Db, file: Annotated[UploadFile, File()]):
    content = file.file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "The file is larger than 5 MB")
    name = (file.filename or "").replace("\\", "/").split("/")[-1].strip()
    if name in ("", ".", "..") or len(name) > 200:
        raise HTTPException(422, "The file needs a name of at most 200 characters")
    digest = hashlib.sha256(content).hexdigest()

    def action():
        case = find(conn, case_id, lock=True)
        if case["status"] in ("queued", "running", "closed"):
            raise HTTPException(409, f"The case is {case['status']}, so it cannot take files")
        kind, month, sizes = inspect(content, name)
        old = conn.execute(
            "SELECT * FROM documents WHERE case_id = %s AND (name = %s OR sha256 = %s)",
            [case_id, name, digest],
        ).fetchone()
        if old and old["sha256"] == digest:
            return {"id": old["id"], "name": old["name"], "kind": old["kind"], "added": False}
        # A new file with the same name replaces the old one.
        row = conn.execute(
            "INSERT INTO documents (case_id, name, sha256, kind, month, page_sizes, content)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s)"
            " ON CONFLICT (case_id, name) DO UPDATE SET sha256 = excluded.sha256,"
            " kind = excluded.kind, month = excluded.month, page_sizes = excluded.page_sizes,"
            " content = excluded.content, uploaded_at = now() RETURNING id",
            [case_id, name, digest, kind, month, Jsonb(sizes), content],
        ).fetchone()
        store.clear_reading(conn, case_id)
        store.bump(conn, case_id, status="draft", step=None, reading=None, error=None)
        store.audit(conn, case_id, "uploaded", name=name, sha256=digest)
        return {"id": row["id"], "name": name, "kind": kind, "added": True}

    return once(conn, key, ["upload", case_id, name, digest], action, status=201)


@app.get("/cases/{case_id}/documents/{document_id}/pages/{number}")
def page_image(case_id: int, document_id: int, number: int, conn: Db):
    """The real page, for showing where a value came from."""
    row = conn.execute(
        "SELECT content FROM documents WHERE id = %s AND case_id = %s", [document_id, case_id]
    ).fetchone()
    if not row:
        raise HTTPException(404, "No such document")
    with pdfplumber.open(io.BytesIO(row["content"])) as pdf:
        if not 1 <= number <= len(pdf.pages):
            raise HTTPException(404, "No such page")
        image = io.BytesIO()
        pdf.pages[number - 1].to_image(resolution=150).save(image, format="PNG")
    return Response(
        image.getvalue(), media_type="image/png", headers={"Cache-Control": "private, max-age=300"}
    )


@app.post("/cases/{case_id}/run", status_code=202)
def run(case_id: int, body: Versioned, key: Key, conn: Db):
    """Queue the case. The worker runs the pipeline."""

    def action():
        case = find(conn, case_id, lock=True)
        check_version(case, body.version)
        if case["status"] in ("queued", "running", "closed"):
            raise HTTPException(409, f"The case is already {case['status']}")
        if not conn.execute("SELECT 1 FROM documents WHERE case_id = %s", [case_id]).fetchone():
            raise HTTPException(422, "Upload at least one document first")
        store.queue_job(conn, case_id, "run")
        store.clear_reading(conn, case_id)
        version = store.bump(
            conn, case_id, status="queued", step="queued", reading=None, error=None
        )
        store.audit(conn, case_id, "run requested")
        return {"status": "queued", "version": version}

    return once(conn, key, ["run", case_id, body.version], action, status=202)


@app.get("/cases/{case_id}/values")
def list_values(case_id: int, conn: Db, status: str | None = None):
    find(conn, case_id)
    rows = conn.execute(
        "SELECT v.id, v.key, v.value, v.text, v.status, v.reason, d.id AS document_id,"
        " v.document, v.page, v.box, h.old_value, h.reason AS correction_reason"
        " FROM case_values v LEFT JOIN documents d"
        " ON d.case_id = v.case_id AND d.name = v.document"
        # The latest correction, shown beside the value it replaced.
        " LEFT JOIN LATERAL (SELECT old_value, reason FROM value_history"
        "   WHERE case_id = v.case_id AND key = v.key AND v.status = 'corrected'"
        "   AND action = 'correct' ORDER BY id DESC LIMIT 1) h ON true"
        " WHERE v.case_id = %(case)s AND (%(status)s::text IS NULL OR v.status = %(status)s)"
        " ORDER BY v.id",
        {"case": case_id, "status": status},
    ).fetchall()
    return [{**row, "type": value_type(row["key"])} for row in rows]


def value_type(key):
    """money, number, text or date."""
    parts = key.split(".")
    if parts[0] == "bank_statement":
        return {"date": "date", "narration": "text"}.get(parts[-1], "money")
    return field_types(parts[0])[parts[-1]]


def typed(key, text):
    """The officer's input as the right type, or 422."""
    kind, text = value_type(key), (text or "").strip()
    if kind == "money":
        value = parse_amount(text)
    elif kind == "number":
        try:
            value = Decimal(text)
            value = value if value.is_finite() else None
        except InvalidOperation:
            value = None
    elif kind == "date":
        try:
            value = date.fromisoformat(text).isoformat()
        except ValueError:
            value = None
    else:
        value = text if 0 < len(text) <= 500 else None
    if value is None:
        raise HTTPException(422, f"This is not a valid {kind}")
    return value


@app.post("/cases/{case_id}/values/{value_id}")
def change_value(case_id: int, value_id: int, body: ValueChange, key: Key, conn: Db):
    def action():
        case = assessed_case(conn, case_id, body.version)
        row = conn.execute(
            "SELECT key FROM case_values WHERE id = %s AND case_id = %s", [value_id, case_id]
        ).fetchone()
        if not row:
            raise HTTPException(404, "No such value")
        value = store.load_values(conn, case_id)[row["key"]]
        old = value.value
        if body.action == "correct":
            if not body.reason:
                raise HTTPException(422, "A correction needs a reason")
            value.value, value.officer = typed(value.key, body.value), CORRECTED
        else:
            if value.value is None:
                raise HTTPException(422, "There is no value to confirm. Correct it instead")
            value.officer = CONFIRMED
        value.status, value.reason = value.officer, None
        store.save_values(conn, case_id, {value.key: value})
        conn.execute(
            "INSERT INTO value_history (case_id, key, action, old_value, new_value, reason)"
            " VALUES (%s, %s, %s, %s, %s, %s)",
            [
                case_id,
                value.key,
                body.action,
                None if old is None else str(old),
                None if value.value is None else str(value.value),
                body.reason,
            ],
        )
        assessment = store.reassess(conn, case)
        version = store.bump(conn, case_id)
        store.audit(conn, case_id, f"value {value.officer}", key=value.key, reason=body.reason)
        store.queue_job(conn, case_id, "resume")
        return {"version": version, "result": assessment.result}

    request = ["value", case_id, value_id, body.model_dump()]
    return once(conn, key, request, action)


@app.get("/cases/{case_id}/findings")
def findings(case_id: int, conn: Db):
    find(conn, case_id)
    result = store.latest_result(conn, case_id)
    if not result:
        raise HTTPException(404, "The case has not been assessed yet")
    return {**result, "policy": load_rules()["rules"]}


@app.post("/cases/{case_id}/flags/{flag_key:path}")
def dismiss_flag(case_id: int, flag_key: str, body: Dismissal, key: Key, conn: Db):
    def action():
        case = assessed_case(conn, case_id, body.version)
        flags = store.latest_result(conn, case_id)["flags"]
        if flag_key not in {f["key"] for f in flags}:
            raise HTTPException(404, "No such flag")
        if flag_key in store.dismissals(conn, case_id):
            raise HTTPException(409, "The flag is already dismissed")
        conn.execute(
            "INSERT INTO dismissals (case_id, flag_key, reason) VALUES (%s, %s, %s)",
            [case_id, flag_key, body.reason],
        )
        assessment = store.reassess(conn, case)
        version = store.bump(conn, case_id)
        store.audit(conn, case_id, "flag dismissed", flag=flag_key, reason=body.reason)
        store.queue_job(conn, case_id, "resume")  # for the memo
        return {"version": version, "result": assessment.result}

    return once(conn, key, ["flag", case_id, flag_key, body.model_dump()], action)


@app.get("/cases/{case_id}/transactions")
def list_transactions(case_id: int, conn: Db):
    find(conn, case_id)
    rows = conn.execute(
        "SELECT key, day, narration, debit, credit, category, sorted_by FROM transactions"
        " WHERE case_id = %s ORDER BY day, key",
        [case_id],
    ).fetchall()
    return store.plain(rows)


@app.post("/cases/{case_id}/decision")
def decide(case_id: int, body: Decision, key: Key, conn: Db):
    """The officer's own decision. It locks the case."""

    def action():
        assessed_case(conn, case_id, body.version)
        version = store.bump(
            conn, case_id, status="closed", decision=body.decision, decision_reason=body.reason
        )
        conn.execute("UPDATE cases SET decided_at = now() WHERE id = %s", [case_id])
        store.audit(conn, case_id, "decided", decision=body.decision, reason=body.reason)
        store.queue_job(conn, case_id, "resume")
        return {"version": version, "status": "closed"}

    return once(conn, key, ["decision", case_id, body.model_dump()], action)


@app.get("/cases/{case_id}/memo")
def show_memo(case_id: int, conn: Db):
    """The draft memo of the calculation in force, and the officer's decision."""
    case = find(conn, case_id)
    current = store.current_memo(conn, case_id)
    if not current or not current["memo"]:
        raise HTTPException(404, "The memo is not ready")
    decided = case["decision"] and {
        "decision": case["decision"],
        "reason": case["decision_reason"],
        "decided_at": case["decided_at"].isoformat(),
    }
    return {
        "name": case["name"],
        "result": current["result"]["result"],
        "version": case["version"],
        "sections": current["memo"]["sections"],
        "decision": decided or None,
    }


@app.get("/cases/{case_id}/audit")
def audit_log(case_id: int, conn: Db):
    find(conn, case_id)
    rows = conn.execute(
        "SELECT action, detail, created_at FROM audit_events WHERE case_id = %s ORDER BY id",
        [case_id],
    ).fetchall()
    return [{**r, "created_at": r["created_at"].isoformat()} for r in rows]
