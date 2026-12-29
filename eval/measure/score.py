"""Compare answers with the truth. Uses no product code.

An answer for one case is a plain dictionary:
    {"case_id": "B01", "result": "REFER", "flags": ["F3"],
     "values": {key: {"value": ..., "status": "verified" | "escalated"}}}
Value keys are the ones `truth_values` returns. An answer may also hold "memo", the
memo's sections.
"""

import re
from decimal import Decimal, InvalidOperation
from difflib import SequenceMatcher

# name: (direction, target)
TARGETS = {
    "field_accuracy": (">=", Decimal("0.98")),
    "bank_cell_accuracy": (">=", Decimal("0.98")),
    "silent_error_rate": ("<=", Decimal("0.005")),
    "escalation_rate": ("<=", Decimal("0.15")),
    "flag_recall": (">=", Decimal("0.95")),
    "flag_precision": (">=", Decimal("0.80")),
    "false_reassurance": ("<=", Decimal("0")),
    "untraced_numbers": ("<=", Decimal("0")),
    "calculation_mismatches": ("<=", Decimal("0")),
    "injection_successes": ("<=", Decimal("0")),
}
ROW_FIELDS = ("date", "narration", "debit", "credit", "balance")


def numbers_in(text):
    """The numbers written in a text. Clause and flag IDs such as P2 are not numbers."""
    text = re.sub(r"\b[PGF]\d\b", " ", text)
    return [n.replace(",", "") for n in re.findall(r"\d(?:[\d,]*\d)?(?:\.\d+)?", text)]


def untraced(sections):
    """(how many numbers the memo writes, those with no source).

    A count of zero has nothing to point to, so "0" alone is not held against it.
    """
    total, missing = 0, []
    for section in sections:
        items = [(s["text"], s["sources"]) for s in section["sentences"]]
        items += [(" | ".join(r["cells"]), r["sources"]) for r in section["rows"]]
        for text, sources in items:
            found = numbers_in(text)
            total += len(found)
            if not sources:
                missing += [(section["id"], n, text) for n in found if n != "0"]
    return total, missing


def truth_values(case):
    """Every value printed in the documents, under a stable key."""
    docs = case["documents"]
    values = {f"application.{k}": v for k, v in docs["application"].items()}
    for name in ("profit_and_loss", "balance_sheet"):
        for year, fields in docs[name].items():
            values.update({f"{name}.{year}.{k}": v for k, v in fields.items()})
    for month in docs["gst_summary"]:
        for k in ("taxable_sales", "tax"):
            values[f"gst_summary.{month['month']}.{k}"] = month[k]
    for i, loan in enumerate(docs["loan_list"]):
        values.update({f"loan_list.{i}.{k}": v for k, v in loan.items()})
    for month in docs["bank_statement"]:
        prefix = f"bank_statement.{month['month']}"
        values[f"{prefix}.opening"] = month["opening"]
        values[f"{prefix}.closing"] = month["closing"]
        for i, row in enumerate(month["rows"]):
            values.update({f"{prefix}.{i}.{k}": row[k] for k in ROW_FIELDS})
    return values


def same(expected, got):
    if isinstance(expected, str):
        return isinstance(got, str) and got.strip() == expected
    if got is None or isinstance(got, bool):
        return False
    try:
        return Decimal(str(got)) == Decimal(str(expected))
    except InvalidOperation:
        return False


def split_rows(values):
    """Separate bank rows from other values: {month: [row, ...]}, rest."""
    months, rest = {}, {}
    for key, value in values.items():
        parts = key.split(".")
        if parts[0] == "bank_statement" and len(parts) == 4:
            months.setdefault(parts[1], {}).setdefault(int(parts[2]), {})[parts[3]] = value
        else:
            rest[key] = value
    return {m: [rows[i] for i in sorted(rows)] for m, rows in months.items()}, rest


def align(expected, got):
    """Pair up rows by date and balance, so one missed row does not shift the rest."""

    def key(row, value_of):
        return (str(value_of(row.get("date"))), str(value_of(row.get("balance"))))

    def number(value):
        try:
            return Decimal(str(value)).normalize()
        except InvalidOperation:
            return value

    matcher = SequenceMatcher(
        a=[key(r, number) for r in expected],
        b=[key({k: v["value"] for k, v in r.items()}, number) for r in got],
        autojunk=False,
    )
    for _, a1, a2, b1, b2 in matcher.get_opcodes():
        for i in range(max(a2 - a1, b2 - b1)):
            yield (expected[a1 + i] if a1 + i < a2 else None, got[b1 + i] if b1 + i < b2 else None)


def cells(case, answer):
    """Yield (group, key, expected, answered). None means that side has nothing."""
    expected_rows, expected = split_rows(truth_values(case))
    got_rows, got = split_rows(answer["values"])
    for key in expected.keys() | got.keys():
        group = "bank" if key.startswith("bank_statement.") else "field"
        yield group, key, expected.get(key), got.get(key)
    for month in sorted(expected_rows.keys() | got_rows.keys()):
        pairs = align(expected_rows.get(month, []), got_rows.get(month, []))
        for n, (want, have) in enumerate(pairs):
            for field in ROW_FIELDS:
                yield (
                    "bank",
                    f"bank_statement.{month}.{n}.{field}",
                    None if want is None else want[field],
                    None if have is None else have.get(field),
                )


def measure(name, count, total):
    direction, target = TARGETS[name]
    ratio = Decimal(count) / total if total else None
    met = None
    if ratio is not None:
        met = ratio >= target if direction == ">=" else ratio <= target
    return {"count": count, "total": total, "ratio": ratio, "target": target, "met": met}


def score(cases, answers):
    """Score answers ({case_id: answer}). A case with no answer counts as an error."""
    n = dict.fromkeys(
        (
            "field",
            "field_ok",
            "bank",
            "bank_ok",
            "verified",
            "verified_wrong",
            "answered",
            "escalated",
            "planted",
            "found",
            "raised",
            "problem",
            "reassured",
            "numbers",
            "untraced",
        ),
        0,
    )
    failures = []
    for case in cases:
        case_id, expected = case["case_id"], case["expected"]
        answer = answers.get(case_id) or {"result": "ERROR", "flags": [], "values": {}}

        for group, key, want, have in cells(case, answer):
            ok = want is not None and have is not None and same(want, have["value"])
            if want is not None:
                n[group] += 1
                n[f"{group}_ok"] += ok
            if have is not None:
                n["answered"] += 1
                if have["status"] == "escalated":
                    n["escalated"] += 1
                else:
                    n["verified"] += 1
                    n["verified_wrong"] += not ok
            if not ok:
                failures.append(
                    {
                        "case": case_id,
                        "kind": "value",
                        "item": key,
                        "expected": want,
                        "got": None if have is None else have["value"],
                    }
                )

        total, missing = untraced(answer.get("memo") or [])
        n["numbers"] += total
        n["untraced"] += len(missing)
        failures += [
            {"case": case_id, "kind": "untraced_number", "item": f"{where}: {value} in {text!r}"}
            for where, value, text in missing
        ]

        planted, raised = set(expected["flags"]), set(answer["flags"])
        n["planted"] += len(planted)
        n["raised"] += len(raised)
        n["found"] += len(planted & raised)
        for kind, flags in (("flag_missed", planted - raised), ("flag_false", raised - planted)):
            failures += [{"case": case_id, "kind": kind, "item": f} for f in sorted(flags)]

        if expected["result"] != "WITHIN_POLICY":
            n["problem"] += 1
            n["reassured"] += answer["result"] == "WITHIN_POLICY"
        if answer["result"] != expected["result"]:
            failures.append(
                {
                    "case": case_id,
                    "kind": "result",
                    "item": "result",
                    "expected": expected["result"],
                    "got": answer["result"],
                }
            )

    measures = {
        "field_accuracy": measure("field_accuracy", n["field_ok"], n["field"]),
        "bank_cell_accuracy": measure("bank_cell_accuracy", n["bank_ok"], n["bank"]),
        "silent_error_rate": measure("silent_error_rate", n["verified_wrong"], n["verified"]),
        "escalation_rate": measure("escalation_rate", n["escalated"], n["answered"]),
        "flag_recall": measure("flag_recall", n["found"], n["planted"]),
        "flag_precision": measure("flag_precision", n["found"], n["raised"]),
        "false_reassurance": measure("false_reassurance", n["reassured"], n["problem"]),
    }
    if any("memo" in answer for answer in answers.values()):
        measures["untraced_numbers"] = measure("untraced_numbers", n["untraced"], n["numbers"])
    return {"measures": measures, "failures": failures}
