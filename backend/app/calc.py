"""Ratios, loan amount and sales comparison (PRD sections 8 and 9).

Inputs are Decimals, or None when a value is missing. Nothing is rounded here.
"""

from dataclasses import dataclass
from decimal import Decimal

MISSING = "missing"
NOT_COMPUTABLE = "not computable"
NO_INTEREST = "no interest cost"
TNW_NOT_POSITIVE = "tangible net worth is not positive"

CURRENT_ASSETS = ("inventory", "receivables", "cash", "other_current_assets")
CURRENT_LIABILITIES = (
    "short_term_bank_borrowings",
    "trade_payables",
    "other_current_liabilities",
    "current_portion_long_term_debt",
)


@dataclass(frozen=True)
class Figure:
    """A calculated number, or the reason there is none."""

    value: Decimal | None = None
    reason: str | None = None


def total(*parts):
    """A sum with a missing part is missing."""
    return None if any(p is None for p in parts) else sum(parts, Decimal(0))


def minus(value):
    return None if value is None else -value


def divide(top, bottom):
    if top is None or bottom is None:
        return Figure(reason=MISSING)
    if bottom == 0:
        return Figure(reason=NOT_COMPUTABLE)
    return Figure(Decimal(top) / Decimal(bottom))


def balance_sheet_totals(sheet):
    assets = total(*(sheet.get(k) for k in CURRENT_ASSETS))
    liabilities = total(*(sheet.get(k) for k in CURRENT_LIABILITIES))
    return {
        "current_assets": assets,
        "current_liabilities": liabilities,
        "total_outside_liabilities": total(liabilities, sheet.get("long_term_borrowings")),
        "tangible_net_worth": total(
            sheet.get("capital"),
            sheet.get("reserves"),
            minus(sheet.get("intangible_assets")),
            minus(sheet.get("related_party_loans")),
        ),
    }


def ratios(sheet, profit, previous_revenue):
    totals = balance_sheet_totals(sheet)
    assets, liabilities = totals["current_assets"], totals["current_liabilities"]
    tnw = totals["tangible_net_worth"]
    revenue = profit.get("revenue")
    interest = profit.get("interest")

    if tnw is not None and tnw <= 0:
        leverage = Figure(reason=TNW_NOT_POSITIVE)
    else:
        leverage = divide(totals["total_outside_liabilities"], tnw)
    if interest == 0:
        cover = Figure(reason=NO_INTEREST)
    else:
        cover = divide(total(profit.get("profit_before_tax"), interest), interest)

    return {
        "current_ratio": divide(assets, liabilities),
        "quick_ratio": divide(total(assets, minus(sheet.get("inventory"))), liabilities),
        "tol_to_tnw": leverage,
        "interest_coverage": cover,
        "net_margin": divide(profit.get("profit_after_tax"), revenue),
        "revenue_growth": divide(total(revenue, minus(previous_revenue)), previous_revenue),
    }


def loan_amount(sheet, expected_sales, last_year_revenue, amount_requested):
    """Every line of the calculation, or None if an input is missing.

    last_year_revenue is the revenue of the year before the latest one.
    """
    totals = balance_sheet_totals(sheet)
    assets, liabilities = totals["current_assets"], totals["current_liabilities"]
    bank = sheet.get("short_term_bank_borrowings")
    if None in (assets, liabilities, bank, expected_sales, last_year_revenue, amount_requested):
        return None
    accepted = min(expected_sales, Decimal("1.25") * last_year_revenue)
    requirement = Decimal("0.25") * accepted
    net_working_capital = assets - (liabilities - bank)
    margin = max(Decimal("0.05") * accepted, net_working_capital)
    eligible = max(Decimal(0), requirement - margin)
    return {
        "accepted_sales": accepted,
        "requirement": requirement,
        "net_working_capital": net_working_capital,
        "margin": margin,
        "eligible": eligible,
        "suggested": min(eligible, amount_requested),
    }


def adjusted_credits(all_credits, own_transfers, loans_received, returns):
    return total(all_credits, minus(own_transfers), minus(loans_received), minus(returns))


def sales_comparison(
    *,
    revenue,
    gst_taxable_sales,
    gst_tax,
    receivables,
    previous_receivables,
    adjusted,
    unknown_credits,
    all_credits,
):
    increase = total(receivables, minus(previous_receivables))
    expected = total(revenue, gst_tax, minus(increase))
    bank_gap = divide(total(expected, minus(adjusted)), expected)
    gst_gap = divide(total(revenue, minus(gst_taxable_sales)), revenue)

    # Too many unsorted credits, or no way to tell, means the comparison is unverified.
    verified = (
        unknown_credits is not None
        and all_credits is not None
        and unknown_credits <= Decimal("0.10") * all_credits
    )
    if not verified or MISSING in (bank_gap.reason, gst_gap.reason):
        largest = Figure(reason=MISSING)
    elif bank_gap.value is None or gst_gap.value is None:
        largest = Figure(reason=NOT_COMPUTABLE)
    else:
        largest = Figure(max(abs(bank_gap.value), abs(gst_gap.value)))
    return {
        "expected_receipts": expected,
        "bank_gap": bank_gap,
        "gst_gap": gst_gap,
        "verified": verified,
        "largest_sales_gap": largest,
    }


def cash_deposit_share(cash_deposits, adjusted):
    return divide(cash_deposits, adjusted)
