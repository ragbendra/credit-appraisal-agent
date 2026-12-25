"""Turn an amount as printed into a Decimal. Anything doubtful gives None, never zero."""

import re
from decimal import Decimal

UNITS = {
    "lakh": 100_000,
    "lakhs": 100_000,
    "lac": 100_000,
    "lacs": 100_000,
    "crore": 10_000_000,
    "crores": 10_000_000,
}

# Indian grouping (1,00,000), western grouping (100,000) or no commas.
NUMBER = r"(?:\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?"
AMOUNT = re.compile(
    rf"(?P<minus>-)?\s*(?:(?:₹|rs\.?|inr)\s*)?(?P<minus2>-)?(?P<number>{NUMBER})"
    rf"\s*(?P<word>lakhs?|lacs?|crores?)?\s*(?P<side>dr|cr)?\.?",
    re.IGNORECASE,
)


def parse_amount(text):
    """Brackets and Dr are negative. Cr is credit, so positive."""
    if text is None:
        return None
    body = text.strip()
    bracketed = body.startswith("(") and body.endswith(")")
    if bracketed:
        body = body[1:-1].strip()
    match = AMOUNT.fullmatch(body)
    if not match:
        return None
    number, word, side = match["number"], match["word"], match["side"]
    # "5 Cr" can mean 5 crore or a credit of 5. Only accept Cr/Dr bank style, with paise.
    if side and (word or not re.search(r"\.\d{2}$", number)):
        return None
    value = Decimal(number.replace(",", ""))
    if word:
        value *= UNITS[word.lower()]
    signs = [
        bracketed,
        bool(match["minus"] or match["minus2"]),
        bool(side) and side.lower() == "dr",
    ]
    if sum(signs) > 1:
        return None
    return -value if any(signs) else value
