"""Red flags F1 to F9 (PRD section 10). Each comes with evidence and a question."""

import re
from dataclasses import dataclass, field
from decimal import Decimal

from app.transactions import LENDER_OUT, bounced_pairs

TEXT = {
    "F1": (
        "Balance does not add up",
        "A bank row fails previous + credit - debit.",
        "Can you provide a fresh statement from your bank?",
    ),
    "F2": (
        "Missing or overlapping month",
        "A month is missing, repeated, or does not open where the last one closed.",
        "Can you provide the statements for every month of the year?",
    ),
    "F3": (
        "Undisclosed loan",
        "3 or more lender or NACH debits, 25 to 35 days apart, amounts within 5%, "
        "not in the loan list.",
        "What is this regular debit, and is it a loan that was not listed?",
    ),
    "F4": (
        "Circular money",
        "Money out and back with one party within 3 days, amounts within 2%, at least "
        "2% of the month's credits.",
        "Why did this money go out and come back?",
    ),
    "F5": (
        "Sales mismatch",
        "A sales gap is above 15% in either direction.",
        "What explains the difference between reported sales and bank receipts?",
    ),
    "F6": (
        "Returned payments",
        "3 or more returned payments in the year.",
        "Why were these payments returned?",
    ),
    "F7": (
        "Heavy cash",
        "Cash deposits are above 30% of adjusted credits.",
        "Where does the cash come from?",
    ),
    "F8": (
        "One big customer",
        "One party is above 50% of adjusted credits.",
        "How secure is your business with this customer?",
    ),
    "F9": (
        "Balance sheet does not balance",
        "The difference is above Rs. 1.",
        "Can your accountant provide a corrected balance sheet?",
    ),
}


@dataclass
class Flag:
    id: str
    key: str  # stays the same when the case is recalculated
    evidence: list = field(default_factory=list)  # value or transaction keys
    detail: str = ""

    @property
    def title(self):
        return TEXT[self.id][0]

    @property
    def rule(self):
        return TEXT[self.id][1]

    @property
    def question(self):
        return TEXT[self.id][2]


def flag(flag_id, evidence=(), detail="", key=None):
    return Flag(flag_id, key or flag_id, list(evidence), detail)


def name_of(text):
    text = re.sub(r"\b(LTD|LIMITED|PVT|PRIVATE)\b", " ", text.upper())
    return re.sub(r"[^A-Z0-9]", "", text)


def recurring_series(debits):
    """Runs of 3 or more debits, 25 to 35 days apart, amounts within 5%."""
    left = sorted(debits, key=lambda t: t.day)
    while left:
        run = [left.pop(0)]
        for item in list(left):
            amounts = [t.debit for t in run] + [item.debit]
            if 25 <= (item.day - run[-1].day).days <= 35 and max(amounts) <= min(amounts) * Decimal(
                "1.05"
            ):
                run.append(item)
                left.remove(item)
        if len(run) >= 3:
            yield run


def undisclosed_loans(transactions, loans):
    """One F3 flag for each regular lender debit that matches no listed loan.

    A listed loan matches when the lender's name matches and its EMI is within 5%.
    """
    parties = {}
    for item in transactions:
        if item.debit > 0 and re.search(LENDER_OUT, item.narration.upper()):
            parties.setdefault(item.party, []).append(item)

    unused, found = list(loans), []
    for party, debits in parties.items():
        for number, run in enumerate(recurring_series(debits)):
            amount = run[0].debit
            match = next(
                (
                    loan
                    for loan in unused
                    if (
                        name_of(loan["lender"]) in name_of(party)
                        or name_of(party) in name_of(loan["lender"])
                    )
                    and abs(amount - loan["monthly_emi"]) <= loan["monthly_emi"] * Decimal("0.05")
                ),
                None,
            )
            if match:
                unused.remove(match)
                continue
            found.append(
                flag(
                    "F3",
                    [t.key for t in run],
                    f"{party}: {len(run)} debits of {amount}",
                    key=f"F3:{party}:{number}",
                )
            )
    return found


def circular_money(transactions):
    excluded = bounced_pairs(transactions)
    rows = [t for t in transactions if t.key not in excluded and t.category != "cash_deposit"]
    month_credits = {}
    for t in transactions:
        month = (t.day.year, t.day.month)
        month_credits[month] = month_credits.get(month, 0) + t.credit

    evidence, used = [], set()
    for out in (t for t in rows if t.debit > 0):
        for back in rows:
            if (
                back.credit > 0
                and back.key not in used
                and back.party == out.party
                and 0 <= (back.day - out.day).days <= 3
                and abs(out.debit - back.credit) <= out.debit * Decimal("0.02")
                and back.credit >= Decimal("0.02") * month_credits[back.day.year, back.day.month]
            ):
                evidence += [out.key, back.key]
                used.add(back.key)
                break
    return [flag("F4", evidence)] if evidence else []


def big_customer(transactions, adjusted):
    excluded = bounced_pairs(transactions)
    by_party = {}
    for t in transactions:
        if (
            t.credit > 0
            and t.key not in excluded
            and t.category not in ("cash_deposit", "own_transfer", "loan_received")
        ):
            by_party.setdefault(t.party, []).append(t)
    for party, items in by_party.items():
        total = sum(t.credit for t in items)
        if adjusted > 0 and total > adjusted / 2:
            return [flag("F8", [t.key for t in items], f"{party}: {total}")]
    return []
