"""Read and write case data. Callers open the transaction."""

from dataclasses import asdict, is_dataclass
from datetime import date
from decimal import Decimal

from psycopg.types.json import Jsonb

from app.checks import Check, run_all
from app.extract.values import Value, settle
from app.reading import REQUIRED, Reading
from app.result import assess
from app.transactions import Transaction, from_values, keep_categories


def plain(value):
    """Turn a result into JSON. Money stays exact, as text."""
    if is_dataclass(value):
        return plain(asdict(value))
    if isinstance(value, dict):
        return {k: plain(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [plain(v) for v in value]
    if isinstance(value, (Decimal, date)):
        return str(value)
    return value


def audit(conn, case_id, action, **detail):
    conn.execute(
        "INSERT INTO audit_events (case_id, action, detail) VALUES (%s, %s, %s)",
        [case_id, action, Jsonb(plain(detail))],
    )


def get_case(conn, case_id, lock=False):
    query = "SELECT * FROM cases WHERE id = %s" + (" FOR UPDATE" if lock else "")
    return conn.execute(query, [case_id]).fetchone()


def bump(conn, case_id, **changes):
    """Change the case and move its version on. Column names come from code only."""
    sets = "".join(f", {name} = %({name})s" for name in changes)
    row = conn.execute(
        f"UPDATE cases SET version = version + 1{sets} WHERE id = %(id)s RETURNING version",
        {**changes, "id": case_id},
    ).fetchone()
    return row["version"]


def latest_result(conn, case_id):
    """The current calculation, or None if the case has not been read since its last change."""
    row = conn.execute(
        "SELECT r.data FROM results r JOIN cases c ON c.id = r.case_id"
        " WHERE r.case_id = %s AND c.status IN ('review', 'closed') AND c.reading IS NOT NULL"
        " ORDER BY r.id DESC LIMIT 1",
        [case_id],
    ).fetchone()
    return row["data"] if row else None


def current_memo(conn, case_id):
    """(result id, result, memo or None) for the calculation in force, or None."""
    return conn.execute(
        "SELECT r.id AS result_id, r.data AS result, m.data AS memo FROM results r"
        " JOIN cases c ON c.id = r.case_id LEFT JOIN memos m ON m.result_id = r.id"
        " WHERE r.case_id = %s AND c.status IN ('review', 'closed') AND c.reading IS NOT NULL"
        " ORDER BY r.id DESC LIMIT 1",
        [case_id],
    ).fetchone()


def save_memo(conn, case_id, result_id, sections):
    conn.execute(
        "INSERT INTO memos (case_id, result_id, data) VALUES (%s, %s, %s)"
        " ON CONFLICT (result_id) DO NOTHING",
        [case_id, result_id, Jsonb({"sections": sections})],
    )


def dismissals(conn, case_id):
    rows = conn.execute("SELECT flag_key, reason FROM dismissals WHERE case_id = %s", [case_id])
    return {r["flag_key"]: r["reason"] for r in rows}


def clear_reading(conn, case_id):
    """Forget what was read, because the documents changed. History stays."""
    for table in ("case_values", "transactions", "dismissals"):
        conn.execute(f"DELETE FROM {table} WHERE case_id = %s", [case_id])


def save_values(conn, case_id, values):
    with conn.cursor() as cursor:
        cursor.executemany(
            "INSERT INTO case_values (case_id, key, value, is_number, text, status, reason,"
            " problem, officer, document, page, box)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)"
            " ON CONFLICT (case_id, key) DO UPDATE SET value = excluded.value,"
            " is_number = excluded.is_number, status = excluded.status,"
            " reason = excluded.reason, officer = excluded.officer",
            [
                (
                    case_id,
                    v.key,
                    None if v.value is None else str(v.value),
                    isinstance(v.value, Decimal),
                    v.text,
                    v.status,
                    v.reason,
                    v.problem,
                    v.officer,
                    v.document,
                    v.page,
                    None if v.box is None else Jsonb(list(v.box)),
                )
                for v in values.values()
            ],
        )


def load_values(conn, case_id):
    values = {}
    for row in conn.execute("SELECT * FROM case_values WHERE case_id = %s ORDER BY id", [case_id]):
        value = row["value"]
        if value is not None and row["is_number"]:
            value = Decimal(value)
        values[row["key"]] = Value(
            row["key"],
            value,
            row["text"],
            row["status"],
            row["reason"],
            row["document"],
            row["page"],
            None if row["box"] is None else tuple(row["box"]),
            row["problem"],
            row["officer"],
        )
    return values


def stored(assessment, checks, dismissed):
    """A calculation in the form it is kept, which is also what the memo reads."""
    data = plain(assessment)
    data["checks"] = plain(checks)
    data["flags"] = [
        {
            **plain(f),
            "title": f.title,
            "rule": f.rule,
            "question": f.question,
            "dismissed": f.key in dismissed,
            "dismissal_reason": dismissed.get(f.key),
        }
        for f in assessment.flags
    ]
    return data


def save_assessment(conn, case_id, assessment, checks, dismissed):
    data = stored(assessment, checks, dismissed)
    conn.execute("INSERT INTO results (case_id, data) VALUES (%s, %s)", [case_id, Jsonb(data)])


def save_transactions(conn, case_id, rows):
    conn.execute("DELETE FROM transactions WHERE case_id = %s", [case_id])
    with conn.cursor() as cursor:
        cursor.executemany(
            "INSERT INTO transactions VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            [
                (case_id, t.key, t.day, t.narration, t.debit, t.credit, t.category, t.sorted_by)
                for t in rows
            ],
        )


def load_transactions(conn, case_id):
    rows = conn.execute("SELECT * FROM transactions WHERE case_id = %s", [case_id])
    return {
        r["key"]: Transaction(
            r["key"],
            r["day"],
            r["narration"],
            r["debit"],
            r["credit"],
            r["category"],
            r["sorted_by"],
        )
        for r in rows
    }


def store_reading(conn, case_id, reading):
    """Replace what was read before. Sorting and assessing come after."""
    clear_reading(conn, case_id)
    context = {
        **reading.context,
        "missing_documents": reading.missing_documents,
        "unused_files": [str(f).replace("\\", "/").split("/")[-1] for f in reading.unused_files],
    }
    save_values(conn, case_id, reading.values)
    conn.execute("UPDATE cases SET reading = %s WHERE id = %s", [Jsonb(context), case_id])


def set_step(conn, case_id, step):
    """Progress only, so the case version does not move."""
    conn.execute("UPDATE cases SET step = %s WHERE id = %s", [step, case_id])


def save_error(conn, case_id, message):
    """A failed run ends in ERROR and never leaves an earlier result showing."""
    clear_reading(conn, case_id)
    bump(conn, case_id, status="error", step=None, reading=None, error=message)
    audit(conn, case_id, "error", message=message)


def queue_job(conn, case_id, kind):
    """A resume already waiting will see the newest data, so one is enough."""
    conn.execute(
        "INSERT INTO jobs (case_id, kind) SELECT %(case)s, %(kind)s::text WHERE %(kind)s = 'run'"
        " OR NOT EXISTS (SELECT 1 FROM jobs WHERE case_id = %(case)s AND kind = 'resume'"
        " AND status = 'queued')",
        {"case": case_id, "kind": kind},
    )


def drain_model_calls(conn, case_id, gateway):
    """Save the calls made so far and forget them."""
    save_model_calls(conn, case_id, gateway.calls)
    gateway.calls.clear()


def save_model_calls(conn, case_id, calls):
    with conn.cursor() as cursor:
        cursor.executemany(
            "INSERT INTO model_calls (case_id, task, model, cached, ok, seconds, tokens, error)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            [
                (
                    case_id,
                    c["task"],
                    c["model"],
                    c["cached"],
                    c["ok"],
                    c.get("seconds"),
                    c.get("tokens"),
                    c.get("error"),
                )
                for c in calls
            ],
        )


def reassess(conn, case):
    """Run checks, flags and policy again after an officer's change. No model is called."""
    case_id, context = case["id"], case["reading"]
    values = load_values(conn, case_id)
    checks: list[Check] = run_all(values, context)
    settle(values, checks)
    reading = Reading(
        values=values,
        checks=checks,
        missing_documents=[k for k in REQUIRED if k in context["missing_documents"]],
        context=context,
    )
    earlier = {
        key: (t.narration, t.credit > 0, t.category, t.sorted_by)
        for key, t in load_transactions(conn, case_id).items()
    }
    rows = keep_categories(from_values(values)[0], earlier)
    dismissed = dismissals(conn, case_id)
    assessment = assess(reading, rows, dismissed=set(dismissed))
    save_values(conn, case_id, values)
    save_transactions(conn, case_id, rows)
    save_assessment(conn, case_id, assessment, checks, dismissed)
    return assessment
