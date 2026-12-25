"""Consistency checks (PRD section 7). A check never changes a number."""

from dataclasses import dataclass, field
from decimal import Decimal

from app.extract.values import year_months

TOLERANCE = Decimal(1)
ASSETS = (
    "intangible_assets",
    "related_party_loans",
    "inventory",
    "receivables",
    "cash",
    "other_current_assets",
    "fixed_assets",
)
LIABILITIES = (
    "capital",
    "reserves",
    "long_term_borrowings",
    "short_term_bank_borrowings",
    "current_portion_long_term_debt",
    "trade_payables",
    "other_current_liabilities",
)


@dataclass
class Check:
    id: str
    ok: bool
    message: str
    keys: list = field(default_factory=list)  # values to send to the officer


def number(values, key):
    return values[key].value if key in values else None


def bank_rows(values, months):
    failures = []
    for month in months:
        prefix = f"bank_statement.{month}"
        balance = number(values, f"{prefix}.opening")
        row = 0
        while f"{prefix}.{row}.balance" in values:
            debit, credit, new = (
                number(values, f"{prefix}.{row}.{k}") for k in ("debit", "credit", "balance")
            )
            if None not in (balance, debit, credit, new) and balance + credit - debit != new:
                failures += [f"{prefix}.{row}.{k}" for k in ("debit", "credit", "balance")]
            balance, row = new, row + 1
        closing = number(values, f"{prefix}.closing")
        if None not in (balance, closing) and balance != closing:
            failures.append(f"{prefix}.closing")
    return Check("bank_rows", not failures, "every bank row adds up", failures)


def bank_months(values, months, latest_year, duplicates):
    problems = [f"{m} appears twice" for m in duplicates]
    expected = year_months(latest_year) if latest_year else sorted(months)
    problems += [f"{m} is missing" for m in expected if m not in months]
    problems += [f"{m} is outside the year" for m in months if m not in expected]
    for before, after in zip(expected, expected[1:]):
        closing = number(values, f"bank_statement.{before}.closing")
        opening = number(values, f"bank_statement.{after}.opening")
        if None not in (closing, opening) and closing != opening:
            problems.append(f"{after} does not open where {before} closed")
    return Check("bank_months", not problems, "; ".join(problems) or "months are complete")


def statement_checks(values, years):
    checks = []
    for year in years:

        def at(kind, names):
            found = [number(values, f"{kind}.{year}.{n}") for n in names]
            return None if None in found else found

        sheet = at(
            "balance_sheet",
            (*ASSETS, *LIABILITIES, "total_assets", "total_liabilities_and_capital"),
        )
        if sheet:
            assets = sum(sheet[: len(ASSETS)])
            liabilities = sum(sheet[len(ASSETS) : -2])
            ok = all(
                abs(a - b) <= TOLERANCE
                for a, b in ((assets, liabilities), (assets, sheet[-2]), (liabilities, sheet[-1]))
            )
            keys = [] if ok else [k for k in values if k.startswith(f"balance_sheet.{year}.")]
            checks.append(
                Check(f"balance_sheet:{year}", ok, f"balance sheet {year} balances", keys)
            )
        names = (
            "revenue",
            "other_income",
            "cost_of_goods_sold",
            "expenses",
            "interest",
            "depreciation",
            "profit_before_tax",
        )
        profit = at("profit_and_loss", names)
        if profit:
            revenue, other, cogs, expenses, interest, depreciation, before_tax = profit
            total = revenue + other - cogs - expenses - interest - depreciation
            ok = abs(total - before_tax) <= TOLERANCE
            keys = [] if ok else [f"profit_and_loss.{year}.{n}" for n in names]
            checks.append(
                Check(f"profit_and_loss:{year}", ok, f"profit and loss {year} adds up", keys)
            )
    return checks


def identity(values, texts):
    """The applicant's name and PAN must appear on every document.

    texts maps a file name to the text of its pages.
    """
    wanted = {f: number(values, f"application.{f}") for f in ("business_name", "pan")}
    checks = []
    for name, value in wanted.items():
        if value is None:
            continue
        without = [
            document
            for document, pages in texts.items()
            if value.lower() not in " ".join(" ".join(pages).split()).lower()
        ]
        checks.append(
            Check(
                f"same_{name}",
                not without,
                f"{name} not found on: {', '.join(without)}" if without else f"{name} matches",
                [f"application.{name}"] if without else [],
            )
        )
    return checks


def same_years(profit_years, sheet_years):
    ok = profit_years == sheet_years and len(profit_years) == 2
    return Check("periods", ok, f"profit and loss {profit_years}, balance sheet {sheet_years}")


def run_all(values, context):
    """Every check. context is what reading noted about the files (see Reading)."""
    months, years = context["months"], context["sheet_years"]
    profit_years = context["profit_years"]
    latest = max(profit_years + years, default=None)
    done = [
        bank_rows(values, sorted(months)),
        bank_months(values, months, latest, context["duplicates"]),
        *statement_checks(values, years),
        *identity(values, context["texts"]),
    ]
    if profit_years and years:
        done.append(same_years(profit_years, years))
    return done
