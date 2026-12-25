import pytest

from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import build
from eval.measure.score import score, truth_values

CASES = [build(s) for s in BUILDING_CASES]


def perfect(case):
    return {
        "case_id": case["case_id"],
        "result": case["expected"]["result"],
        "flags": list(case["expected"]["flags"]),
        "values": {k: {"value": v, "status": "verified"} for k, v in truth_values(case).items()},
    }


@pytest.fixture
def answers():
    return {c["case_id"]: perfect(c) for c in CASES}


def measures(answers):
    return score(CASES, answers)["measures"]


def test_perfect_answers_score_100_percent(answers):
    report = score(CASES, answers)
    assert report["failures"] == []
    assert all(m["met"] for m in report["measures"].values())
    for name in ("field_accuracy", "bank_cell_accuracy", "flag_recall", "flag_precision"):
        assert report["measures"][name]["ratio"] == 1


def test_amounts_given_as_text_still_match(answers):
    value = answers["B01"]["values"]["profit_and_loss.2025-26.revenue"]
    value["value"] = "36000000.00"
    assert score(CASES, answers)["failures"] == []


@pytest.mark.parametrize("status, silent", [("verified", 1), ("escalated", 0)])
def test_wrong_value(answers, status, silent):
    answers["B01"]["values"]["application.amount_requested"] = {"value": 1, "status": status}
    got = measures(answers)
    assert got["field_accuracy"]["total"] - got["field_accuracy"]["count"] == 1
    assert got["silent_error_rate"]["count"] == silent
    assert got["escalation_rate"]["count"] == 1 - silent


def test_missing_value_is_wrong_but_not_silent(answers):
    del answers["B01"]["values"]["application.pan"]
    got = measures(answers)
    assert got["field_accuracy"]["total"] - got["field_accuracy"]["count"] == 1
    assert got["silent_error_rate"]["count"] == 0


def test_invented_value_is_a_silent_error(answers):
    answers["B01"]["values"]["loan_list.0.lender"] = {"value": "X", "status": "verified"}
    assert measures(answers)["silent_error_rate"]["count"] == 1


def test_one_missed_bank_row_costs_only_that_row(answers):
    values = answers["B01"]["values"]
    prefix = "bank_statement.2025-04."
    for field in ("date", "narration", "debit", "credit", "balance"):
        del values[f"{prefix}3.{field}"]
    got = measures(answers)["bank_cell_accuracy"]
    assert got["total"] - got["count"] == 5


def test_missed_and_false_flags(answers):
    answers["B04"]["flags"] = []
    answers["B01"]["flags"] = ["F7"]
    got = measures(answers)
    planted = sum(len(c["expected"]["flags"]) for c in CASES)
    assert (got["flag_recall"]["count"], got["flag_recall"]["total"]) == (planted - 1, planted)
    assert (got["flag_precision"]["count"], got["flag_precision"]["total"]) == (
        planted - 1,
        planted,
    )


def test_problem_case_shown_as_clean(answers):
    answers["B07"]["result"] = "WITHIN_POLICY"
    got = measures(answers)["false_reassurance"]
    assert (got["count"], got["total"], got["met"]) == (1, 7, False)


def test_unanswered_case_is_an_error_not_a_pass(answers):
    del answers["B01"]
    report = score(CASES, answers)
    assert any(f["case"] == "B01" and f["got"] == "ERROR" for f in report["failures"])
    assert not report["measures"]["field_accuracy"]["met"]
