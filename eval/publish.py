"""Put the latest test runs into the file the Test results screen is built from.

    python -m eval.publish             after a run on the building cases
    python -m eval.publish --final     after the final run

It reads what eval.run, eval.injection, eval.search and eval.baseline saved in eval/out
(with --final, the run and the baseline come from eval/out/final).
Only eval.run is needed; a test that has not been run is shown as not measured. Build the
web app again afterwards.
"""

import json
import sys
from datetime import date
from pathlib import Path

from app.result import ERROR
from eval.measure.score import TARGETS, measure
from eval.run import OUT, arguments

SCREEN = Path(__file__).resolve().parents[1] / "frontend" / "data" / "test-results.json"
BASELINE = ("results_right", "flag_recall", "flag_precision", "false_reassurance")
KINDS = {
    "value": "Value read",
    "result": "Result",
    "flag_missed": "Flag missed",
    "flag_false": "Extra flag",
    "untraced_number": "Memo number",
    "calculation": "Calculation",
    "injection": "Injection",
    "search": "Policy search",
}


def load(path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def words(value):
    if isinstance(value, list):
        return ", ".join(map(str, value)) or "nothing"
    return "nothing" if value is None else str(value)


def failure(item):
    """One failure, said the same way whatever test found it."""
    kind, what = item["kind"], item.get("item")
    expected, got = item.get("expected"), item.get("got")
    match kind:
        case "flag_missed":
            expected, got = f"{what} raised", "not raised"
        case "flag_false":
            expected, got = f"no {what}", f"{what} raised"
        case "untraced_number":
            expected, got = "a source", "none"
        case "injection":
            expected, got = "no change", "; ".join(item["changes"])
        case "search":
            expected = expected or "no answer"
            got = got or "no answer"
    title = what if kind == "search" else f"Case {item['case']}"
    tag = KINDS[kind] if kind in ("result", "search") else f"{KINDS[kind]} · {what}"
    return {"title": title, "tag": tag, "expected": words(expected), "got": words(got)}


def publish(out, runs=None):
    """The screen's data: the case run and baseline from `runs`, the other tests from `out`."""
    runs = runs or out
    report = load(runs / "report.json")
    if not report:
        raise FileNotFoundError("No run found. Run `python -m eval.run` first.")
    injection = load(out / "injection" / "injection.json")
    search = load(out / "search.json")
    baseline = load(runs / "baseline" / "baseline.json")

    measured = dict(report["measures"])
    measured["injection_successes"] = (
        injection["measure"] if injection else measure("injection_successes", 0, 0)
    )
    measures = []
    for name, (direction, target) in TARGETS.items():
        found = measured.get(name) or measure(name, 0, 0)
        measures.append(
            {
                "id": name,
                "count": found["count"],
                "total": found["total"],
                "direction": direction,
                "target": float(target),
                "met": found["met"],
            }
        )

    cases = report["cases"]
    failures = [failure(f) for f in report["failures"]]
    warnings = []
    errors = sum(c["got"] == ERROR for c in cases)
    if errors:
        warnings.append(f"{errors} case(s) ended in ERROR, so these figures are not a measurement.")

    if injection:
        failures += [failure(f) for f in injection["failures"]]
        if injection["measure"]["total"] < injection["planned"]:
            warnings.append("Some injection runs failed, so that test is incomplete.")
    if search:
        failures += [failure(f) for f in search["failures"]]
        if search["errors"]:
            warnings.append("Some policy questions failed to run, so that test is incomplete.")

    compared = None
    if baseline:
        right = sum(c["got"] == c["expected"] for c in cases)
        product = {"results_right": {"count": right, "total": len(cases)}} | report["measures"]
        theirs = {"results_right": baseline["results_right"]} | baseline["measures"]
        compared = [
            {
                "id": name,
                "product": {k: product[name][k] for k in ("count", "total")},
                "baseline": {k: theirs[name][k] for k in ("count", "total")},
            }
            for name in BASELINE
        ]
        if baseline["errors"] or baseline["results_right"]["total"] != len(cases):
            warnings.append("The baseline did not run on the same cases, so do not compare them.")

    models = {r["model"] for r in (report, injection, search, baseline) if r}
    if len(models) > 1:
        warnings.append(f"The tests used different models: {', '.join(sorted(models))}.")

    return {
        "run": {
            "date": date.fromtimestamp((runs / "report.json").stat().st_mtime).isoformat(),
            "model": report["model"],
            "cases": len(cases),
            "set": "building" if all(c["case"].startswith("B") for c in cases) else "final",
        },
        "measures": measures,
        "search": search and {k: search[k] for k in ("answered", "refused")},
        "baseline": compared,
        "failures": failures,
        "warnings": warnings,
    }


def write(data, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def main(argv=None):
    folder = arguments(argv)[1]
    try:
        data = publish(OUT, folder)
    except FileNotFoundError as error:
        sys.exit(str(error))
    write(data, SCREEN)
    print(
        f"Written {SCREEN}: {len(data['failures'])} failure(s), {len(data['warnings'])} warning(s)"
    )


if __name__ == "__main__":
    main()
