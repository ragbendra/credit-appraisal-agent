"""The code must agree with the cases worked by hand in eval/hand_cases.xlsx."""

from decimal import Decimal
from pathlib import Path

import openpyxl
import pytest

from app import calc
from app.calc import Figure
from app.result import decide
from app.rules import apply_policy

BOOK = openpyxl.load_workbook(
    Path(__file__).resolve().parents[2] / "eval" / "hand_cases.xlsx", data_only=True
)
SHEETS = ["Case 1", "Case 2", "Case 3"]

SHEET_KEYS = {
    "capital": "Capital",
    "reserves": "Reserves (negative = losses)",
    "long_term_borrowings": "Long-term borrowings",
    "short_term_bank_borrowings": "Short-term bank borrowings",
    "trade_payables": "Trade payables",
    "other_current_liabilities": "Other current liabilities",
    "current_portion_long_term_debt": "Current part of long-term debt",
    "intangible_assets": "Intangible assets",
    "related_party_loans": "Loans to related parties",
    "inventory": "Inventory",
    "receivables": "Receivables, this year",
    "cash": "Cash",
    "other_current_assets": "Other current assets",
}
PROFIT_KEYS = {
    "revenue": "Revenue, this year",
    "profit_before_tax": "Profit before tax",
    "interest": "Interest",
    "profit_after_tax": "Profit after tax",
}


def work(name):
    """Run the code on one sheet's inputs."""
    cells = {row[0]: row[1] for row in BOOK[name].iter_rows(max_col=2, values_only=True) if row[0]}

    def d(label):
        return Decimal(str(cells[label]))

    sheet = {key: d(label) for key, label in SHEET_KEYS.items()}
    profit = {key: d(label) for key, label in PROFIT_KEYS.items()}
    adjusted = calc.adjusted_credits(
        d("Total credits"), d("Own transfers in"), d("Loans received"), d("Reversals and returns")
    )
    sales = calc.sales_comparison(
        revenue=profit["revenue"],
        gst_taxable_sales=d("GST taxable sales"),
        gst_tax=d("GST tax"),
        receivables=sheet["receivables"],
        previous_receivables=d("Receivables, last year"),
        adjusted=adjusted,
        unknown_credits=d("Unknown credits"),
        all_credits=d("Total credits"),
    )
    ratios = calc.ratios(sheet, profit, d("Revenue, last year"))
    loan = calc.loan_amount(
        sheet, d("Expected sales"), d("Revenue, last year"), d("Amount requested")
    )
    policy = apply_policy(
        {
            **ratios,
            "years_in_business": Figure(d("Years in business")),
            "returned_payments": Figure(d("Returned payments (count)")),
            "largest_sales_gap": sales["largest_sales_gap"],
            "cash_deposit_share": calc.cash_deposit_share(d("Cash deposits"), adjusted),
            "undisclosed_loans": Figure(
                Decimal(cells["Undisclosed recurring loan debit?"] == "Yes")
            ),
        }
    )
    return cells, calc.balance_sheet_totals(sheet), ratios, loan, sales, adjusted, policy


@pytest.fixture(params=SHEETS)
def case(request):
    return work(request.param)


def close(got, expected):
    return abs(got - Decimal(str(expected))) < Decimal("0.000001")


def test_working_and_loan_amount(case):
    cells, totals, _, loan, sales, adjusted, _ = case
    got = {
        "Current assets": totals["current_assets"],
        "Current liabilities": totals["current_liabilities"],
        "Total outside liabilities": totals["total_outside_liabilities"],
        "Tangible net worth": totals["tangible_net_worth"],
        "Accepted sales": loan["accepted_sales"],
        "Requirement": loan["requirement"],
        "Net working capital": loan["net_working_capital"],
        "Margin": loan["margin"],
        "Eligible": loan["eligible"],
        "Suggested limit": loan["suggested"],
        "Adjusted credits": adjusted,
        "Expected receipts": sales["expected_receipts"],
    }
    for label, value in got.items():
        assert close(value, cells[label]), label


def test_ratios_and_gaps(case):
    cells, _, ratios, _, sales, _, _ = case
    # The sheet rounds the first four to two decimals.
    for label, key in [
        ("Current ratio", "current_ratio"),
        ("Quick ratio", "quick_ratio"),
        ("Outside liabilities / TNW", "tol_to_tnw"),
        ("Interest coverage", "interest_coverage"),
    ]:
        assert abs(ratios[key].value - Decimal(str(cells[label]))) <= Decimal("0.005"), label
    for label, figure in [
        ("Net margin %", ratios["net_margin"]),
        ("Revenue growth %", ratios["revenue_growth"]),
        ("Bank gap %", sales["bank_gap"]),
        ("GST gap %", sales["gst_gap"]),
    ]:
        assert close(figure.value, cells[label]), label


def test_policy(case):
    cells, *_, policy = case
    names = {"OUTSIDE_POLICY": "OUTSIDE"}
    for label in (key for key in cells if key[:1] == "P" and key[1:2].isdigit()):
        rule = label.split()[0]
        assert names.get(policy[rule], policy[rule]) == cells[label], label


def test_case_result(case):
    cells, *_, policy = case
    flagged = [k for k, v in cells.items() if k[:1] == "F" and k[1:2].isdigit() and v == "Yes"]
    assert decide(policy, flagged, unverified=[], confirmed=[]) == cells["Case result"]
