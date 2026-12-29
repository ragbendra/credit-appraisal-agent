"""The measuring run, with fake models."""

import json

import pytest

from app.llm import Gateway, Transient
from eval import run as runner
from eval.generator.final_cases import FINAL_CASES
from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import build
from eval.tests.test_extraction import PerfectModel

CATEGORY = {
    row["narration"]: row["category"]
    for scenario in BUILDING_CASES
    for month in build(scenario)["documents"]["bank_statement"]
    for row in month["rows"]
}


class Perfect(PerfectModel):
    def generate(self, model, instructions, content, schema):
        if "credit memo" in instructions:
            return json.dumps({"sections": []}), 0  # the fixed sentences are used
        if instructions.startswith("Sort bank transactions"):
            lines = [line.split(" | ") for line in content.splitlines()]
            return json.dumps(
                {"items": [{"id": int(i), "category": CATEGORY[n]} for i, _, n in lines]}
            ), 0
        return super().generate(model, instructions, content, schema)


class Down:
    def generate(self, model, instructions, content, schema):
        raise Transient("429")


class SortingDown(Perfect):
    def generate(self, model, instructions, content, schema):
        if instructions.startswith("Sort bank transactions"):
            raise Transient("429")
        return super().generate(model, instructions, content, schema)


def gateway(model):
    return Gateway(model, "fake", sleep=lambda seconds: None)


def test_a_perfect_model_scores_full_marks(tmp_path):
    report = runner.run(BUILDING_CASES, tmp_path, gateway(Perfect()), say=lambda t: None)
    assert report["failures"] == []
    measures = dict(report["measures"])
    # There is no second implementation here, so nothing can be compared with it.
    assert measures.pop("calculation_mismatches")["met"] is None
    assert all(m["met"] for m in measures.values()), measures
    assert report["memos"] == 9  # B10 has values in doubt
    b10 = report["cases"][-1]
    assert (b10["got"], b10["got_after_officer"]) == ("INSUFFICIENT_INFORMATION", "REFER")
    assert [c["case"] for c in report["cases"] if c["got_after_officer"]] == ["B10"]
    saved = json.loads((tmp_path / "report.json").read_text(encoding="utf-8"))
    assert saved["model"] == "fake" and len(saved["cases"]) == 10
    assert "false_reassurance" in runner.summary(report)


def test_a_model_that_is_down_is_an_error_and_not_a_measurement(tmp_path):
    report = runner.run(BUILDING_CASES[:2], tmp_path, gateway(Down()), say=lambda t: None)
    assert [c["got"] for c in report["cases"]] == ["ERROR", "ERROR"]
    assert report["measures"]["field_accuracy"]["ratio"] == 0
    assert "NOT a measurement" in runner.summary(report)


def test_values_are_still_measured_when_sorting_fails(tmp_path):
    report = runner.run(BUILDING_CASES[:1], tmp_path, gateway(SortingDown()), say=lambda t: None)
    assert report["cases"][0]["got"] == "ERROR"
    assert report["measures"]["field_accuracy"]["ratio"] == 1


def test_it_stops_with_a_message_without_a_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(SystemExit, match="GEMINI_API_KEY"):
        runner.main([])


def test_the_final_cases_are_used_only_when_asked_for():
    assert runner.arguments([]) == (BUILDING_CASES, runner.OUT)
    assert runner.arguments(["--final"]) == (FINAL_CASES, runner.OUT / "final")
    for mistyped in ("--fnal", "--fin"):
        with pytest.raises(SystemExit):
            runner.arguments([mistyped])
