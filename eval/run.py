"""Run the cases through the product and measure the answers.

    python -m eval.run             the 10 building cases
    python -m eval.run --final     the 30 final cases, only once the build is frozen

Needs GEMINI_API_KEY and LLM_MODEL. Model replies are kept in eval/out/cache,
so a run that stops part way (for example on a daily limit) can be repeated.
"""

import argparse
import json
import sys
from pathlib import Path

from app import memo
from app.db.store import stored
from app.extract.values import CONFIRMED, ESCALATED
from app.llm import Gateway, ModelError
from app.memo_facts import Case
from app.reading import read_case
from app.result import ERROR, assess
from app.transactions import from_values, sort_transactions
from eval import calc_check
from eval.generator.final_cases import FINAL_CASES
from eval.generator.pdfs import render
from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import build
from eval.measure.score import TARGETS, score

OUT = Path(__file__).parent / "out"
# The only planted problems a simulated officer may confirm.
OFFICER_FLAGS = {"F1": "bank_rows", "F9": "balance_sheet"}


def confirm_and_assess(reading, rows, flags):
    """The officer confirms that the document really says what was read."""
    checks = {OFFICER_FLAGS[f] for f in flags}
    for check in reading.checks:
        if not check.ok and check.id.split(":")[0] in checks:
            for key in check.keys:
                if key in reading.values:
                    reading.values[key].status = CONFIRMED
    return assess(reading, rows).result


def write_memo(name, reading, rows, found, gateway):
    """The memo the product would write. It has none while a value is still in doubt."""
    if any(v.status == ESCALATED for v in reading.values.values()):
        return []
    data = stored(found, reading.checks, {})
    by_key = {t.key: t for t in rows}
    return memo.compose(Case(name, data, reading.values, by_key), lambda: gateway)


def run_case(case, folder, gateway, hidden=None):
    render(case, folder, hidden)
    answer = {"case_id": case["case_id"], "result": ERROR, "flags": [], "values": {}}
    notes, after_officer = [], None
    try:
        reading = read_case(sorted(folder.glob("*.pdf")), gateway)
        # Kept before sorting, so what was read is still measured if sorting fails.
        answer["values"] = {
            k: {"value": v.value, "status": v.status} for k, v in reading.values.items()
        }
        notes += [f"missing document: {k}" for k in reading.missing_documents]
        notes += [f"file not used: {Path(f).name}" for f in reading.unused_files]
        rows = from_values(reading.values)[0]
        sort_transactions(rows, gateway)
        found = assess(reading, rows)
        answer["result"] = found.result
        answer["flags"] = [f.id for f in found.flags]
        if found.bank:
            answer["adjusted_credits"] = str(found.bank["adjusted_credits"])
        name = case["documents"]["application"]["business_name"]
        answer["memo"] = write_memo(name, reading, rows, found, gateway)
        notes += found.reasons
        planted = sorted(set(case["expected"]["flags"]) & set(OFFICER_FLAGS))
        if planted:
            after_officer = confirm_and_assess(reading, rows, planted)
    except ModelError as error:
        notes.append(str(error))
    return answer, after_officer, notes


def run(scenarios, out, gateway, say=print):
    cases, answers, per_case = [], {}, []
    for scenario in scenarios:
        case = build(scenario)
        case_id = case["case_id"]
        answer, after_officer, notes = run_case(case, out / case_id, gateway)
        cases.append(case)
        answers[case_id] = answer
        expected = case["expected"]
        line = {
            "case": case_id,
            "expected": expected["result"],
            "got": answer["result"],
            "expected_after_officer": expected["result_if_confirmed"],
            "got_after_officer": after_officer,
            "notes": notes,
        }
        per_case.append(line)
        say(describe(line))
    report = score(cases, answers)
    measured, mismatches = calc_check.check(cases)
    report["measures"]["calculation_mismatches"] = measured
    report["failures"] += mismatches
    report["memos"] = sum(bool(a.get("memo")) for a in answers.values())
    report["cases"] = per_case
    report["model"] = gateway.model
    report["calls"] = {
        "sent": sum(not c["cached"] for c in gateway.calls),
        "from_cache": sum(c["cached"] for c in gateway.calls),
        "tokens": sum(c.get("tokens") or 0 for c in gateway.calls),
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / "report.json").write_text(json.dumps(report, indent=2, default=str), encoding="utf-8")
    return report


def describe(line):
    text = f"{line['case']}: expected {line['expected']}, got {line['got']}"
    if line["expected_after_officer"]:
        text += (
            f"; after officer: expected {line['expected_after_officer']}, "
            f"got {line['got_after_officer']}"
        )
    if line["got"] != line["expected"]:
        text += "".join(f"\n    {note}" for note in line["notes"][:8])
    return text


def summary(report, shown=40):
    lines = [
        f"\nModel: {report['model']}   calls sent: {report['calls']['sent']}, "
        f"from cache: {report['calls']['from_cache']}, "
        f"tokens: {report['calls']['tokens']}",
        f"Memos written: {report['memos']} of {len(report['cases'])} cases",
    ]
    errors = sum(c["got"] == ERROR for c in report["cases"])
    if errors:
        lines.append(
            f"{errors} case(s) ended in ERROR, so these figures are NOT a "
            "measurement. Fix the cause and run again."
        )
    lines.append("")
    for name, m in report["measures"].items():
        ratio = "n/a" if m["ratio"] is None else f"{float(m['ratio']):.2%}"
        met = {True: "met", False: "MISSED", None: "not measured"}[m["met"]]
        direction, target = TARGETS[name]
        lines.append(
            f"{name:20} {m['count']:>5} of {m['total']:<5} {ratio:>8}   "
            f"target {direction} {float(target):.1%}  {met}"
        )
    failures = report["failures"]
    lines.append(f"\nFailures: {len(failures)}")
    for f in failures[:shown]:
        detail = f" expected {f['expected']!r}, got {f['got']!r}" if "expected" in f else ""
        lines.append(f"  {f['case']} {f['kind']} {f['item']}{detail}")
    if len(failures) > shown:
        lines.append(f"  ... {len(failures) - shown} more in report.json")
    return "\n".join(lines)


def arguments(argv=None):
    """Which cases to use and where their run is saved. An unknown option stops the run."""
    parser = argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument(
        "--final",
        action="store_true",
        help="use the 30 final cases; only once the build is frozen",
    )
    if parser.parse_args(argv).final:
        return FINAL_CASES, OUT / "final"
    return BUILDING_CASES, OUT


def main(argv=None):
    scenarios, folder = arguments(argv)
    try:
        gateway = Gateway.from_env(cache_dir=OUT / "cache")
    except ModelError as error:
        sys.exit(str(error))
    report = run(scenarios, folder, gateway, say=lambda text: print(text, flush=True))
    print(summary(report))


if __name__ == "__main__":
    main()
