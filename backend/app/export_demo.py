"""Save finished cases as static files for the read-only demo.

The demo has no API, database or model behind it. It serves what this writes, so run
the cases for real first, then from the backend folder:

    python -m app.export_demo 1 2 3
"""

import argparse
import json
import shutil
import urllib.error
import urllib.request
import uuid
from pathlib import Path

PARTS = ("values", "findings", "transactions", "audit")
# The demo cannot ask a model, so it shows the answers to these.
QUESTIONS = (
    "What current ratio does the policy need?",
    "What happens if a loan seen in the bank account was not declared?",
    "How is the eligible loan amount worked out?",
    "What interest rate will the loan carry?",
)


def export(fetch, ask, case_ids, out):
    """`fetch(path)` and `ask(question)` return the bytes the API answers with.

    `fetch` returns None for something the API does not have.
    """
    listed = [c for c in json.loads(fetch("/cases")) if c["id"] in case_ids]
    if missing := set(case_ids) - {c["id"] for c in listed}:
        raise SystemExit(f"No such case: {sorted(missing)}")
    if unread := [c["id"] for c in listed if c["status"] not in ("review", "closed")]:
        raise SystemExit(f"These cases have not been processed yet: {unread}")

    # Asked before anything is replaced, so a model failure leaves the old files.
    answers = [{"question": q, **json.loads(ask(q))} for q in QUESTIONS]

    out = Path(out)
    shutil.rmtree(out / "cases", ignore_errors=True)  # cases exported earlier

    def save(path, content):
        target = out / path.lstrip("/")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)

    save("/cases.json", json.dumps(listed).encode())
    save("/policy/answers.json", json.dumps(answers).encode())
    for case in listed:
        url = f"/cases/{case['id']}"
        save(f"{url}.json", fetch(url))
        parts = {part: fetch(f"{url}/{part}") for part in PARTS}
        for part, content in parts.items():
            save(f"{url}/{part}.json", content)
        # A case with values still in doubt has no memo.
        if memo := fetch(f"{url}/memo"):
            save(f"{url}/memo.json", memo)
        # Only the Verify screen shows pages, and only for values that were in doubt.
        pages = {
            (v["document_id"], v["page"] or 1)
            for v in json.loads(parts["values"])
            if v["status"] != "verified" and v["document_id"]
        }
        for document, page in sorted(pages):
            path = f"{url}/documents/{document}/pages/{page}"
            save(f"{path}.png", fetch(path))
        print(f"{case['name']}: saved, with {len(pages)} page images")


def main():
    parser = argparse.ArgumentParser(description="Save cases for the read-only demo.")
    parser.add_argument("cases", type=int, nargs="+", help="case numbers, as shown on screen")
    parser.add_argument("--api", default="http://127.0.0.1:8000")
    parser.add_argument("--out", default="../frontend/public/demo")
    args = parser.parse_args()

    def fetch(path):
        try:
            with urllib.request.urlopen(args.api + path, timeout=60) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code == 404 and path.endswith("/memo"):
                return None
            raise

    def ask(question):
        request = urllib.request.Request(
            args.api + "/policy/ask",
            data=json.dumps({"question": question}).encode(),
            headers={"Content-Type": "application/json", "Idempotency-Key": str(uuid.uuid4())},
        )
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.read()

    export(fetch, ask, set(args.cases), args.out)


if __name__ == "__main__":
    main()
