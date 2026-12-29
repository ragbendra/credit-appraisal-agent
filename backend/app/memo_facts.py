"""The facts a memo may use, each with an ID, its text and where it came from.

Every number in a memo is formatted here, by code.
"""

import re
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

from app.calc import CURRENT_ASSETS, CURRENT_LIABILITIES
from app.rules import load_rules

RESULTS = {
    "WITHIN_POLICY": "Within policy",
    "REFER": "Refer",
    "OUTSIDE_POLICY": "Outside policy",
    "INSUFFICIENT_INFORMATION": "Insufficient information",
}
OUTCOMES = {"PASS": "met", "REFER": "refer", "OUTSIDE_POLICY": "outside policy"}
RATIOS = {
    "current_ratio": "Current ratio",
    "quick_ratio": "Quick ratio",
    "tol_to_tnw": "Outside liabilities to tangible net worth",
    "interest_coverage": "Interest coverage",
    "net_margin": "Net margin",
    "revenue_growth": "Revenue growth",
}
AS_PERCENT = {"net_margin", "revenue_growth", "cash_deposit_share", "largest_sales_gap"}


@dataclass
class Fact:
    id: str
    label: str
    value: str
    sources: list = field(default_factory=list)  # value and transaction keys


def rupees(value):
    """ "-4250000" becomes "−₹42,50,000". Missing is shown as missing, never as zero."""
    if value is None:
        return "not available"
    amount = Decimal(value)
    whole = amount == amount.to_integral_value()
    amount = amount.quantize(Decimal(1) if whole else Decimal("0.01"), ROUND_HALF_UP)
    digits, _, paise = f"{abs(amount):f}".partition(".")
    head, tail = digits[:-3], digits[-3:]
    head = re.sub(r"\B(?=(\d{2})+(?!\d))", ",", head)
    grouped = f"{head},{tail}" if head else tail
    return f"{'−' if amount < 0 else ''}₹{grouped}{f'.{paise}' if paise else ''}"


def number(metric, figure):
    """A calculated figure as text, or the reason there is none."""
    if figure["value"] is None:
        return figure["reason"]
    value = Decimal(figure["value"])
    if metric in AS_PERCENT:
        return f"{(value * 100).quantize(Decimal('0.1'), ROUND_HALF_UP)}%"
    if metric == "years_in_business":
        return f"{value.normalize():f} years"
    if metric in ("returned_payments", "undisclosed_loans"):
        return f"{value.normalize():f}"
    return f"{value.quantize(Decimal('0.01'), ROUND_HALF_UP)}x"


class Case:
    """One assessed case, as the facts are built from it."""

    def __init__(self, name, result, values, transactions):
        self.name, self.result = name, result
        self.values = values  # {key: Value}
        self.transactions = transactions  # {key: Transaction}
        years = sorted({k.split(".")[1] for k in values if k.startswith("profit_and_loss.")})
        self.previous, self.latest = years if len(years) == 2 else (None, None)

    def keys(self, *keys):
        return [k for k in keys if k in self.values]

    def sheet(self, *names, year=None):
        return self.keys(*(f"balance_sheet.{year or self.latest}.{n}" for n in names))

    def profit(self, *names, year=None):
        return self.keys(*(f"profit_and_loss.{year or self.latest}.{n}" for n in names))

    def rows(self, *categories):
        return [k for k, t in self.transactions.items() if t.category in categories]

    def gst(self, name):
        return self.keys(*(k for k in self.values if k.startswith("gst_summary.") and name in k))

    def sources(self, metric):
        """The values or bank rows a ratio or rule figure was worked out from."""
        short = (*CURRENT_ASSETS, *CURRENT_LIABILITIES)
        worth = ("capital", "reserves", "intangible_assets", "related_party_loans")
        match metric:
            case "current_ratio" | "quick_ratio":
                return self.sheet(*short)
            case "tol_to_tnw":
                return self.sheet(*CURRENT_LIABILITIES, "long_term_borrowings", *worth)
            case "interest_coverage":
                return self.profit("profit_before_tax", "interest")
            case "net_margin":
                return self.profit("profit_after_tax", "revenue")
            case "revenue_growth":
                return self.profit("revenue") + self.profit("revenue", year=self.previous)
            case "years_in_business":
                return self.keys("application.years_in_business")
            case "returned_payments":
                return self.rows("returned_payment")
            case "cash_deposit_share":
                return self.rows("cash_deposit")
            case "largest_sales_gap":
                return self.profit("revenue") + self.gst("taxable_sales")
            case "undisclosed_loans":
                return [k for f in self.result["flags"] if f["id"] == "F3" for k in f["evidence"]]
        return []


def open_flags(case):
    return [f for f in case.result["flags"] if not f["dismissed"]]


def detail(flag):
    """The flag's own words, with its amount written as money."""
    return re.sub(r"(of |: )(\d+(?:\.\d+)?)$", lambda m: m[1] + rupees(m[2]), flag["detail"])


def flag_sources(case, flag):
    """A flag about a gap or a missing month has no row of its own to point to."""
    if flag["evidence"]:
        return flag["evidence"]
    if flag["id"] == "F5":
        return case.sources("largest_sales_gap")
    if flag["id"] == "F2":  # the months that are there
        return [
            k for k in case.values if k.startswith("bank_statement.") and k.endswith(".closing")
        ]
    return []


def rule_facts(case, *outcomes):
    facts = []
    for rule in load_rules()["rules"]:
        outcome = case.result["rules"][rule["id"]]
        if outcome not in outcomes:
            continue
        metric = rule["metric"]
        figure = case.result["metrics"].get(metric)
        value = "cannot be assessed" if outcome is None else OUTCOMES[outcome]
        if figure and figure["value"] is not None:
            shown = number(metric, figure)
            value += f", {shown} not listed" if metric == "undisclosed_loans" else f", at {shown}"
        facts.append(
            Fact(
                f"rule_{rule['id']}",
                f"{rule['title']} ({rule['id']})",
                value,
                case.sources(metric),
            )
        )
    return facts


def request(case):
    def value(key):
        return case.values[key].value if key in case.values else None

    def given(id, label, key, show):
        if value(key) is None:
            return []
        return [Fact(id, label, show(value(key)), [key])]

    return [
        Fact("business", "Business", case.name, case.keys("application.business_name")),
        *given("amount_requested", "Amount requested", "application.amount_requested", rupees),
        *given(
            "years_in_business",
            "Years in business",
            "application.years_in_business",
            lambda v: f"{v.normalize():f}",
        ),
        *given("expected_sales", "Expected sales", "application.expected_sales", rupees),
    ]


def result(case):
    flags = open_flags(case)
    facts = [Fact("result", "System result", RESULTS[case.result["result"]])]
    facts.append(
        Fact(
            "open_flags",
            "Open red flags",
            str(len(flags)),
            [k for f in flags for k in flag_sources(case, f)],
        )
    )
    doubtful = [k for k, v in case.values.items() if v.status == "escalated"]
    if doubtful:
        facts.append(Fact("unverified", "Values not verified", str(len(doubtful)), doubtful))
    return facts + rule_facts(case, "REFER", "OUTSIDE_POLICY", None)


def strengths(case):
    return rule_facts(case, "PASS")


def concerns(case):
    flags = [
        Fact(f"flag_{i}", f["title"], detail(f) or "raised", flag_sources(case, f))
        for i, f in enumerate(open_flags(case), 1)
    ]
    return rule_facts(case, "REFER", "OUTSIDE_POLICY", None) + flags


def bank(case):
    summary = case.result["bank"]
    if not summary:
        return []
    every_row = list(case.transactions)  # a total rests on all of them
    facts = [
        Fact(id, label, rupees(summary[id]), sources)
        for id, label, sources in (
            ("all_credits", "All money in", every_row),
            ("own_transfers", "Own transfers", case.rows("own_transfer")),
            ("loans_received", "Loans received", case.rows("loan_received")),
            ("returns", "Reversals and returns", case.rows("returned_payment")),
            ("adjusted_credits", "Adjusted credits", every_row),
        )
    ]
    facts.append(
        Fact(
            "returned_count",
            "Returned payments",
            str(summary["returned_count"]),
            case.rows("returned_payment"),
        )
    )
    share = case.result["metrics"]["cash_deposit_share"]
    facts.append(
        Fact(
            "cash_share",
            "Cash deposits, share of adjusted credits",
            number("cash_deposit_share", share),
            case.rows("cash_deposit"),
        )
    )
    return facts


def sales(case):
    compared = case.result["sales"]
    if not compared:
        return []
    revenue = case.profit("revenue")
    taxable = case.gst("taxable_sales")

    def gap(id, label, sources):
        figure = compared[id]
        value = number("largest_sales_gap", figure) if compared["verified"] else "not verified"
        return Fact(id, label, value, sources)

    return [
        Fact("revenue", "Revenue in the accounts", rupees(compared["revenue"]), revenue),
        Fact("gst_sales", "GST taxable sales", rupees(compared["gst_taxable_sales"]), taxable),
        Fact(
            "expected_receipts",
            "Expected bank receipts",
            rupees(compared["expected_receipts"]),
            revenue + case.gst("tax") + case.sheet("receivables"),
        ),
        Fact(
            "credits",
            "Adjusted credits",
            rupees(compared["adjusted_credits"]),
            list(case.transactions),
        ),
        gap("bank_gap", "Gap between expected receipts and the bank", revenue),
        gap("gst_gap", "Gap between the accounts and GST", revenue + taxable),
    ]
