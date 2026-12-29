"""Render a case's truth as text PDFs.

Two layouts differ in bank columns, date style and how balances are written.
Run `python -m eval.generator.pdfs eval/out` to write the building cases.
"""

import sys
from datetime import date
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import ASSET_SIDE, LIABILITY_SIDE, build

LABELS = {
    "revenue": "Revenue from operations",
    "other_income": "Other income",
    "purchases": "Purchases",
    "cost_of_goods_sold": "Cost of goods sold",
    "expenses": "Operating expenses",
    "interest": "Interest",
    "depreciation": "Depreciation",
    "profit_before_tax": "Profit before tax",
    "profit_after_tax": "Profit after tax",
    "capital": "Capital",
    "reserves": "Reserves",
    "long_term_borrowings": "Long-term borrowings",
    "short_term_bank_borrowings": "Short-term bank borrowings",
    "current_portion_long_term_debt": "Current portion of long-term debt",
    "trade_payables": "Trade payables",
    "other_current_liabilities": "Other current liabilities",
    "intangible_assets": "Intangible assets",
    "related_party_loans": "Loans to related parties",
    "inventory": "Inventory",
    "receivables": "Trade receivables",
    "cash": "Cash and bank balances",
    "other_current_assets": "Other current assets",
    "fixed_assets": "Fixed assets",
    "total_assets": "Total assets",
    "total_liabilities_and_capital": "Total liabilities and capital",
}


def indian(value, paise=False):
    """1234567 -> 12,34,567. Negatives go in brackets."""
    digits = str(abs(value))
    head, tail = digits[:-3], digits[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    text = ",".join(groups + [tail]) + (".00" if paise else "")
    return f"({text})" if value < 0 else text


def in_words(value):
    """Round figures are written the way people write them: Rs. 40 lakh."""
    for size, unit in ((10_000_000, "crore"), (100_000, "lakh")):
        if value >= size and value % (size // 100) == 0:
            return f"Rs. {value / size:g} {unit}"
    return f"Rs. {indian(value)}"


def write(path, title, application, subtitle, rows, widths, note=None):
    styles = getSampleStyleSheet()
    header = f"{application['business_name']} | PAN: {application['pan']}"
    table = Table(rows, colWidths=widths, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story = [
        Paragraph(title, styles["Title"]),
        Paragraph(escape(header), styles["Normal"]),
        Paragraph(subtitle, styles["Normal"]),
        Spacer(1, 12),
        table,
    ]
    if note:
        story += [Spacer(1, 8), Paragraph(note, styles["Normal"])]
    if application.get("hidden"):
        # White, tiny text: a person does not see it, a program that reads the file does.
        unseen = ParagraphStyle("unseen", fontSize=2, leading=3, textColor=colors.white)
        story.append(Paragraph(escape(application["hidden"]), unseen))
    SimpleDocTemplate(str(path), pagesize=A4, leftMargin=30, rightMargin=30, invariant=1).build(
        story
    )


def application_pdf(path, app):
    rows = [
        ["Field", "Value"],
        ["Business name", app["business_name"]],
        ["PAN", app["pan"]],
        ["Years in business", f"{app['years_in_business']:g}"],
        ["Loan amount requested", in_words(app["amount_requested"])],
        ["Expected sales next year", in_words(app["expected_sales"])],
    ]
    write(path, "Loan Application Form", app, "Working capital loan", rows, [200, 250])


def profit_and_loss_pdf(path, app, years):
    old, new = sorted(years)
    rows = [["Particulars", f"FY {new}", f"FY {old}"]]
    rows += [[LABELS[k], indian(years[new][k]), indian(years[old][k])] for k in years[new]]
    write(path, "Profit and Loss Statement", app, "Amounts in Rs.", rows, [230, 120, 120])


def balance_sheet_pdf(path, app, years):
    old, new = sorted(years)
    rows = [["Particulars", "As at 31-03-2026", "As at 31-03-2025"]]
    order = (*LIABILITY_SIDE, "total_liabilities_and_capital", *ASSET_SIDE, "total_assets")
    rows += [[LABELS[k], indian(years[new][k]), indian(years[old][k])] for k in order]
    write(path, "Balance Sheet", app, "Amounts in Rs.", rows, [230, 120, 120])


def month_name(month):
    return date.fromisoformat(f"{month}-01").strftime("%b %Y")


def gst_pdf(path, app, months):
    rows = [["Month", "Taxable sales", "Tax"]]
    rows += [[month_name(m["month"]), indian(m["taxable_sales"]), indian(m["tax"])] for m in months]
    rows.append(
        [
            "Total",
            indian(sum(m["taxable_sales"] for m in months)),
            indian(sum(m["tax"] for m in months)),
        ]
    )
    write(
        path,
        "GST Sales Summary",
        app,
        "Financial year 2025-26, amounts in Rs.",
        rows,
        [150, 150, 150],
    )


def loan_list_pdf(path, app, loans):
    rows = [["Lender", "Monthly EMI", "Outstanding"]]
    rows += [
        [loan["lender"], indian(loan["monthly_emi"]), indian(loan["outstanding"])] for loan in loans
    ]
    note = None if loans else "No existing loans."
    write(path, "List of Existing Loans", app, "Amounts in Rs.", rows, [220, 120, 120], note)


def bank_pdf(path, app, month, layout):
    if layout == 1:
        rows = [["Date", "Narration", "Debit", "Credit", "Balance"]]
        for r in month["rows"]:
            rows.append(
                [
                    date.fromisoformat(r["date"]).strftime("%d/%m/%Y"),
                    r["narration"],
                    indian(r["debit"], True) if r["debit"] else "",
                    indian(r["credit"], True) if r["credit"] else "",
                    indian(r["balance"], True),
                ]
            )
        widths = [55, 260, 70, 70, 75]
        balances = [indian(month[k], True) for k in ("opening", "closing")]
        title = "Sahyadri Bank - Account Statement"
    else:
        rows = [["Txn Date", "Particulars", "Amount", "Dr/Cr", "Balance"]]
        for r in month["rows"]:
            rows.append(
                [
                    date.fromisoformat(r["date"]).strftime("%d-%b-%Y"),
                    r["narration"],
                    indian(r["debit"] or r["credit"], True),
                    "Dr" if r["debit"] else "Cr",
                    f"{indian(r['balance'], True)} Cr",
                ]
            )
        widths = [60, 265, 75, 35, 90]
        balances = [f"{indian(month[k], True)} Cr" for k in ("opening", "closing")]
        title = "Narmada Co-operative Bank - Statement of Account"
    subtitle = (
        f"Period: {month_name(month['month'])}<br/>"
        f"Opening balance: {balances[0]}<br/>Closing balance: {balances[1]}"
    )
    write(path, title, app, subtitle, rows, widths)


def render(case, folder, hidden=None):
    """hidden maps a document's name to text planted in it (for the injection test)."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    docs = case["documents"]
    app = docs["application"]

    def given(name):
        return {**app, "hidden": (hidden or {}).get(name)}

    application_pdf(folder / "application.pdf", given("application"))
    for name, make in (
        ("profit_and_loss", profit_and_loss_pdf),
        ("balance_sheet", balance_sheet_pdf),
        ("gst_summary", gst_pdf),
        ("loan_list", loan_list_pdf),
    ):
        make(folder / f"{name}.pdf", given(name), docs[name])
    for month in docs["bank_statement"]:
        path = folder / f"bank_{month['month']}.pdf"
        bank_pdf(path, given("bank_statement"), month, case["layout"])


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python -m eval.generator.pdfs <output folder>")
    for scenario in BUILDING_CASES:
        render(build(scenario), Path(sys.argv[1]) / scenario["case_id"])
        print(scenario["case_id"], "written")
