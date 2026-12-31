"""The memo: every number comes from code, and unsupported sentences are refused."""

import json
import re

import pytest
from api_helpers import post
from test_api_case import Writer, assessed_case, change, work

from app.llm import Gateway, ModelError
from app.memo import Draft, Sentence, draft, problem
from app.memo_facts import Fact, rupees

KNOWN = {"amount": Fact("amount", "Amount requested", "₹42,500", ["application.amount_requested"])}


@pytest.mark.parametrize(
    "text, facts",
    [
        ("The business asks for 42500.", ["amount"]),
        ("The business asks for ₹{amount}.", ["amount"]),
        ("It has traded for three years.", ["amount"]),
        ("The business asks for {total}.", ["total"]),
        ("The business asks for {amount}.", []),
        ("The business asks for {amount}.", ["amount", "other"]),
        ("The business asks for {amount.", ["amount"]),
        ("This loan should be approved.", ["amount"]),
    ],
)
def test_an_unsound_sentence_is_refused(text, facts):
    assert problem(Sentence(text=text, facts=facts), KNOWN)


def test_a_sound_sentence_passes():
    assert problem(Sentence(text="One request is for {amount}.", facts=["amount"]), KNOWN) is None


class Replies:
    """A gateway that gives these sentences in turn."""

    def __init__(self, *texts):
        self.texts, self.asked = list(texts), []

    def ask(self, task, instructions, content, answer):
        self.asked.append(json.loads(content))
        text = self.texts.pop(0)
        if text is None:
            raise ModelError("down")
        sentence = {"text": text, "facts": ["amount"]}
        return Draft(sections=[{"id": "request", "sentences": [sentence]}])


def written(gateway):
    return draft({"request": ("Request", list(KNOWN.values()))}, lambda: gateway)


def test_a_refused_section_is_asked_for_once_more():
    gateway = Replies("Asks for 5.", "Asks for {amount}.")
    assert written(gateway)["request"] == [
        {"text": "Asks for ₹42,500.", "sources": ["application.amount_requested"]}
    ]
    assert "types a number" in gateway.asked[1]["rejected_last_time"]["request"][0]


def test_two_failures_or_no_model_leave_the_fixed_sentence():
    gateway = Replies("Asks for 5.", "Asks for 6.")
    assert written(gateway) == {} and len(gateway.asked) == 2
    assert written(Replies(None)) == {}


@pytest.mark.parametrize(
    "amount, shown",
    [("0", "₹0"), ("999", "₹999"), ("4250000", "₹42,50,000"), ("-1234.5", "−₹1,234.50")],
)
def test_money_is_grouped_the_indian_way(amount, shown):
    assert rupees(amount) == shown


def sections(client, url):
    return {s["id"]: s for s in client.get(f"{url}/memo").json()["sections"]}


def test_the_memo_is_written_and_its_sources_exist(client, tmp_path):
    url = assessed_case(client, tmp_path, "B04")
    memo = sections(client, url)
    assert list(memo) == [
        "request",
        "result",
        "strengths",
        "concerns",
        "ratios",
        "bank",
        "sales",
        "loans",
        "loan_amount",
        "flags",
        "questions",
    ]
    assert memo["request"]["written_by"] == "model"
    assert memo["result"]["sentences"][0]["text"] == "On record: Refer."
    assert memo["flags"]["rows"][0]["cells"][2] == "Open"
    assert memo["questions"]["sentences"]
    assert any(r["cells"][-1] == "Seen in the bank, not listed" for r in memo["loans"]["rows"])

    keys = {v["key"] for v in client.get(f"{url}/values").json()}
    keys |= {t["key"] for t in client.get(f"{url}/transactions").json()}
    for part in memo.values():
        for item in part["sentences"] + part["rows"]:
            assert set(item["sources"]) <= keys
    assert not any(re.search("[{}]", s["text"]) for p in memo.values() for s in p["sentences"])


def test_a_change_gets_a_new_memo_and_a_decision_is_shown(client, tmp_path):
    url = assessed_case(client, tmp_path, "B04")
    flag = client.get(f"{url}/findings").json()["flags"][0]
    version = client.get(url).json()["version"]
    body = {"version": version, "reason": "Family chit fund"}
    post(client, f"{url}/flags/{flag['key']}", json=body)
    assert client.get(f"{url}/memo").status_code == 404  # the old memo is out of date
    work()
    assert sections(client, url)["flags"]["rows"][0]["cells"][2] == "Dismissed: Family chit fund"

    version = client.get(url).json()["version"]
    body = {"version": version, "decision": "refer", "reason": "Visit first"}
    post(client, f"{url}/decision", json=body)
    work()
    assert client.get(f"{url}/memo").json()["decision"]["reason"] == "Visit first"
    assert client.get(url).json()["step"] == "closed"


def test_no_memo_while_values_are_in_doubt(client, tmp_path):
    url = assessed_case(client, tmp_path, "B10")
    assert client.get(f"{url}/memo").status_code == 404
    for item in client.get(f"{url}/values", params={"status": "escalated"}).json():
        change(client, url, item, action="confirm")
    work()
    assert client.get(f"{url}/memo").status_code == 200


def test_without_a_model_the_memo_uses_fixed_sentences(client, tmp_path):
    class NoMemo(Writer):
        def generate(self, model, instructions, content, schema):
            if "credit memo" in instructions:
                raise ValueError("no model")
            return super().generate(model, instructions, content, schema)

    url = assessed_case(client, tmp_path, "B01", gateway=Gateway(NoMemo(), "fake"))
    memo = sections(client, url)
    assert {memo[k]["written_by"] for k in ("request", "result", "bank")} == {"template"}
    assert memo["request"]["sentences"][0]["text"] == "Business: B01."
    assert client.get(url).json()["result"] == "WITHIN_POLICY"
