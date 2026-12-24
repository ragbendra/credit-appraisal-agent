"""The policy text (for citing) and rules.yaml (for running) must say the same thing."""
import re
from decimal import Decimal
from pathlib import Path

import yaml

POLICY = Path(__file__).resolve().parents[2] / "policy"
RULES = yaml.safe_load((POLICY / "rules.yaml").read_text(encoding="utf-8"))["rules"]
TEXT = (POLICY / "lending_policy.md").read_text(encoding="utf-8")

WORDS = {">=": "at least", "<=": "at most", "<": "under", ">": "above"}
EXTRA = {
    "tnw_not_positive": "tangible net worth is zero or negative",
    "no_interest_cost": "there is no interest cost",
}


def amount(value, unit):
    if unit == "percent":
        return f"{(Decimal(value) * 100).normalize():f}%"
    if unit == "crore":
        return f"₹{(Decimal(value) / 10_000_000).normalize():f} crore"
    if unit == "years":
        return f"{value} years"
    return value


def limit(condition, unit):
    return f"{WORDS[condition['op']]} {amount(condition['value'], unit)}"


def refer_band(rule):
    unit, met, outside = rule["unit"], rule["pass"], rule["outside"]
    lower_is_better = met["op"] == "<="
    beyond_pass = {">=": "<", "<=": ">"}[met["op"]]
    first = limit({"op": beyond_pass, "value": met["value"]}, unit)
    if outside is None:
        return first
    if outside["value"] == met["value"]:
        return "never"
    inside_outside = "<=" if lower_is_better else ">="
    second = limit({"op": inside_outside, "value": outside["value"]}, unit)
    return f"{first} and {second}" if lower_is_better else f"{second} and {first}"


def expected_lines(rule):
    unit = rule["unit"]
    lines = [
        f"- Pass: {limit(rule['pass'], unit)}",
        f"- Refer: {refer_band(rule)}",
        f"- Outside policy: {limit(rule['outside'], unit) if rule['outside'] else 'never'}",
    ]
    if "also_outside" in rule:
        lines.append(f"- Also outside policy: {EXTRA[rule['also_outside']]}")
    if "also_pass" in rule:
        lines.append(f"- Also pass: {EXTRA[rule['also_pass']]}")
    return lines


def clauses():
    parts = re.split(r"^## (\w+) (.+)$", TEXT, flags=re.M)
    return {parts[i]: (parts[i + 1], parts[i + 2]) for i in range(1, len(parts), 3)}


def test_same_rule_ids_in_the_same_order():
    assert [r["id"] for r in RULES] == [c for c in clauses() if c.startswith("P")]


def test_titles_and_limits_match():
    for rule in RULES:
        title, body = clauses()[rule["id"]]
        assert title == rule["title"], rule["id"]
        bullets = [line for line in body.splitlines() if line.startswith("- ")]
        assert bullets == expected_lines(rule), rule["id"]


def test_no_limits_hidden_in_clause_prose():
    for rule in RULES:
        body = clauses()[rule["id"]][1]
        prose = [line for line in body.splitlines() if not line.startswith("- ")]
        assert not re.search(r"\d", " ".join(prose)), rule["id"]
