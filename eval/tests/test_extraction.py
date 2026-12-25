"""The product's extraction, run on the building PDFs with a model that never errs.

This shows the code around the model is right. It says nothing about a real model.
"""

import json
import re

import pytest

from app.llm import Gateway
from app.reading import read_case
from app.result import assess
from app.transactions import from_values, sort_transactions
from eval.generator.pdfs import LABELS, render
from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import build
from eval.measure.score import score

FIELD_OF = {label: key for key, label in LABELS.items()} | {
    "Business name": "business_name",
    "PAN": "pan",
    "Years in business": "years_in_business",
    "Loan amount requested": "amount_requested",
    "Expected sales next year": "expected_sales",
    "Taxable sales": "taxable_sales",
    "Tax": "tax",
    "Lender": "lender",
    "Monthly EMI": "monthly_emi",
    "Outstanding": "outstanding",
}


class PerfectModel:
    def generate(self, model, instructions, content, schema):
        if "column headings" in instructions:
            if "Txn Date" in content:
                return json.dumps(
                    {
                        "date": "Txn Date",
                        "narration": "Particulars",
                        "balance": "Balance",
                        "amount": "Amount",
                        "direction": "Dr/Cr",
                    }
                ), 0
            return json.dumps(
                {
                    "date": "Date",
                    "narration": "Narration",
                    "debit": "Debit",
                    "credit": "Credit",
                    "balance": "Balance",
                }
            ), 0
        rows = [
            line.split(" | ")
            for line in re.findall(r"^.* \| .*$", content.split("TABLE ROWS")[1], re.M)
        ]
        header, found = rows[0], []
        for row in rows[1:]:
            if row[0] == "Total":
                continue
            for column, text in zip(header, row):
                if header[0] == "Field" and column == "Value":
                    field = FIELD_OF[row[0]]
                elif header[0] == "Particulars" and column != "Particulars":
                    field = FIELD_OF[row[0]]
                elif header[0] in ("Month", "Lender") and column in FIELD_OF:
                    field = FIELD_OF[column]
                else:
                    continue
                found.append(
                    {"field": field, "label": row[0], "column": column, "text": text, "page": 1}
                )
        return json.dumps({"values": found}), 0


@pytest.fixture(scope="module")
def readings(tmp_path_factory):
    cases, results = [], {}
    for scenario in BUILDING_CASES:
        case = build(scenario)
        folder = tmp_path_factory.mktemp(case["case_id"])
        render(case, folder)
        results[case["case_id"]] = read_case(
            sorted(folder.glob("*.pdf")), Gateway(PerfectModel(), "fake")
        )
        cases.append(case)
    return cases, results


def test_every_value_is_read(readings):
    cases, results = readings
    answers = {
        case_id: {
            "case_id": case_id,
            "result": "",
            "flags": [],
            "values": {k: {"value": v.value, "status": v.status} for k, v in r.values.items()},
        }
        for case_id, r in results.items()
    }
    report = score(cases, answers)
    measures = report["measures"]
    assert [f for f in report["failures"] if f["kind"] == "value"] == []
    assert measures["field_accuracy"]["ratio"] == 1
    assert measures["bank_cell_accuracy"]["ratio"] == 1
    assert measures["silent_error_rate"]["count"] == 0
    assert measures["escalation_rate"]["met"]


def test_only_the_planted_problems_fail_a_check(readings):
    failed = {
        case_id: sorted(c.id for c in r.checks if not c.ok) for case_id, r in readings[1].items()
    }
    assert failed.pop("B09") == ["bank_months"]
    assert failed.pop("B10") == ["balance_sheet:2025-26", "bank_rows"]
    assert all(v == [] for v in failed.values()), failed


def test_every_read_value_has_a_place_on_a_page(readings):
    for reading in readings[1].values():
        assert reading.missing_documents == [] and reading.unused_files == []
        for value in reading.values.values():
            if value.value is not None:
                width, height = reading.pages[value.document][value.page - 1]
                x0, top, x1, bottom = value.box
                assert 0 <= x0 < x1 <= width and 0 <= top < bottom <= height, value.key


def assessed(readings, case_id):
    reading = readings[1][case_id]
    rows = from_values(reading.values)[0]
    truth = next(c for c in readings[0] if c["case_id"] == case_id)
    known = {
        r["narration"]: r["category"]
        for m in truth["documents"]["bank_statement"]
        for r in m["rows"]
    }

    class Sorter:
        def generate(self, model, instructions, content, schema):
            lines = [line.split(" | ") for line in content.splitlines()]
            return json.dumps(
                {"items": [{"id": int(i), "category": known[n]} for i, _, n in lines]}
            ), 0

    sort_transactions(rows, Gateway(Sorter(), "fake"))
    return truth, reading, rows, assess(reading, rows)


@pytest.mark.parametrize("case_id", [s["case_id"] for s in BUILDING_CASES])
def test_flags_rules_and_result_match_the_truth(readings, case_id):
    truth, _, _, got = assessed(readings, case_id)
    expected = truth["expected"]
    assert [f.id for f in got.flags] == expected["flags"]
    assert got.rules == expected["rules"]
    assert got.result == expected["result"], got.reasons
    if expected["adjusted_credits"] is not None:
        assert got.bank["adjusted_credits"] == expected["adjusted_credits"]


def test_b10_is_referred_once_the_officer_confirms(readings):
    truth, reading, rows, _ = assessed(readings, "B10")
    before = {k: v.status for k, v in reading.values.items()}
    for value in reading.values.values():
        if value.status == "escalated":
            value.status = "confirmed"
    try:
        assert assess(reading, rows).result == truth["expected"]["result_if_confirmed"]
    finally:
        for key, status in before.items():
            reading.values[key].status = status


def test_a_model_that_sorts_nothing_cannot_give_a_clean_result(readings):
    reading = readings[1]["B01"]
    rows = from_values(reading.values)[0]

    class Unsure:
        def generate(self, model, instructions, content, schema):
            return json.dumps({"items": []}), 0

    sort_transactions(rows, Gateway(Unsure(), "fake"))
    assert assess(reading, rows).result == "INSUFFICIENT_INFORMATION"


def test_dismissing_the_hidden_loan_also_clears_the_loan_rule(readings):
    _, reading, rows, got = assessed(readings, "B04")
    after = assess(reading, rows, dismissed={got.flags[0].key})
    assert (after.rules["P8"], after.result) == ("PASS", "WITHIN_POLICY")
