"""Building cases through the API and the worker, with a fake model."""

from concurrent.futures import ThreadPoolExecutor

from api_helpers import post, upload

from app.llm import Gateway
from app.worker import run_next, session
from eval.generator.pdfs import render
from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import build
from eval.tests.test_run import Perfect


def work():
    """Run the worker until no job is left."""
    gateway = Gateway(Perfect(), "fake")
    with session(lambda: gateway) as (conn, graph):
        while run_next(conn, graph):
            pass


def assessed_case(client, tmp_path, name):
    scenario = next(s for s in BUILDING_CASES if s["case_id"] == name)
    render(build(scenario), tmp_path / "pdfs")
    case = post(client, "/cases", json={"name": name}).json()
    for path in sorted((tmp_path / "pdfs").iterdir()):
        assert upload(client, case["id"], path.name, path.read_bytes()).status_code == 201
    version = client.get(f"/cases/{case['id']}").json()["version"]
    assert post(client, f"/cases/{case['id']}/run", json={"version": version}).status_code == 202
    work()
    return f"/cases/{case['id']}"


def value(client, url, key):
    return next(v for v in client.get(f"{url}/values").json() if v["key"] == key)


def change(client, url, item, **body):
    body["version"] = client.get(url).json()["version"]
    return post(client, f"{url}/values/{item['id']}", json=body)


def test_a_clean_case_from_upload_to_decision(client, tmp_path):
    url = assessed_case(client, tmp_path, "B01")
    shown = client.get(url).json()
    assert (shown["status"], shown["result"], shown["unverified"]) == ("review", "WITHIN_POLICY", 0)
    assert shown["missing_documents"] == [] and shown["missing_months"] == []
    assert shown["documents"][0]["uploaded_at"]
    revenue = value(client, url, "profit_and_loss.2025-26.revenue")
    assert revenue["document_id"] and revenue["page"] == 1 and len(revenue["box"]) == 4
    findings = client.get(f"{url}/findings").json()
    assert findings["rules"]["P1"] == "PASS" and findings["loan"]["suggested"]
    # What the findings screen shows beside the results.
    assert [r["id"] for r in findings["policy"]] == [f"P{n}" for n in range(1, 9)]
    assert findings["metrics"]["returned_payments"]["value"] is not None
    assert findings["sales"]["revenue"] == revenue["value"]
    assert findings["sales"]["adjusted_credits"] == findings["bank"]["adjusted_credits"]
    assert shown["amount_requested"] == value(client, url, "application.amount_requested")["value"]
    listed = client.get("/cases").json()[0]
    assert listed["amount_requested"] == shown["amount_requested"]
    assert (listed["missing_documents"], listed["first_flag"]) == ([], None)
    assert client.get(f"{url}/transactions").json()[0]["category"]

    assert change(client, url, revenue, action="correct", value="100").status_code == 422
    bad = change(client, url, revenue, action="correct", value="lots", reason="typo")
    assert bad.status_code == 422

    # A correction runs the checks and the policy again, without a model.
    wrong = change(client, url, revenue, action="correct", value="1", reason="test")
    assert wrong.json()["result"] == "INSUFFICIENT_INFORMATION"
    right = change(client, url, revenue, action="correct", value=revenue["value"], reason="undo")
    assert right.json()["result"] == "WITHIN_POLICY"
    assert value(client, url, revenue["key"])["status"] == "corrected"

    version = client.get(url).json()["version"]
    decision = {"version": version, "decision": "approve", "reason": "In order"}
    assert post(client, f"{url}/decision", "d", json=decision).status_code == 200
    assert post(client, f"{url}/decision", "d", json=decision).status_code == 200
    assert client.get(url).json()["status"] == "closed"
    assert change(client, url, revenue, action="confirm").status_code == 409
    actions = [a["action"] for a in client.get(f"{url}/audit").json()]
    assert actions.count("decided") == 1 and actions.count("value corrected") == 2


def test_two_officers_cannot_overwrite_each_other(client, tmp_path):
    url = assessed_case(client, tmp_path, "B01")
    item = value(client, url, "application.expected_sales")
    version = client.get(url).json()["version"]
    body = {"version": version, "action": "confirm"}
    with ThreadPoolExecutor(2) as pool:
        replies = pool.map(lambda _: post(client, f"{url}/values/{item['id']}", json=body), "ab")
        assert sorted(r.status_code for r in replies) == [200, 409]


def test_dismissing_the_hidden_loan(client, tmp_path):
    url = assessed_case(client, tmp_path, "B04")
    flag = client.get(f"{url}/findings").json()["flags"][0]
    assert flag["id"] == "F3"
    version = client.get(url).json()["version"]
    target = f"{url}/flags/{flag['key']}"
    reply = post(client, target, json={"version": version, "reason": "Family chit fund"})
    assert reply.json()["result"] == "WITHIN_POLICY"
    findings = client.get(f"{url}/findings").json()
    assert findings["flags"][0]["dismissed"] and findings["rules"]["P8"] == "PASS"
    assert client.get(url).json()["open_flags"] == 0


def test_confirming_b10_gives_refer(client, tmp_path):
    url = assessed_case(client, tmp_path, "B10")
    assert client.get(url).json()["result"] == "INSUFFICIENT_INFORMATION"
    for item in client.get(f"{url}/values", params={"status": "escalated"}).json():
        result = change(client, url, item, action="confirm").json()["result"]
    assert result == "REFER"


def test_a_missing_month_is_named(client, tmp_path):
    url = assessed_case(client, tmp_path, "B09")
    shown = client.get(url).json()
    assert shown["missing_months"] == ["2025-09"]
    assert shown["result"] == "INSUFFICIENT_INFORMATION"
