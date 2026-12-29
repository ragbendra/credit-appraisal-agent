"""Compare the product's calculations with a second implementation.

The second implementation is written apart from this code and saved as
eval/second_calc.py, with one function:

    calculate(documents) -> {name: number as int, Decimal or str, or None}

`documents` is a case's truth, as eval/generator/truth.py builds it. The names are those
in NAMES. Ratios are plain ratios or fractions (15% is 0.15); None means it cannot be
computed. Both are given the printed values, so no model is involved.
"""

import importlib
import importlib.util
from copy import deepcopy
from decimal import ROUND_HALF_UP, Decimal

from app import calc
from eval.measure.score import measure

RATIOS = (
    "current_ratio",
    "quick_ratio",
    "tol_to_tnw",
    "interest_coverage",
    "net_margin",
    "revenue_growth",
)
LOAN = (
    "accepted_sales",
    "requirement",
    "net_working_capital",
    "margin",
    "eligible",
    "suggested",
)
NAMES = RATIOS + LOAN


def product(documents):
    def amounts(row):
        return {k: Decimal(str(v)) for k, v in row.items()}

    previous, latest = sorted(documents["profit_and_loss"])
    sheet = amounts(documents["balance_sheet"][latest])
    revenue = Decimal(str(documents["profit_and_loss"][previous]["revenue"]))
    profit = amounts(documents["profit_and_loss"][latest])
    ratios = calc.ratios(sheet, profit, revenue)
    application = documents["application"]
    loan = calc.loan_amount(
        sheet,
        Decimal(str(application["expected_sales"])),
        revenue,
        Decimal(str(application["amount_requested"])),
    )
    return {name: ratios[name].value for name in RATIOS} | {n: (loan or {}).get(n) for n in LOAN}


def rounded(value):
    return None if value is None else Decimal(str(value)).quantize(Decimal("0.0001"), ROUND_HALF_UP)


def second_implementation():
    """The other chat's function, or None while it has not been added."""
    if importlib.util.find_spec("eval.second_calc") is None:
        return None
    return importlib.import_module("eval.second_calc").calculate


def check(cases, second=None):
    """(the measure, the mismatches)."""
    second = second or second_implementation()
    if not second:
        return measure("calculation_mismatches", 0, 0), []
    failures, total = [], 0
    for case in cases:
        ours = product(case["documents"])
        theirs = second(deepcopy(case["documents"]))
        for name in NAMES:
            total += 1
            want, got = rounded(theirs.get(name)), rounded(ours[name])
            if name not in theirs or want != got:
                failures.append(
                    {
                        "case": case["case_id"],
                        "kind": "calculation",
                        "item": name,
                        "expected": None if want is None else str(want),
                        "got": None if got is None else str(got),
                    }
                )
    return measure("calculation_mismatches", len(failures), total), failures
