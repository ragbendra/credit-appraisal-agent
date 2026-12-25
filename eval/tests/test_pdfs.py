"""Read every value back out of the PDFs and compare it with the truth.

The reading code here is separate from the writing code on purpose.
"""

import re
from datetime import datetime

import pdfplumber
import pytest

from eval.generator.pdfs import LABELS, indian, render
from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import build

UNITS = {"lakh": 100_000, "crore": 10_000_000}
KEYS = {label: key for key, label in LABELS.items()}


def number(text):
    text = text.replace("Rs.", "").replace(",", "").replace("Cr", "").strip()
    negative = text.startswith("(")
    text = text.strip("()")
    unit = 1
    for word, size in UNITS.items():
        if text.endswith(word):
            text, unit = text.removesuffix(word), size
    value = round(float(text) * unit)
    return -value if negative else value


def read(path):
    """All text, and table rows without the header row repeated on each page."""
    with pdfplumber.open(path) as pdf:
        text = "\n".join(page.extract_text() for page in pdf.pages)
        rows = []
        for page in pdf.pages:
            table = page.extract_table()
            if table:
                rows += table[1:] if rows else table
    return text, rows


@pytest.fixture(scope="module", params=BUILDING_CASES, ids=lambda s: s["case_id"])
def rendered(request, tmp_path_factory):
    case = build(request.param)
    folder = tmp_path_factory.mktemp(case["case_id"])
    render(case, folder)
    return case, folder


def test_every_document_carries_name_and_pan(rendered):
    case, folder = rendered
    app = case["documents"]["application"]
    files = list(folder.glob("*.pdf"))
    assert len(files) == 5 + len(case["documents"]["bank_statement"])
    for path in files:
        text, _ = read(path)
        assert app["business_name"] in text and app["pan"] in text, path.name


def test_application(rendered):
    case, folder = rendered
    app = case["documents"]["application"]
    values = dict(read(folder / "application.pdf")[1][1:])
    assert values["Business name"] == app["business_name"]
    assert values["PAN"] == app["pan"]
    assert float(values["Years in business"]) == app["years_in_business"]
    assert number(values["Loan amount requested"]) == app["amount_requested"]
    assert number(values["Expected sales next year"]) == app["expected_sales"]


@pytest.mark.parametrize("name", ["profit_and_loss", "balance_sheet"])
def test_statements(rendered, name):
    case, folder = rendered
    rows = read(folder / f"{name}.pdf")[1][1:]
    years = case["documents"][name]
    for column, year in ((1, "2025-26"), (2, "2024-25")):
        assert {KEYS[r[0]]: number(r[column]) for r in rows} == years[year]


def test_gst(rendered):
    case, folder = rendered
    rows = read(folder / "gst_summary.pdf")[1][1:-1]
    got = [
        {
            "month": datetime.strptime(r[0], "%b %Y").strftime("%Y-%m"),
            "taxable_sales": number(r[1]),
            "tax": number(r[2]),
        }
        for r in rows
    ]
    assert got == case["documents"]["gst_summary"]


def test_loan_list(rendered):
    case, folder = rendered
    text, rows = read(folder / "loan_list.pdf")
    got = [
        {"lender": r[0], "monthly_emi": number(r[1]), "outstanding": number(r[2])} for r in rows[1:]
    ]
    assert got == case["documents"]["loan_list"]
    assert ("No existing loans" in text) == (not got)


def test_bank_statements(rendered):
    case, folder = rendered
    for month in case["documents"]["bank_statement"]:
        text, rows = read(folder / f"bank_{month['month']}.pdf")
        for key in ("opening", "closing"):
            printed = re.search(rf"{key.title()} balance: ([\d,.]+)", text).group(1)
            assert number(printed) == month[key]
        got = []
        for r in rows[1:]:
            if case["layout"] == 1:
                day = datetime.strptime(r[0], "%d/%m/%Y")
                debit, credit = (number(x) if x else 0 for x in r[2:4])
            else:
                day = datetime.strptime(r[0], "%d-%b-%Y")
                debit, credit = (number(r[2]) if r[3] == side else 0 for side in ("Dr", "Cr"))
            got.append((day.date().isoformat(), r[1], debit, credit, number(r[4])))
        assert got == [
            (r["date"], r["narration"], r["debit"], r["credit"], r["balance"])
            for r in month["rows"]
        ]


def test_amount_writing():
    assert indian(123456789) == "12,34,56,789"
    assert indian(-800000) == "(8,00,000)"
    assert indian(500, paise=True) == "500.00"
    assert number("(8,00,000)") == -800000
