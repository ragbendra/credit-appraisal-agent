"""The final set as it is declared. Nothing here builds or runs a final case."""

from collections import Counter

from eval.generator.final_cases import FINAL_CASES
from eval.generator.scenarios import BUILDING_CASES


def test_mix_of_results():
    assert Counter(s["expected_result"] for s in FINAL_CASES) == {
        "WITHIN_POLICY": 10,
        "REFER": 8,
        "OUTSIDE_POLICY": 8,
        "INSUFFICIENT_INFORMATION": 4,
    }


def test_every_flag_is_planted_at_least_three_times():
    planted = Counter(flag for s in FINAL_CASES for flag in s["expected_flags"])
    assert set(planted) == {f"F{i}" for i in range(1, 10)}
    assert min(planted.values()) >= 3


def test_no_case_repeats_or_reuses_a_building_case():
    both = BUILDING_CASES + FINAL_CASES
    for field in ("case_id", "seed", "business_name"):
        assert len({s[field] for s in both}) == len(both), field
