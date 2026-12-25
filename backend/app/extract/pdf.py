"""Read a text PDF: its text, its table cells and where each one sits on the page.

Positions are (x0, top, x1, bottom) in PDF points from the top left of the page.
"""

import re
from dataclasses import dataclass, field
from pathlib import Path

import pdfplumber

# The first three lines of page 1 say what the document is.
TITLES = {
    "loan application": "application",
    "profit and loss": "profit_and_loss",
    "balance sheet": "balance_sheet",
    "gst sales summary": "gst_summary",
    "existing loans": "loan_list",
    "account statement": "bank_statement",
    "statement of account": "bank_statement",
}


def clean(text):
    return " ".join((text or "").split())


@dataclass
class Row:
    page: int
    cells: list
    boxes: list


@dataclass
class Pdf:
    name: str
    pages: list = field(default_factory=list)  # text of each page
    sizes: list = field(default_factory=list)  # (width, height) of each page
    tables: list = field(default_factory=list)  # each a list of Row, header first
    balances: dict = field(default_factory=dict)  # "opening" -> (text, page, box)

    @property
    def kind(self):
        head = " ".join(self.pages[0].splitlines()[:3]).lower() if self.pages else ""
        kinds = {kind for title, kind in TITLES.items() if title in head}
        return kinds.pop() if len(kinds) == 1 else None


def read_pdf(source, name=None):
    """source is a path, or an open file together with its name."""
    document = Pdf(name or Path(source).name)
    with pdfplumber.open(source) as pdf:
        for number, page in enumerate(pdf.pages, 1):
            document.pages.append(page.extract_text() or "")
            document.sizes.append((float(page.width), float(page.height)))
            for table in page.find_tables():
                rows = [
                    Row(number, [clean(c) for c in cells], list(row.cells))
                    for cells, row in zip(table.extract(), table.rows)
                ]
                document.tables.append(rows)
            for which in ("opening", "closing"):
                pattern = rf"{which.title()} balance: ([\d,.()-]+(?: (?:Cr|Dr))?)"
                for match in page.search(pattern):
                    box = (match["x0"], match["top"], match["x1"], match["bottom"])
                    document.balances.setdefault(which, (match["groups"][0], number, box))
    return document


def period_month(document):
    """The month a bank statement says it covers, as "Apr 2025"."""
    match = re.search(r"Period: (\w{3} \d{4})", "\n".join(document.pages))
    return match[1] if match else None
