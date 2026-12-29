"""Put a checked reading through the calculations, flags and policy (PRD section 6).

Nothing here calls a model, so it can run again after every correction.
"""

from dataclasses import dataclass, field
from decimal import Decimal

from app import calc, flags
from app.calc import Figure
from app.extract.values import CONFIRMED, ESCALATED, year_months
from app.rules import OUTSIDE, REFER, apply_policy
from app.transactions import bank_summary, from_values

ERROR = "ERROR"
INSUFFICIENT = "INSUFFICIENT_INFORMATION"
OUTSIDE_POLICY = "OUTSIDE_POLICY"
REFERRED = "REFER"
WITHIN = "WITHIN_POLICY"


@dataclass
class Assessment:
    result: str = ERROR
    reasons: list = field(default_factory=list)
    rules: dict = field(default_factory=dict)
    flags: list = field(default_factory=list)  # open and dismissed
    ratios: dict = field(default_factory=dict)
    totals: dict = field(default_factory=dict)
    metrics: dict = field(default_factory=dict)  # what each policy rule was given
    loan: dict | None = None
    sales: dict | None = None
    bank: dict | None = None


def decide(rules, open_flags, unverified, confirmed):
    """The first of these that applies wins."""
    if unverified or any(outcome is None for outcome in rules.values()):
        return INSUFFICIENT
    if OUTSIDE in rules.values():
        return OUTSIDE_POLICY
    if REFER in rules.values() or open_flags or confirmed:
        return REFERRED
    return WITHIN


def unresolved(reading):
    """Why something is still unverified, in words. Empty when everything is settled."""
    values = reading.values
    reasons = [f"missing document: {k}" for k in reading.missing_documents]
    reasons += [f"not verified: {key}" for key, v in values.items() if v.status == ESCALATED]
    for check in reading.checks:
        settled = check.keys and all(
            k in values and values[k].status == CONFIRMED for k in check.keys
        )
        if not check.ok and not settled:
            reasons.append(f"check failed: {check.message}")
    return reasons


def assess(reading, transactions=None, dismissed=frozenset()):
    """transactions must already be sorted. dismissed holds flag keys."""
    values = reading.values

    def get(key):
        return values[key].value if key in values else None

    def figure(value):
        return Figure(reason=calc.MISSING) if value is None else Figure(Decimal(value))

    years = sorted({k.split(".")[1] for k in values if k.startswith("profit_and_loss.")})
    previous, latest = years if len(years) == 2 else (None, None)

    def statement(kind, year):
        prefix = f"{kind}.{year}."
        return {k.removeprefix(prefix): v.value for k, v in values.items() if k.startswith(prefix)}

    sheet = statement("balance_sheet", latest)
    profit = statement("profit_and_loss", latest)
    previous_revenue = get(f"profit_and_loss.{previous}.revenue")
    out = Assessment(
        totals=calc.balance_sheet_totals(sheet),
        ratios=calc.ratios(sheet, profit, previous_revenue),
        loan=calc.loan_amount(
            sheet,
            get("application.expected_sales"),
            previous_revenue,
            get("application.amount_requested"),
        ),
    )

    failed = {c.id.split(":")[0] for c in reading.checks if not c.ok}
    for flag_id, check, evidence_of in (
        ("F1", "bank_rows", True),
        ("F2", "bank_months", False),
        ("F9", "balance_sheet", True),
    ):
        if check in failed:
            keys = [
                k
                for c in reading.checks
                if not c.ok and c.id.split(":")[0] == check
                for k in c.keys
            ]
            out.flags.append(flags.flag(flag_id, keys if evidence_of else []))

    figures = dict(out.ratios, years_in_business=figure(get("application.years_in_business")))

    # A year with a month or a row missing cannot support the bank rules.
    rows, readable = transactions, True
    if rows is None:
        rows, readable = [], False
    else:
        readable = from_values(values)[1]
    complete = bool(rows) and readable and "bank_months" not in failed

    if complete:
        out.bank = bank = bank_summary(rows)
        adjusted = calc.adjusted_credits(
            bank["all_credits"], bank["own_transfers"], bank["loans_received"], bank["returns"]
        )
        bank["adjusted_credits"] = adjusted
        figures["returned_payments"] = figure(bank["returned_count"])
        figures["cash_deposit_share"] = calc.cash_deposit_share(bank["cash_deposits"], adjusted)

        months = year_months(latest) if latest else []
        taxable = [get(f"gst_summary.{m}.taxable_sales") for m in months]
        tax = [get(f"gst_summary.{m}.tax") for m in months]
        out.sales = calc.sales_comparison(
            revenue=profit.get("revenue"),
            gst_taxable_sales=calc.total(*taxable) if months else None,
            gst_tax=calc.total(*tax) if months else None,
            receivables=sheet.get("receivables"),
            previous_receivables=get(f"balance_sheet.{previous}.receivables"),
            adjusted=adjusted,
            unknown_credits=bank["unknown_credits"],
            all_credits=bank["all_credits"],
        )
        figures["largest_sales_gap"] = out.sales["largest_sales_gap"]
        # The figures that were compared, for showing side by side.
        out.sales.update(
            revenue=profit.get("revenue"),
            gst_taxable_sales=calc.total(*taxable) if months else None,
            adjusted_credits=adjusted,
        )

        gap = figures["largest_sales_gap"].value
        if gap is not None and gap > Decimal("0.15"):
            out.flags.append(flags.flag("F5"))
        returned = [t.key for t in rows if t.category == "returned_payment"]
        if len(returned) >= 3:
            out.flags.append(flags.flag("F6", returned))
        share = figures["cash_deposit_share"].value
        if share is not None and share > Decimal("0.30"):
            out.flags.append(
                flags.flag("F7", [t.key for t in rows if t.category == "cash_deposit"])
            )
        out.flags += flags.circular_money(rows)
        out.flags += flags.big_customer(rows, adjusted)

        numbers = sorted({int(k.split(".")[1]) for k in values if k.startswith("loan_list.")})
        loans = [
            {name: get(f"loan_list.{i}.{name}") for name in ("lender", "monthly_emi")}
            for i in numbers
        ]
        listed = "loan_list" not in reading.missing_documents and all(
            None not in loan.values() for loan in loans
        )
        if listed:
            hidden = flags.undisclosed_loans(rows, loans)
            out.flags += hidden
            # A series the officer dismisses is not a loan, so P8 stops counting it.
            figures["undisclosed_loans"] = figure(sum(f.key not in dismissed for f in hidden))

    out.flags.sort(key=lambda f: (f.id, f.key))
    out.metrics = figures
    out.rules = apply_policy(figures)

    open_flags = [f for f in out.flags if f.key not in dismissed]
    unverified = unresolved(reading)
    confirmed = [k for k, v in values.items() if v.status == CONFIRMED]
    out.result = decide(out.rules, open_flags, unverified, confirmed)

    out.reasons = unverified
    out.reasons += [f"rule {r} cannot be assessed" for r, o in out.rules.items() if o is None]
    out.reasons += [f"rule {r}: {o}" for r, o in out.rules.items() if o in (REFER, OUTSIDE)]
    out.reasons += [f"flag {f.id}: {f.title}" for f in open_flags]
    out.reasons += [f"confirmed by officer: {k}" for k in confirmed]
    return out
