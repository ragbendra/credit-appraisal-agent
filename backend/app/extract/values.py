from dataclasses import dataclass
from datetime import date, datetime

VERIFIED, ESCALATED = "verified", "escalated"
CONFIRMED = "confirmed"  # the officer says the document really says this
CORRECTED = "corrected"  # the officer fixed a value that was read wrongly


@dataclass
class Value:
    """One value and its source. A value that could not be read is None, never zero."""

    key: str
    value: object = None
    text: str | None = None
    status: str = VERIFIED
    reason: str | None = None
    document: str | None = None
    page: int | None = None
    box: tuple | None = None
    problem: str | None = None  # what reading itself found doubtful
    officer: str | None = None  # CONFIRMED or CORRECTED

    def escalate(self, reason):
        self.status, self.reason, self.problem = ESCALATED, reason, reason


def missing(key, document, reason):
    return Value(key, document=document, status=ESCALATED, reason=reason, problem=reason)


def settle(values, checks):
    """Set each status from the officer's action, reading's own doubt and failed checks."""
    failed = {key: c.message for c in checks if not c.ok for key in c.keys}
    for key, value in values.items():
        if value.officer:
            value.status, value.reason = value.officer, None
        elif value.problem:
            value.status, value.reason = ESCALATED, value.problem
        elif key in failed:
            value.status, value.reason = ESCALATED, f"check failed: {failed[key]}"
        else:
            value.status, value.reason = VERIFIED, None


def parse_date(text, formats=("%d/%m/%Y", "%d-%b-%Y", "%d-%m-%Y")):
    for pattern in formats:
        try:
            return datetime.strptime(text or "", pattern).date()
        except ValueError:
            pass
    return None


def year_months(year):
    """ "2025-26" -> "2025-04" to "2026-03"."""
    start = int(year[:4])
    return [date(start + (m < 4), m, 1).strftime("%Y-%m") for m in (*range(4, 13), 1, 2, 3)]
