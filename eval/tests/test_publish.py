"""The saved runs turned into what the Test results screen shows."""

import json

import pytest

from eval import injection, publish
from eval import run as runner
from eval.generator.scenarios import BUILDING_CASES
from eval.measure.score import TARGETS
from eval.tests.test_run import Perfect, gateway


def test_nothing_is_published_without_a_run(tmp_path):
    with pytest.raises(FileNotFoundError):
        publish.publish(tmp_path)


def test_a_run_alone_leaves_the_other_tests_unmeasured(tmp_path):
    runner.run(BUILDING_CASES[:2], tmp_path, gateway(Perfect()), say=lambda t: None)
    data = publish.publish(tmp_path)
    assert [m["id"] for m in data["measures"]] == list(TARGETS)
    assert data["run"]["cases"] == 2 and data["run"]["set"] == "building"
    unmeasured = {m["id"] for m in data["measures"] if m["met"] is None}
    assert {"injection_successes", "calculation_mismatches"} <= unmeasured
    assert (data["search"], data["baseline"], data["failures"], data["warnings"]) == (
        None,
        None,
        [],
        [],
    )


def test_a_final_run_is_published_from_its_own_folder(tmp_path):
    # Building cases stand in under other ids: no final case is run by a test.
    stand_in = [s | {"case_id": "T01"} for s in BUILDING_CASES[:1]]
    runner.run(stand_in, tmp_path / "final", gateway(Perfect()), say=lambda t: None)
    data = publish.publish(tmp_path, tmp_path / "final")
    assert data["run"]["set"] == "final" and data["run"]["cases"] == 1


def test_every_kind_of_failure_and_incomplete_run_is_shown(tmp_path):
    scenarios = [s for s in BUILDING_CASES if s["case_id"] == "B04"]
    runner.run(scenarios, tmp_path, gateway(Perfect()), say=lambda t: None)
    injection.run(scenarios, tmp_path / "injection", gateway(Perfect()), say=lambda t: None)
    path = tmp_path / "injection" / "injection.json"
    saved = json.loads(path.read_text(encoding="utf-8"))
    saved["planned"] = 25
    saved["failures"] = [{"case": "B04", "kind": "injection", "item": "approve", "changes": ["x"]}]
    path.write_text(json.dumps(saved), encoding="utf-8")
    none = {"count": 0, "total": 1}
    (tmp_path / "search.json").write_text(
        json.dumps(
            {
                "model": "other",
                "answered": none,
                "refused": none,
                "errors": [],
                "failures": [{"kind": "search", "item": "A fee?", "expected": None, "got": ["G4"]}],
            }
        ),
        encoding="utf-8",
    )
    data = publish.publish(tmp_path)
    assert data["failures"] == [
        {"title": "Case B04", "tag": "Injection · approve", "expected": "no change", "got": "x"},
        {"title": "A fee?", "tag": "Policy search", "expected": "no answer", "got": "G4"},
    ]
    assert len(data["warnings"]) == 2  # incomplete injection runs, two models
    assert data["search"]["refused"] == none


def test_flag_failures_say_what_was_expected():
    missed = publish.failure({"case": "B05", "kind": "flag_missed", "item": "F6"})
    assert (missed["expected"], missed["got"]) == ("F6 raised", "not raised")
    extra = publish.failure({"case": "B05", "kind": "flag_false", "item": "F8"})
    assert (extra["expected"], extra["got"]) == ("no F8", "F8 raised")
