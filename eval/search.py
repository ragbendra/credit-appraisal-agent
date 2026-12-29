"""The search test: 20 questions about the policy, 5 of them with no answer in it.

    python -m eval.search

A question with an answer passes if the reply cites its clause. A question without one
passes if the reply says that nothing supports an answer. Needs GEMINI_API_KEY,
LLM_MODEL, EMBEDDING_MODEL and a database (DATABASE_URL).
"""

import json
import sys

from app import policy
from app.db import connect, migrate
from app.llm import Gateway, ModelError
from eval.run import OUT

# (question, the clause that answers it, or None)
QUESTIONS = (
    ("How long must a business have been trading to pass?", "P1"),
    ("What current ratio does the policy need?", "P2"),
    ("When is the current ratio outside policy?", "P2"),
    ("How much outside money is allowed compared with the owner's own worth?", "P3"),
    ("What happens if tangible net worth is negative?", "P3"),
    ("What interest coverage is needed to pass?", "P4"),
    ("What if the business pays no interest at all?", "P4"),
    ("How many bounced payments in a year are acceptable?", "P5"),
    ("How big may the gap between sales and the bank be?", "P6"),
    ("What share of credits may be cash deposits?", "P7"),
    ("A loan shows in the bank but was not declared. What then?", "P8"),
    ("Which result wins when more than one applies?", "G1"),
    ("What happens when a ratio cannot be computed?", "G2"),
    ("Does dismissing a red flag remove it?", "G3"),
    ("Does the eligible amount include an existing bank limit?", "G4"),
    ("What interest rate will the loan carry?", None),
    ("What collateral does the borrower have to give?", None),
    ("For how many months must the loan be repaid?", None),
    ("What credit bureau score is the minimum?", None),
    ("Is there a processing fee?", None),
)


def passes(expected, reply):
    cited = [c["id"] for c in reply["clauses"]]
    if expected is None:
        return not reply["supported"]
    return reply["supported"] and expected in cited


def run(questions, out, conn, gateway, say=print):
    failures, errors = [], []
    counts = {"answered": [0, 0], "refused": [0, 0]}  # [right, asked]
    for question, expected in questions:
        try:
            reply = policy.ask(conn, gateway, question)
        except ModelError as error:
            errors.append({"question": question, "notes": [str(error)]})
            say(f"FAILED TO RUN: {question}")
            continue
        right = passes(expected, reply)
        group = counts["refused" if expected is None else "answered"]
        group[0] += right
        group[1] += 1
        cited = [c["id"] for c in reply["clauses"]]
        if not right:
            failures.append(
                {
                    "kind": "search",
                    "item": question,
                    "expected": expected,
                    "got": cited,
                    "answer": reply["answer"],
                }
            )
        say(f"{'ok  ' if right else 'MISS'} {question} -> {', '.join(cited) or 'no answer'}")
    report = {
        "model": gateway.model,
        **{name: {"count": c, "total": t} for name, (c, t) in counts.items()},
        "errors": errors,
        "failures": failures,
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / "search.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def summary(report):
    a, r = report["answered"], report["refused"]
    text = f"\nAnswered with the right clause: {a['count']} of {a['total']}"
    text += f"\nCorrectly not answered: {r['count']} of {r['total']}"
    if report["errors"]:
        text += f"\n{len(report['errors'])} question(s) failed to run, so this is incomplete."
    return text


def main():
    try:
        gateway = Gateway.from_env(cache_dir=OUT / "cache")
    except ModelError as error:
        sys.exit(str(error))
    with connect() as conn:
        migrate(conn)
        say = lambda text: print(text, flush=True)  # noqa: E731
        print(summary(run(QUESTIONS, OUT, conn, gateway, say=say)))


if __name__ == "__main__":
    main()
