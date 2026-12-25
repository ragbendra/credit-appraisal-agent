"""From uploaded files to checked values, with one retry of the model's part."""

from dataclasses import dataclass, field

from app import checks
from app.extract import bank, documents
from app.extract.pdf import read_pdf
from app.extract.values import settle

REQUIRED = (
    "application",
    "profit_and_loss",
    "balance_sheet",
    "gst_summary",
    "loan_list",
    "bank_statement",
)


@dataclass
class Reading:
    values: dict = field(default_factory=dict)
    checks: list = field(default_factory=list)
    missing_documents: list = field(default_factory=list)
    unused_files: list = field(default_factory=list)  # not identified or not readable
    pages: dict = field(default_factory=dict)  # file name -> page sizes
    context: dict = field(default_factory=dict)  # what the checks need to run again


def read_case(paths, gateway):
    """ModelError is not caught here: the case must then end in ERROR."""
    result = Reading()
    by_kind = {}
    for path in paths:
        try:
            document = read_pdf(path)
        except Exception:  # a damaged file is reported, never skipped in silence
            result.unused_files.append(str(path))
            continue
        if document.kind is None:
            result.unused_files.append(str(path))
            continue
        result.pages[document.name] = document.sizes
        by_kind.setdefault(document.kind, []).append(document)

    # Two files of the same kind are doubtful, except monthly bank statements.
    for kind, found in by_kind.items():
        if kind != "bank_statement" and len(found) > 1:
            result.unused_files += [d.name for d in found]
            found.clear()
    result.missing_documents = [k for k in REQUIRED if not by_kind.get(k)]

    def years(kind):
        return sorted(
            {
                documents.year_of(h)
                for d in by_kind.get(kind, [])
                for t in d.tables
                for h in t[0].cells
            }
            - {None}
        )

    profit_years, sheet_years = years("profit_and_loss"), years("balance_sheet")
    latest = max(profit_years + sheet_years, default=None)

    def attempt(retry):
        values, months, duplicates = {}, [], []
        for kind in REQUIRED:
            for document in by_kind.get(kind, []):
                use_cache = document.name not in retry
                if kind != "bank_statement":
                    values.update(documents.extract(document, kind, latest, gateway, use_cache))
                    continue
                month, found = bank.extract(document, gateway, use_cache)
                if month is None:
                    result.unused_files.append(document.name)
                elif month in months:
                    duplicates.append(month)
                else:
                    months.append(month)
                    values.update(found)
        context = {
            "months": months,
            "duplicates": duplicates,
            "profit_years": profit_years,
            "sheet_years": sheet_years,
            "texts": {d.name: d.pages for found in by_kind.values() for d in found},
        }
        return values, checks.run_all(values, context), context

    unused_before = list(result.unused_files)
    values, done, context = attempt(retry=set())
    doubtful = {v.document for v in values.values() if v.status == "escalated"}
    doubtful |= {values[k].document for c in done if not c.ok for k in c.keys if k in values}
    if doubtful:
        result.unused_files = unused_before
        values, done, context = attempt(retry=doubtful)

    settle(values, done)
    result.values, result.checks, result.context = values, done, context
    return result
