from decimal import Decimal

import pytest

from app import calc
from app.calc import Figure
from app.rules import apply_policy


@pytest.mark.parametrize(
    "rule, metric, value, outcome",
    [
        ("P1", "years_in_business", "3", "PASS"),
        ("P1", "years_in_business", "2", "REFER"),
        ("P1", "years_in_business", "1.9", "OUTSIDE_POLICY"),
        ("P2", "current_ratio", "1.25", "PASS"),
        ("P2", "current_ratio", "1.249999", "REFER"),
        ("P2", "current_ratio", "0.999", "OUTSIDE_POLICY"),
        ("P3", "tol_to_tnw", "3.0", "PASS"),
        ("P3", "tol_to_tnw", "4.5", "REFER"),
        ("P3", "tol_to_tnw", "4.51", "OUTSIDE_POLICY"),
        ("P4", "interest_coverage", "1.25", "REFER"),
        ("P5", "returned_payments", "6", "REFER"),
        ("P5", "returned_payments", "7", "OUTSIDE_POLICY"),
        ("P6", "largest_sales_gap", "0.15", "PASS"),
        ("P6", "largest_sales_gap", "0.36", "OUTSIDE_POLICY"),
        ("P7", "cash_deposit_share", "0.30", "PASS"),
        ("P7", "cash_deposit_share", "0.99", "REFER"),
        ("P8", "undisclosed_loans", "1", "REFER"),
    ],
)
def test_limits(rule, metric, value, outcome):
    assert apply_policy({metric: Figure(Decimal(value))})[rule] == outcome


def test_missing_is_not_assessed_and_never_passes():
    assert set(apply_policy({}).values()) == {None}


@pytest.mark.parametrize(
    "rule, metric, reason, outcome",
    [
        ("P2", "current_ratio", calc.NOT_COMPUTABLE, "REFER"),
        ("P3", "tol_to_tnw", calc.TNW_NOT_POSITIVE, "OUTSIDE_POLICY"),
        ("P4", "interest_coverage", calc.NO_INTEREST, "PASS"),
    ],
)
def test_figures_without_a_number(rule, metric, reason, outcome):
    assert apply_policy({metric: Figure(reason=reason)})[rule] == outcome


def test_a_missing_balance_sheet_value_is_not_treated_as_zero():
    sheet = {"inventory": Decimal(10), "receivables": None}
    assert calc.balance_sheet_totals(sheet)["current_assets"] is None
    assert calc.ratios(sheet, {}, None)["current_ratio"].reason == calc.MISSING


@pytest.mark.parametrize("unknown, verified", [("10", True), ("10.01", False)])
def test_too_many_unknown_credits_leaves_comparison_unverified(unknown, verified):
    d = Decimal
    got = calc.sales_comparison(
        revenue=d(100),
        gst_taxable_sales=d(100),
        gst_tax=d(5),
        receivables=d(0),
        previous_receivables=d(0),
        adjusted=d(105),
        unknown_credits=d(unknown),
        all_credits=d(100),
    )
    assert got["verified"] is verified
    assert (got["largest_sales_gap"].value is not None) is verified
