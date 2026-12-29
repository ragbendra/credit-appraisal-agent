"""The 30 final test cases. Each says what is planted and what the right answer is.

Do not run these through the product until the build is frozen, and do not change the
product to suit them. After that, the answers here are not changed to fit what came out.

10 WITHIN_POLICY, 8 REFER, 8 OUTSIDE_POLICY, 4 INSUFFICIENT_INFORMATION, with every red
flag planted at least 3 times. Figures sit well away from the policy limits.
"""

from eval.generator.scenarios import TERM_LOAN, case


def within(number, name, **changes):
    return case(f"T{number:02}", name, 200 + number, **changes)


def refer(number, name, flags=(), breaches=None, **changes):
    return case(
        f"T{number:02}",
        name,
        200 + number,
        expected_flags=list(flags),
        expected_breaches=breaches or {},
        expected_result="REFER",
        **changes,
    )


def outside(number, name, breaches, flags=(), **changes):
    return case(
        f"T{number:02}",
        name,
        200 + number,
        expected_flags=list(flags),
        expected_breaches=breaches,
        expected_result="OUTSIDE_POLICY",
        **changes,
    )


def insufficient(number, name, flags, breaches=None, **changes):
    return case(
        f"T{number:02}",
        name,
        200 + number,
        expected_flags=list(flags),
        expected_breaches=breaches or {},
        expected_result="INSUFFICIENT_INFORMATION",
        **changes,
    )


def size(revenue):
    """A business of another size: this year's sales, last year's and next year's."""
    return {
        "revenue": revenue,
        "previous_revenue": round(revenue * 0.9),
        "expected_sales": round(revenue * 1.15),
    }


FINAL_CASES = [
    # Clean cases, several with something that only looks like a problem.
    within(1, "Mahavir Kirana Bhandar"),
    within(2, "Sunita Cloth Emporium", layout=2, festival_spike=True),
    within(
        3,
        "Deepak Electricals",
        declared_loan=("SAHYOG FINANCE LTD", 41_000, 1_100_000),
        balance_sheet=TERM_LOAN,
    ),
    within(4, "Patel Agro Agency", layout=2, own_transfers=4),
    within(5, "Nisha Footwear House", cash_share=0.22),
    within(6, "Om Sai Paint Depot", layout=2, returned_payments=2, **size(30_000_000)),
    within(7, "Rathore Sanitary Store", bank_gap=0.08, gst_to_revenue=0.93),
    within(8, "Lakshmi Stationery Works", layout=2, monthly_rent=60_000, **size(44_000_000)),
    within(9, "Bansal Plastic Traders", years_in_business=3.5, big_customer_share=0.30),
    within(
        10,
        "Harpreet Auto Spares",
        layout=2,
        festival_spike=True,
        returned_payments=1,
        cash_share=0.20,
        declared_loan=("NAVJEEVAN CAPITAL LTD", 36_000, 950_000),
        balance_sheet=TERM_LOAN,
    ),
    # Refer: a red flag, or a rule in its refer band.
    refer(
        11,
        "Chauhan Tyre Centre",
        ["F3"],
        {"P8": "REFER"},
        hidden_loan=("UDAAN FINANCE LTD", 47_500),
    ),
    refer(12, "Joshi Medical Distributors", ["F4"], layout=2, circular_amount=450_000),
    refer(13, "Kamal Furniture Mart", ["F5"], {"P6": "REFER"}, bank_gap=0.24),
    refer(14, "Yadav Building Supplies", ["F6"], {"P5": "REFER"}, layout=2, returned_payments=4),
    refer(15, "Iqbal Spice Traders", ["F7"], {"P7": "REFER"}, cash_share=0.44),
    refer(16, "Mittal Packaging Unit", ["F8"], layout=2, big_customer_share=0.64),
    refer(
        17,
        "Saroj Handloom Centre",
        breaches={"P1": "REFER", "P2": "REFER"},
        years_in_business=2.4,
        balance_sheet={"short_term_bank_borrowings": 4_000_000, "trade_payables": 3_800_000},
    ),
    refer(
        18,
        "Dinesh Timber Depot",
        breaches={"P3": "REFER", "P4": "REFER"},
        layout=2,
        expense_share=0.11,
        balance_sheet={"capital": 2_000_000, "long_term_borrowings": 10_000_000},
    ),
    # Outside policy: at least one rule is clearly failed.
    outside(
        19,
        "Fatima Garment House",
        {"P1": "OUTSIDE_POLICY"},
        ["F8"],
        years_in_business=1.2,
        big_customer_share=0.66,
    ),
    outside(
        20,
        "Suresh Steel Furniture",
        {"P2": "OUTSIDE_POLICY", "P5": "REFER"},
        ["F6"],
        layout=2,
        returned_payments=5,
        balance_sheet={"short_term_bank_borrowings": 6_000_000, "trade_payables": 4_000_000},
    ),
    outside(
        21,
        "Aggarwal Dry Fruit Stores",
        {"P3": "OUTSIDE_POLICY", "P7": "REFER"},
        ["F7"],
        cash_share=0.46,
        balance_sheet={
            "capital": 1_200_000,
            "reserves": 1_000_000,
            "long_term_borrowings": 6_000_000,
        },
    ),
    outside(
        22,
        "Naveen Glass Works",
        {"P4": "OUTSIDE_POLICY"},
        ["F4"],
        layout=2,
        expense_share=0.13,
        circular_amount=380_000,
        balance_sheet={"long_term_borrowings": 8_000_000},
    ),
    outside(
        23,
        "Reddy Agri Inputs",
        {"P6": "OUTSIDE_POLICY", "P8": "REFER"},
        ["F3", "F5"],
        gst_to_revenue=0.50,
        hidden_loan=("TARAKKI CAPITAL", 39_000),
    ),
    outside(
        24,
        "Pooja Cosmetics Agency",
        {"P6": "OUTSIDE_POLICY", "P7": "REFER"},
        ["F5", "F7"],
        layout=2,
        bank_gap=0.45,
        cash_share=0.45,
    ),
    outside(
        25,
        "Bharti Mobile Accessories",
        {"P3": "OUTSIDE_POLICY"},
        ["F4"],
        circular_amount=420_000,
        balance_sheet={"related_party_loans": 7_000_000, "long_term_borrowings": 6_000_000},
    ),
    outside(
        26,
        "Gopal Bakery Supplies",
        {"P1": "OUTSIDE_POLICY", "P8": "REFER"},
        ["F3", "F8"],
        layout=2,
        years_in_business=1.0,
        big_customer_share=0.60,
        hidden_loan=("UDAAN FINANCE LTD", 33_500),
    ),
    # Not enough information: something in the documents cannot be trusted or is missing.
    insufficient(
        27,
        "Meena Utensil Bazaar",
        ["F1", "F6", "F9"],
        {"P5": "REFER"},
        returned_payments=4,
        broken_bank_row=True,
        balance_sheet_error=40_000,
        result_if_confirmed="REFER",
    ),
    insufficient(
        28,
        "Tiwari Seed Company",
        ["F1", "F2", "F4"],
        layout=2,
        circular_amount=400_000,
        broken_bank_row=True,
        missing_month="2025-12",
    ),
    insufficient(
        29,
        "Kaur Sports Goods",
        ["F2", "F9"],
        missing_month="2026-02",
        balance_sheet_error=60_000,
    ),
    insufficient(
        30,
        "Imran Leather Works",
        ["F1", "F2", "F9"],
        layout=2,
        broken_bank_row=True,
        missing_month="2025-06",
        balance_sheet_error=32_000,
    ),
]
