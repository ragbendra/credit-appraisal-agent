"""Apply the lending policy. Rules are run by ID from rules.yaml."""

import operator
from decimal import Decimal
from functools import cache
from pathlib import Path

import yaml

from app.calc import MISSING, NO_INTEREST, TNW_NOT_POSITIVE, Figure

RULES_FILE = Path(__file__).resolve().parents[2] / "policy" / "rules.yaml"
OPERATORS = {">=": operator.ge, "<=": operator.le, "<": operator.lt, ">": operator.gt}
PASS, REFER, OUTSIDE = "PASS", "REFER", "OUTSIDE_POLICY"


@cache
def load_rules():
    return yaml.safe_load(RULES_FILE.read_text(encoding="utf-8"))


def meets(value, condition):
    return OPERATORS[condition["op"]](value, Decimal(condition["value"]))


def apply_rule(rule, figure):
    """PASS, REFER, OUTSIDE_POLICY, or None when the rule cannot be assessed."""
    if figure.reason == MISSING:
        return None
    if figure.reason == NO_INTEREST and rule.get("also_pass") == "no_interest_cost":
        return PASS
    if figure.reason == TNW_NOT_POSITIVE and rule.get("also_outside") == "tnw_not_positive":
        return OUTSIDE
    if figure.value is None:
        return load_rules()["not_computable"]
    if meets(figure.value, rule["pass"]):
        return PASS
    if rule["outside"] and meets(figure.value, rule["outside"]):
        return OUTSIDE
    return REFER


def apply_policy(figures):
    """figures maps a metric name to a Figure. A metric not given is missing."""
    return {
        rule["id"]: apply_rule(rule, figures.get(rule["metric"], Figure(reason=MISSING)))
        for rule in load_rules()["rules"]
    }
