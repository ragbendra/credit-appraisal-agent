"""The pauses, failures and resuming after the worker is killed."""

import os
import subprocess
import sys
import time
from pathlib import Path

from api_helpers import post, upload
from test_api_case import assessed_case, change, value, work

from app.db import connect
from app.llm import Gateway, Transient
from app.worker import MAX_ATTEMPTS, claim, run_next, session, unlock
from eval.generator.pdfs import render
from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import build
from eval.tests.test_run import Perfect


def query(sql, *args):
    with connect() as conn:
        return conn.execute(sql, args).fetchall()


def new_case(client, tmp_path, leave_out=()):
    """An uploaded B01 case with a run requested."""
    render(build(BUILDING_CASES[0]), tmp_path / "pdfs")
    case_id = post(client, "/cases", json={"name": "B01"}).json()["id"]
    for path in sorted((tmp_path / "pdfs").iterdir()):
        if path.name not in leave_out:
            upload(client, case_id, path.name, path.read_bytes())
    run(client, case_id)
    return case_id


def run(client, case_id):
    version = client.get(f"/cases/{case_id}").json()["version"]
    assert post(client, f"/cases/{case_id}/run", json={"version": version}).status_code == 202


def state(client, case_id):
    shown = client.get(f"/cases/{case_id}").json()
    return shown["status"], shown["step"], shown["result"]


def test_it_pauses_for_the_decision_then_locks(client, tmp_path):
    url = assessed_case(client, tmp_path, "B01")
    case_id = int(url.rsplit("/", 1)[1])
    assert state(client, case_id) == ("review", "decision", "WITHIN_POLICY")
    version = client.get(url).json()["version"]
    body = {"version": version, "decision": "refer", "reason": "Visit first"}
    post(client, f"{url}/decision", json=body)
    work()
    assert state(client, case_id) == ("closed", "closed", "WITHIN_POLICY")


def test_it_pauses_for_a_missing_document_and_resumes_the_same_run(client, tmp_path):
    case_id = new_case(client, tmp_path, leave_out=("loan_list.pdf",))
    work()
    assert state(client, case_id) == ("draft", "documents", None)

    run(client, case_id)  # asked again without the file, it waits again
    work()
    assert state(client, case_id) == ("draft", "documents", None)

    upload(client, case_id, "loan_list.pdf", (tmp_path / "pdfs" / "loan_list.pdf").read_bytes())
    run(client, case_id)
    work()
    assert state(client, case_id) == ("review", "decision", "WITHIN_POLICY")
    assert len({r["thread"] for r in query("SELECT thread FROM jobs")}) == 1


def test_it_pauses_until_doubtful_values_are_settled(client, tmp_path):
    url = assessed_case(client, tmp_path, "B10")
    case_id = int(url.rsplit("/", 1)[1])
    assert state(client, case_id) == ("review", "verify", "INSUFFICIENT_INFORMATION")
    doubtful = client.get(f"{url}/values", params={"status": "escalated"}).json()
    change(client, url, doubtful[0], action="confirm")
    work()
    assert state(client, case_id)[1] == "verify"
    for item in doubtful[1:]:
        change(client, url, item, action="confirm")
    work()
    assert state(client, case_id) == ("review", "decision", "REFER")


def test_a_correction_keeps_how_each_row_was_sorted(client, tmp_path):
    url = assessed_case(client, tmp_path, "B01")
    before = client.get(f"{url}/transactions").json()
    change(client, url, value(client, url, "application.expected_sales"), action="confirm")
    assert client.get(f"{url}/transactions").json() == before
    assert {"rule", "model"} == {t["sorted_by"] for t in before}


class Down:
    def generate(self, *args):
        raise Transient("503")


def test_a_model_failure_ends_in_error(client, tmp_path):
    case_id = new_case(client, tmp_path)
    gateway = Gateway(Down(), "fake", sleep=lambda seconds: None)
    with session(lambda: gateway) as (conn, graph):
        assert run_next(conn, graph)
    assert state(client, case_id) == ("error", None, "ERROR")
    assert [c["ok"] for c in query("SELECT ok FROM model_calls")] == [False, False, False]
    run(client, case_id)  # and it can be run again
    work()
    assert state(client, case_id) == ("review", "decision", "WITHIN_POLICY")


def test_a_job_that_is_being_worked_on_is_left_alone(client, tmp_path):
    new_case(client, tmp_path)
    with connect() as first, connect() as second:
        job = claim(first)
        assert job and claim(second) is None
        unlock(first, job["case_id"])
        assert claim(second)["id"] == job["id"]


def test_a_job_that_keeps_dying_is_given_up(client, tmp_path):
    case_id = new_case(client, tmp_path)
    with connect() as conn:
        conn.execute("UPDATE jobs SET status = 'running', attempts = %s", [MAX_ATTEMPTS])
    work()
    assert state(client, case_id) == ("error", None, "ERROR")


# A worker that reads the documents and then hangs while sorting, until it is killed.
HANGING_WORKER = """
import sys, time
from pathlib import Path
from app.llm import Gateway
from app.worker import run_next, session
from eval.tests.test_run import Perfect

class Hangs(Perfect):
    def generate(self, model, instructions, content, schema):
        if instructions.startswith("Sort bank transactions"):
            Path(sys.argv[1]).touch()
            time.sleep(600)
        return super().generate(model, instructions, content, schema)

gateway = Gateway(Hangs(), "fake")
with session(lambda: gateway) as (conn, graph):
    run_next(conn, graph)
"""


def test_a_killed_worker_is_resumed_without_reading_again(client, tmp_path):
    case_id = new_case(client, tmp_path)
    marker = tmp_path / "sorting"
    root = Path(__file__).resolve().parents[2]
    env = {**os.environ, "PYTHONPATH": os.pathsep.join([str(root / "backend"), str(root)])}
    process = subprocess.Popen([sys.executable, "-c", HANGING_WORKER, str(marker)], env=env)
    try:
        deadline = time.monotonic() + 120
        while not marker.exists():
            assert process.poll() is None and time.monotonic() < deadline, "worker did not hang"
            time.sleep(0.1)
        assert state(client, case_id)[:2] == ("running", "sorting")
    finally:
        process.kill()
        process.wait()

    reads = "SELECT count(*) AS n FROM model_calls WHERE task <> 'sort_transactions'"
    before = query(reads)[0]["n"]
    assert before > 0
    deadline = time.monotonic() + 10  # the database frees the dead worker's lock
    gateway = Gateway(Perfect(), "fake")
    with session(lambda: gateway) as (conn, graph):
        while not run_next(conn, graph):
            assert time.monotonic() < deadline, "the job stayed locked"
            time.sleep(0.1)

    assert state(client, case_id) == ("review", "decision", "WITHIN_POLICY")
    assert query(reads)[0]["n"] == before
    assert query("SELECT status, attempts FROM jobs") == [{"status": "done", "attempts": 2}]
