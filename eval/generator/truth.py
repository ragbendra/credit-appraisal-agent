"""Build the correct answers for a scenario. PDFs are made from this, never the reverse."""

import random
import string

from eval.generator import bank

GST_RATE = 0.05
INTEREST_RATE = 0.11
BORROWINGS = (
    "short_term_bank_borrowings",
    "long_term_borrowings",
    "current_portion_long_term_debt",
)
LIABILITY_SIDE = (
    "capital",
    "reserves",
    "long_term_borrowings",
    "short_term_bank_borrowings",
    "current_portion_long_term_debt",
    "trade_payables",
    "other_current_liabilities",
)
ASSET_SIDE = (
    "intangible_assets",
    "related_party_loans",
    "inventory",
    "receivables",
    "cash",
    "other_current_assets",
    "fixed_assets",
)


def make_pan(rng):
    letters = string.ascii_uppercase
    first = "".join(rng.choice(letters) for _ in range(3))
    # Fourth letter P means an individual, which a sole proprietor is.
    return f"{first}P{rng.choice(letters)}{rng.randint(1000, 9999)}{rng.choice(letters)}"


def profit_and_loss(scenario, revenue, borrowed):
    cogs = round(revenue * scenario["cogs_share"])
    values = {
        "revenue": revenue,
        "other_income": round(revenue * 0.005),
        "purchases": round(cogs * 1.01),
        "cost_of_goods_sold": cogs,
        "expenses": round(revenue * scenario["expense_share"]),
        "interest": round(borrowed * INTEREST_RATE),
        "depreciation": scenario["depreciation"],
    }
    values["profit_before_tax"] = (
        values["revenue"]
        + values["other_income"]
        - values["cost_of_goods_sold"]
        - values["expenses"]
        - values["interest"]
        - values["depreciation"]
    )
    values["profit_after_tax"] = values["profit_before_tax"] - max(
        0, round(values["profit_before_tax"] * 0.2)
    )
    return values


def balance_sheet(items, cash):
    """Fixed assets are whatever makes the sheet balance."""
    sheet = {**items, "cash": cash}
    total = sum(sheet[k] for k in LIABILITY_SIDE)
    sheet["fixed_assets"] = total - sum(sheet[k] for k in ASSET_SIDE if k != "fixed_assets")
    assert sheet["fixed_assets"] > 0, "scenario gives negative fixed assets"
    sheet["total_assets"] = total
    sheet["total_liabilities_and_capital"] = total
    return sheet


def break_bank_row(months):
    """Misprint one balance. Later balances follow it, so only that row fails."""
    start, index = 3, 5
    delta = 1_000
    for m, month in enumerate(months[start:], start):
        for i, item in enumerate(month["rows"]):
            if m > start or i >= index:
                item["balance"] += delta
        if m > start:
            month["opening"] += delta
        month["closing"] += delta


def build(scenario):
    rng = random.Random(scenario["seed"])
    items = scenario["balance_sheet"]
    revenue = scenario["revenue"]
    tax = round(revenue * scenario["gst_to_revenue"] * GST_RATE)
    receivables_increase = items["receivables"] - scenario["previous_receivables"]
    expected_receipts = revenue + tax - receivables_increase
    adjusted_credits = round(expected_receipts * (1 - scenario["bank_gap"]))

    opening, rows = bank.with_balances(bank.planned_rows(scenario, adjusted_credits, rng), rng)
    months = bank.statements(opening, rows)
    closing_balance = months[-1]["closing"]

    borrowed = sum(items[k] for k in BORROWINGS)
    latest = profit_and_loss(scenario, revenue, borrowed)
    previous = profit_and_loss(scenario, scenario["previous_revenue"], borrowed)

    cash_in_hand = 150_000
    sheet = balance_sheet(items, closing_balance + cash_in_hand)
    previous_items = {
        **items,
        "receivables": scenario["previous_receivables"],
        "reserves": items["reserves"] - latest["profit_after_tax"],
    }
    previous_sheet = balance_sheet(previous_items, opening + cash_in_hand)

    if scenario["balance_sheet_error"]:
        sheet["fixed_assets"] += scenario["balance_sheet_error"]
        sheet["total_assets"] += scenario["balance_sheet_error"]
    if scenario["broken_bank_row"]:
        break_bank_row(months)
    if scenario["missing_month"]:
        months = [m for m in months if m["month"] != scenario["missing_month"]]

    taxable = bank.split(
        round(revenue * scenario["gst_to_revenue"]), bank.month_weights(scenario, rng)
    )
    gst = [
        {"month": f"{y}-{m:02d}", "taxable_sales": amount, "tax": round(amount * GST_RATE)}
        for (y, m), amount in zip(bank.MONTHS, taxable)
    ]

    loan = scenario["declared_loan"]
    loans = [{"lender": loan[0], "monthly_emi": loan[1], "outstanding": loan[2]}] if loan else []

    incomplete = scenario["missing_month"] is not None
    rules = {f"P{i}": "PASS" for i in range(1, 9)}
    rules.update(scenario["expected_breaches"])
    if incomplete:
        # A year with a month missing cannot support the bank rules.
        rules.update({r: None for r in ("P5", "P6", "P7", "P8")})

    return {
        "case_id": scenario["case_id"],
        "layout": scenario["layout"],
        "documents": {
            "application": {
                "business_name": scenario["business_name"],
                "pan": make_pan(rng),
                "years_in_business": scenario["years_in_business"],
                "amount_requested": scenario["amount_requested"],
                "expected_sales": scenario["expected_sales"],
            },
            "profit_and_loss": {"2024-25": previous, "2025-26": latest},
            "balance_sheet": {"2024-25": previous_sheet, "2025-26": sheet},
            "gst_summary": gst,
            "loan_list": loans,
            "bank_statement": months,
        },
        "expected": {
            "flags": list(scenario["expected_flags"]),
            "rules": rules,
            "result": scenario["expected_result"],
            "result_if_confirmed": scenario["result_if_confirmed"],
            "adjusted_credits": None if incomplete else adjusted_credits,
        },
    }
