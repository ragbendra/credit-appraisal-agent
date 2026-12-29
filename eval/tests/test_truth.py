"""Check each generated case against what its scenario says is planted.

The building cases are checked by default. Once the build is frozen, set TRUTH_SET=final
to check the final cases the same way before they are run.
"""

import os
from datetime import date
from itertools import combinations
from pathlib import Path

import pytest
import yaml

from eval.generator.final_cases import FINAL_CASES
from eval.generator.scenarios import BUILDING_CASES
from eval.generator.truth import ASSET_SIDE, LIABILITY_SIDE, build

ROOT = Path(__file__).resolve().parents[2]
RULES = yaml.safe_load((ROOT / "policy/rules.yaml").read_text(encoding="utf-8"))["rules"]
SCENARIOS = FINAL_CASES if os.environ.get("TRUTH_SET") == "final" else BUILDING_CASES
CASES = {s["case_id"]: build(s) for s in SCENARIOS}
LENDER_WORDS = ("NACH", "FINANCE", "CAPITAL")


def rows_of(case):
    return [r for m in case["documents"]["bank_statement"] for r in m["rows"]]


def bad_rows(case):
    bad = 0
    for month in case["documents"]["bank_statement"]:
        balance = month["opening"]
        for r in month["rows"]:
            bad += balance + r["credit"] - r["debit"] != r["balance"]
            balance = r["balance"]
    return bad


def month_gap(case):
    months = case["documents"]["bank_statement"]
    return len(months) != 12 or any(
        a["closing"] != b["opening"] for a, b in zip(months, months[1:])
    )


def sheet_difference(sheet):
    return sum(sheet[k] for k in ASSET_SIDE) - sum(sheet[k] for k in LIABILITY_SIDE)


def adjusted(case):
    excluded = {"own_transfer", "loan_received"}
    money_in = sum(r["credit"] for r in rows_of(case) if r["category"] not in excluded)
    # Each bounce is taken off once, whether the return row is money in or out.
    returned = sum(
        r["debit"] + r["credit"] for r in rows_of(case) if r["category"] == "returned_payment"
    )
    return money_in - returned


def cash_share(case):
    cash = sum(r["credit"] for r in rows_of(case) if r["category"] == "cash_deposit")
    return cash / adjusted(case)


def returned_count(case):
    return sum(r["category"] == "returned_payment" for r in rows_of(case))


def undisclosed_loans(case):
    declared = case["documents"]["loan_list"]
    series = {}
    for r in rows_of(case):
        if r["debit"] and any(w in r["narration"] for w in LENDER_WORDS):
            series.setdefault(r["party"], []).append(r)
    count = 0
    for party, debits in series.items():
        gaps = [
            (date.fromisoformat(b["date"]) - date.fromisoformat(a["date"])).days
            for a, b in zip(debits, debits[1:])
        ]
        amounts = [r["debit"] for r in debits]
        regular = (
            len(debits) >= 3
            and all(25 <= g <= 35 for g in gaps)
            and max(amounts) <= min(amounts) * 1.05
        )
        listed = any(
            loan["lender"] == party
            and abs(amounts[0] - loan["monthly_emi"]) <= loan["monthly_emi"] * 0.05
            for loan in declared
        )
        count += regular and not listed
    return count


def circular(case):
    rows = [
        r
        for r in rows_of(case)
        if r["category"] != "returned_payment" and not r["narration"].startswith("CHQ DEP")
    ]
    credits_by_month = {}
    for r in rows:
        credits_by_month[r["date"][:7]] = credits_by_month.get(r["date"][:7], 0) + r["credit"]
    for a, b in combinations(rows, 2):
        out, back = (a, b) if a["debit"] else (b, a)
        if not (out["debit"] and back["credit"]) or out["party"] != back["party"]:
            continue
        days = (date.fromisoformat(back["date"]) - date.fromisoformat(out["date"])).days
        if (
            0 <= days <= 3
            and abs(out["debit"] - back["credit"]) <= out["debit"] * 0.02
            and back["credit"] >= 0.02 * credits_by_month[back["date"][:7]]
        ):
            return True
    return False


def big_customer(case):
    totals = {}
    for r in rows_of(case):
        if r["category"] == "customer_receipt":
            totals[r["party"]] = totals.get(r["party"], 0) + r["credit"]
    return max(totals.values()) > 0.5 * adjusted(case)


def largest_gap(case):
    docs = case["documents"]
    revenue = docs["profit_and_loss"]["2025-26"]["revenue"]
    sheets = docs["balance_sheet"]
    increase = sheets["2025-26"]["receivables"] - sheets["2024-25"]["receivables"]
    receipts = revenue + sum(m["tax"] for m in docs["gst_summary"]) - increase
    bank_gap = (receipts - adjusted(case)) / receipts
    gst_gap = (revenue - sum(m["taxable_sales"] for m in docs["gst_summary"])) / revenue
    return max(abs(bank_gap), abs(gst_gap))


def found_flags(case):
    complete = len(case["documents"]["bank_statement"]) == 12
    checks = {
        "F1": bad_rows(case) > 0,
        "F2": month_gap(case),
        "F3": complete and undisclosed_loans(case) > 0,
        "F4": circular(case),
        "F5": complete and largest_gap(case) > 0.15,
        "F6": returned_count(case) >= 3,
        "F7": complete and cash_share(case) > 0.30,
        "F8": complete and big_customer(case),
        "F9": abs(sheet_difference(case["documents"]["balance_sheet"]["2025-26"])) > 1,
    }
    return [flag for flag, hit in checks.items() if hit]


def metrics(case):
    docs = case["documents"]
    app = docs["application"]
    bs = docs["balance_sheet"]["2025-26"]
    pl = docs["profit_and_loss"]["2025-26"]
    current_assets = sum(
        bs[k] for k in ("inventory", "receivables", "cash", "other_current_assets")
    )
    current_liabilities = sum(
        bs[k]
        for k in (
            "short_term_bank_borrowings",
            "trade_payables",
            "other_current_liabilities",
            "current_portion_long_term_debt",
        )
    )
    tnw = bs["capital"] + bs["reserves"] - bs["intangible_assets"] - bs["related_party_loans"]
    tol = current_liabilities + bs["long_term_borrowings"]
    values = {
        "years_in_business": app["years_in_business"],
        "current_ratio": current_assets / current_liabilities,
        "tol_to_tnw": tol / tnw if tnw > 0 else float("inf"),
        "interest_coverage": (
            (pl["profit_before_tax"] + pl["interest"]) / pl["interest"]
            if pl["interest"]
            else float("inf")
        ),
    }
    if len(docs["bank_statement"]) == 12:
        values.update(
            returned_payments=returned_count(case),
            largest_sales_gap=largest_gap(case),
            cash_deposit_share=cash_share(case),
            undisclosed_loans=undisclosed_loans(case),
        )
    return values


def meets(value, condition):
    limit = float(condition["value"])
    return {">=": value >= limit, "<=": value <= limit, "<": value < limit, ">": value > limit}[
        condition["op"]
    ]


def outcome(value, rule):
    if meets(value, rule["pass"]):
        return "PASS"
    if rule["outside"] and meets(value, rule["outside"]):
        return "OUTSIDE_POLICY"
    return "REFER"


@pytest.fixture(params=sorted(CASES))
def case(request):
    return CASES[request.param]


def test_planted_flags_and_no_others(case):
    assert found_flags(case) == case["expected"]["flags"]


def test_rule_outcomes(case):
    values = metrics(case)
    got = {
        r["id"]: outcome(values[r["metric"]], r) if r["metric"] in values else None for r in RULES
    }
    assert got == case["expected"]["rules"]


def test_result_follows_rules_and_flags(case):
    expected = case["expected"]
    flags, outcomes = expected["flags"], expected["rules"].values()
    breach = (
        "OUTSIDE_POLICY"
        if "OUTSIDE_POLICY" in outcomes
        else ("REFER" if flags or "REFER" in outcomes else "WITHIN_POLICY")
    )
    unverified = {"F1", "F2", "F9"} & set(flags)
    assert expected["result"] == ("INSUFFICIENT_INFORMATION" if unverified else breach)
    if expected["result_if_confirmed"]:
        assert expected["result_if_confirmed"] == breach


def test_documents_are_consistent(case):
    docs = case["documents"]
    flags = case["expected"]["flags"]
    assert bad_rows(case) == (1 if "F1" in flags else 0)
    assert all(r["balance"] >= 0 for r in rows_of(case))
    for year, pl in docs["profit_and_loss"].items():
        assert pl["profit_before_tax"] == (
            pl["revenue"]
            + pl["other_income"]
            - pl["cost_of_goods_sold"]
            - pl["expenses"]
            - pl["interest"]
            - pl["depreciation"]
        )
        sheet = docs["balance_sheet"][year]
        planted = "F9" in flags and year == "2025-26"
        assert (sheet_difference(sheet) != 0) == planted
    if case["expected"]["adjusted_credits"] is not None:
        assert adjusted(case) == case["expected"]["adjusted_credits"]
    declared = sum(loan["outstanding"] for loan in docs["loan_list"])
    sheet = docs["balance_sheet"]["2025-26"]
    assert declared <= (sheet["long_term_borrowings"] + sheet["current_portion_long_term_debt"])


def test_set_covers_every_flag_and_result():
    flags = {f for c in CASES.values() for f in c["expected"]["flags"]}
    assert flags == {f"F{i}" for i in range(1, 10)}
    assert {c["expected"]["result"] for c in CASES.values()} == {
        "WITHIN_POLICY",
        "REFER",
        "OUTSIDE_POLICY",
        "INSUFFICIENT_INFORMATION",
    }


def test_same_seed_gives_same_case():
    assert [build(s) for s in SCENARIOS] == [CASES[s["case_id"]] for s in SCENARIOS]
