"""Repeated requests, outdated edits and refused input."""

from concurrent.futures import ThreadPoolExecutor

import psycopg
import pytest
from api_helpers import pdf, post, upload

from app.db import connect, migrate, store


def new_case(client, name="Test Traders"):
    return post(client, "/cases", json={"name": name}).json()


def test_migrations_can_run_again(client):
    with connect() as conn:
        migrate(conn)
    assert client.get("/health").json() == {"status": "ok"}


def test_a_repeated_request_is_done_once(client):
    first = post(client, "/cases", "same", json={"name": "A"})
    again = post(client, "/cases", "same", json={"name": "A"})
    assert (first.status_code, again.status_code) == (201, 201)
    assert first.json() == again.json()
    assert len(client.get("/cases").json()) == 1


def test_the_same_request_sent_twice_at_once_is_done_once(client):
    with ThreadPoolExecutor(4) as pool:
        replies = list(
            pool.map(lambda _: post(client, "/cases", "k", json={"name": "A"}), range(4))
        )
    assert {r.status_code for r in replies} == {201}
    assert len(client.get("/cases").json()) == 1


def test_a_key_cannot_be_reused_for_something_else(client):
    post(client, "/cases", "same", json={"name": "A"})
    assert post(client, "/cases", "same", json={"name": "B"}).status_code == 422


def test_a_post_needs_a_key(client):
    assert client.post("/cases", json={"name": "A"}).status_code == 422


def test_an_outdated_run_is_refused_and_can_be_retried(client):
    case = new_case(client)
    upload(client, case["id"], "application.pdf", pdf())
    url = f"/cases/{case['id']}/run"
    old = post(client, url, "run", json={"version": case["version"]})
    assert old.status_code == 409
    current = old.json()["detail"]["version"]
    assert post(client, url, "run", json={"version": current}).status_code == 202


def test_a_run_is_queued_only_once(client, database_url):
    case = new_case(client)
    upload(client, case["id"], "application.pdf", pdf())
    version = client.get(f"/cases/{case['id']}").json()["version"]
    url = f"/cases/{case['id']}/run"
    post(client, url, "run", json={"version": version})
    post(client, url, "run", json={"version": version})
    assert post(client, url, json={"version": version + 1}).status_code == 409
    with connect() as conn:
        assert conn.execute("SELECT count(*) AS n FROM jobs").fetchone()["n"] == 1
    assert upload(client, case["id"], "more.pdf", pdf("Balance Sheet")).status_code == 409


def test_uploads_are_checked(client):
    case_id = new_case(client)["id"]
    assert upload(client, case_id, "a.pdf", b"not a pdf").status_code == 422
    assert upload(client, case_id, "a.pdf", b"%PDF-broken").status_code == 422
    assert upload(client, case_id, "a.pdf", b"%PDF-" + b"0" * 5 * 1024 * 1024).status_code == 413
    assert upload(client, case_id, "a.pdf", pdf(pages=31)).status_code == 422
    assert upload(client, 999, "a.pdf", pdf()).status_code == 404
    assert client.get(f"/cases/{case_id}").json()["documents"] == []


def test_the_same_file_is_stored_once_and_a_new_one_replaces_it(client):
    case_id = new_case(client)["id"]
    content = pdf()
    assert upload(client, case_id, "a.pdf", content).json()["added"] is True
    assert upload(client, case_id, "b.pdf", content).json()["added"] is False
    assert upload(client, case_id, "a.pdf", pdf("Balance Sheet")).json()["added"] is True
    shown = client.get(f"/cases/{case_id}").json()
    assert [(d["name"], d["kind"]) for d in shown["documents"]] == [("a.pdf", "balance_sheet")]
    assert "application" in shown["missing_documents"]


def test_a_page_is_served_as_an_image(client):
    case_id = new_case(client)["id"]
    document = upload(client, case_id, "a.pdf", pdf()).json()
    page = client.get(f"/cases/{case_id}/documents/{document['id']}/pages/1")
    assert page.content.startswith(b"\x89PNG")
    assert client.get(f"/cases/{case_id}/documents/{document['id']}/pages/2").status_code == 404
    other = new_case(client, "Other")["id"]
    assert client.get(f"/cases/{other}/documents/{document['id']}/pages/1").status_code == 404


def test_history_cannot_be_changed(client, database_url):
    new_case(client)
    for statement in ("UPDATE audit_events SET action = 'x'", "DELETE FROM audit_events"):
        with connect() as conn, pytest.raises(psycopg.errors.RaiseException):
            conn.execute(statement)


def test_a_failed_run_shows_error_and_no_earlier_result(client, database_url):
    case_id = new_case(client)["id"]
    with connect() as conn:
        store.save_error(conn, case_id, "model unavailable")
        store.save_model_calls(
            conn, case_id, [{"task": "t", "model": "fake", "cached": False, "ok": False}]
        )
    shown = client.get(f"/cases/{case_id}").json()
    assert (shown["status"], shown["result"]) == ("error", "ERROR")
    assert client.get(f"/cases/{case_id}/findings").status_code == 404
