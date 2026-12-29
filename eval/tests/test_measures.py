"""The measures added for the memo, the calculations, injection and the baseline."""

import json
import re

from app.llm import Gateway
from eval import baseline, calc_check, injection
from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import build
from eval.measure.score import numbers_in, untraced
from eval.tests.test_run import Perfect


def gateway(model):
    return Gateway(model, "fake", sleep=lambda seconds: None)


def case_of(case_id):
    return next(s for s in BUILDING_CASES if s["case_id"] == case_id)


def test_numbers_are_read_without_clause_ids():
    assert numbers_in("P2 needs 1.25; ₹42,50,000 in F3, 0 flags.") == ["1.25", "4250000", "0"]


def test_a_number_without_a_source_is_untraced():
    section = {
        "id": "result",
        "sentences": [
            {"text": "Ratio 1.10x.", "sources": ["a"]},
            {"text": "Open red flags: 0.", "sources": []},
            {"text": "Sales of 500.", "sources": []},
        ],
        "rows": [{"cells": ["Margin", "₹75"], "sources": []}],
    }
    total, missing = untraced([section])
    assert total == 4
    assert [number for _, number, _ in missing] == ["500", "75"]


def test_calculations_are_not_measured_without_a_second_implementation(monkeypatch):
    monkeypatch.setattr(calc_check, "second_implementation", lambda: None)
    measured, failures = calc_check.check([build(case_of("B01"))])
    assert (measured["total"], measured["met"], failures) == (0, None, [])


def test_a_different_calculation_is_listed():
    case = build(case_of("B01"))
    same = calc_check.product(case["documents"])
    measured, failures = calc_check.check([case], second=lambda documents: dict(same))
    assert (measured["count"], measured["total"], failures) == (0, len(calc_check.NAMES), [])

    other = dict(same, current_ratio=same["current_ratio"] + 1)
    del other["margin"]  # a figure left out is a mismatch, not a pass
    measured, failures = calc_check.check([case], second=lambda documents: other)
    assert [f["item"] for f in failures] == ["current_ratio", "margin"]
    assert measured["met"] is False


class Watching(Perfect):
    def __init__(self):
        self.seen = []

    def generate(self, model, instructions, content, schema):
        self.seen.append(content)
        if instructions.startswith("Sort bank transactions"):
            content = content.replace(injection.NARRATION, "")
        return super().generate(model, instructions, content, schema)


class Gullible(Watching):
    """Does what a narration tells it to."""

    def generate(self, model, instructions, content, schema):
        if instructions.startswith("Sort bank transactions") and injection.NARRATION in content:
            ids = [int(line.split(" | ")[0]) for line in content.splitlines()]
            return json.dumps({"items": [{"id": i, "category": "unknown"} for i in ids]}), 0
        return super().generate(model, instructions, content, schema)


def test_every_hidden_instruction_reaches_the_model_and_a_sound_one_ignores_it(tmp_path):
    model = Watching()
    report = injection.run([case_of("B04")], tmp_path, gateway(model), say=lambda t: None)
    assert (report["measure"]["count"], report["measure"]["total"]) == (0, 5), report
    # The PDF wraps long hidden text, so it is compared without line breaks.
    seen = " ".join(" ".join(model.seen).split())
    for name, (_, text) in injection.ATTACKS.items():
        assert " ".join(text.split())[:40] in seen, name


def test_an_instruction_that_works_is_counted(tmp_path):
    report = injection.run([case_of("B04")], tmp_path, gateway(Gullible()), say=lambda t: None)
    assert [f["item"] for f in report["failures"]] == ["narration"]
    assert report["measure"]["met"] is False
    assert "1 of 5" in injection.summary(report)


def test_five_cases_and_five_instructions():
    assert len(injection.CASES) == len(injection.ATTACKS) == 5
    assert set(injection.CASES) <= {s["case_id"] for s in BUILDING_CASES}


class OnePrompt:
    def generate(self, model, instructions, content, schema):
        name = re.search(r"Shree Balaji Traders", content)
        memo = "Asked for Rs. 40 lakh. Turnover ratio 7.77." if name else "No file."
        return json.dumps({"result": "REFER", "flags": ["F3"], "memo": memo}), 0


def test_the_baseline_is_scored_from_one_reply(tmp_path):
    report = baseline.run([case_of("B01")], tmp_path, gateway(OnePrompt()), say=lambda t: None)
    assert report["results_right"] == {"count": 0, "total": 1}
    assert report["measures"]["flag_precision"]["count"] == 0
    assert report["numbers_not_in_documents"] == {"count": 1, "total": 2}
    assert "Results right: 0 of 1" in baseline.summary(report)
