from dataclasses import dataclass
from datetime import date, datetime

VERIFIED, ESCALATED = "verified", "escalated"
CONFIRMED = "confirmed"  # the officer says the document really says this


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

    def escalate(self, reason):
        self.status, self.reason = ESCALATED, reason


def missing(key, document, reason):
    return Value(key, document=document, status=ESCALATED, reason=reason)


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
