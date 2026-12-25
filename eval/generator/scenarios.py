"""The 10 building cases. Each says what is planted and what the right answer is.

Expected flags, rule outcomes and results are written here by hand. They are not
computed, so the tests can check the generated data against them.
Amounts are whole rupees. The latest year is April 2025 to March 2026.
The 30 final test cases are not defined here.
"""

from copy import deepcopy

# A healthy trader. Each case changes only what it needs.
BASE = {
    "layout": 1,
    "years_in_business": 8,
    "amount_requested": 4_000_000,
    "expected_sales": 42_000_000,
    "revenue": 36_000_000,
    "previous_revenue": 32_000_000,
    "cogs_share": 0.83,
    "expense_share": 0.09,
    "depreciation": 400_000,
    "balance_sheet": {
        "capital": 4_000_000,
        "reserves": 2_500_000,
        "intangible_assets": 100_000,
        "related_party_loans": 0,
        "long_term_borrowings": 0,
        "short_term_bank_borrowings": 2_000_000,
        "current_portion_long_term_debt": 0,
        "trade_payables": 3_000_000,
        "other_current_liabilities": 400_000,
        "inventory": 4_500_000,
        "receivables": 3_500_000,
        "other_current_assets": 400_000,
    },
    "previous_receivables": 3_200_000,
    "gst_to_revenue": 0.99,  # GST taxable sales / revenue
    "bank_gap": 0.02,  # share of expected receipts not seen in the bank
    "cash_share": 0.12,  # cash deposits / adjusted credits
    "festival_spike": False,
    "big_customer_share": 0.0,
    "own_transfers": 0,  # how many
    "monthly_rent": 0,
    "declared_loan": None,  # (lender, monthly EMI, outstanding)
    "hidden_loan": None,  # (lender, monthly EMI): in the bank, not in the list
    "returned_payments": 0,
    "circular_amount": 0,
    "missing_month": None,  # "YYYY-MM"
    "broken_bank_row": False,
    "balance_sheet_error": 0,
    "expected_flags": [],
    "expected_breaches": {},  # rules that are not PASS
    "expected_result": "WITHIN_POLICY",
    "result_if_confirmed": None,
}


def case(case_id, name, seed, balance_sheet=None, **changes):
    scenario = deepcopy(BASE)
    unknown = set(changes) - set(BASE)
    assert not unknown, unknown
    scenario.update(changes)
    scenario["balance_sheet"].update(balance_sheet or {})
    scenario.update(case_id=case_id, business_name=name, seed=seed)
    return scenario


TERM_LOAN = {"long_term_borrowings": 900_000, "current_portion_long_term_debt": 300_000}

BUILDING_CASES = [
    case("B01", "Shree Balaji Traders", 101),
    # Look-alikes: a declared EMI and a festival sales spike.
    case(
        "B02",
        "Gupta General Stores",
        102,
        layout=2,
        festival_spike=True,
        declared_loan=("BAJAJ FINANCE LTD", 38_500, 1_200_000),
        balance_sheet=TERM_LOAN,
    ),
    # Look-alikes: rent of a fixed amount, own transfers, cash just under the limit.
    case("B03", "Verma Hardware Mart", 103, monthly_rent=45_000, own_transfers=4, cash_share=0.27),
    case(
        "B04",
        "Iyer Agencies",
        104,
        layout=2,
        hidden_loan=("KINARA CAPITAL", 42_500),
        expected_flags=["F3"],
        expected_breaches={"P8": "REFER"},
        expected_result="REFER",
    ),
    case(
        "B05",
        "Khan Trading Company",
        105,
        cash_share=0.42,
        returned_payments=4,
        expected_flags=["F6", "F7"],
        expected_breaches={"P5": "REFER", "P7": "REFER"},
        expected_result="REFER",
    ),
    case(
        "B06",
        "Patel Distributors",
        106,
        layout=2,
        big_customer_share=0.62,
        circular_amount=400_000,
        expected_flags=["F4", "F8"],
        expected_result="REFER",
    ),
    case(
        "B07",
        "Nair Wholesale",
        107,
        gst_to_revenue=0.55,
        expected_flags=["F5"],
        expected_breaches={"P6": "OUTSIDE_POLICY"},
        expected_result="OUTSIDE_POLICY",
    ),
    # Weak financials. No red flags.
    case(
        "B08",
        "Das and Sons Traders",
        108,
        layout=2,
        years_in_business=1.5,
        amount_requested=40_000_000,
        balance_sheet={
            "capital": 1_500_000,
            "reserves": 200_000,
            "short_term_bank_borrowings": 4_000_000,
            "trade_payables": 6_000_000,
            "receivables": 3_300_000,
        },
        expected_breaches={"P1": "OUTSIDE_POLICY", "P2": "OUTSIDE_POLICY", "P3": "OUTSIDE_POLICY"},
        expected_result="OUTSIDE_POLICY",
    ),
    case(
        "B09",
        "Reddy Kirana Supplies",
        109,
        missing_month="2025-09",
        expected_flags=["F2"],
        expected_result="INSUFFICIENT_INFORMATION",
    ),
    case(
        "B10",
        "Singh Electricals",
        110,
        layout=2,
        broken_bank_row=True,
        balance_sheet_error=25_000,
        expected_flags=["F1", "F9"],
        expected_result="INSUFFICIENT_INFORMATION",
        result_if_confirmed="REFER",
    ),
]
