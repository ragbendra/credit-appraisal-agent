"""Every flag has a case that triggers it and a look-alike that must not."""

from datetime import date, timedelta
from decimal import Decimal

import pytest
from fake_model import fake_gateway

from app import flags
from app.checks import Check
from app.extract.values import CONFIRMED, ESCALATED, Value
from app.reading import Reading
from app.result import assess, decide
from app.transactions import Transaction, bank_summary, sort_transactions

D = Decimal
START = date(2025, 4, 5)


def row(n, narration, debit=0, credit=0, day=START, category="other"):
    return Transaction(f"t{n}", day, narration, D(debit), D(credit), category)


def monthly(narration, amounts, gap=30):
    return [
        row(i, narration, debit=a, day=START + timedelta(days=gap * i))
        for i, a in enumerate(amounts)
    ]


@pytest.mark.parametrize(
    "rows, loans, count",
    [
        (monthly("NACH DR KINARA CAPITAL", [100, 100, 104]), [], 1),
        (monthly("NACH DR KINARA CAPITAL", [100, 100]), [], 0),  # only twice
        (monthly("NACH DR KINARA CAPITAL", [100, 100, 106]), [], 0),  # amounts differ
        (monthly("NACH DR KINARA CAPITAL", [100, 100, 100], gap=14), [], 0),
        (monthly("NEFT DR S K PROPERTIES RENT", [100, 100, 100]), [], 0),  # no lender words
        (
            monthly("NACH DR BAJAJ FINANCE LTD", [100, 100, 100]),
            [{"lender": "Bajaj Finance Limited", "monthly_emi": D(102)}],
            0,
        ),  # listed
        (
            monthly("NACH DR BAJAJ FINANCE LTD", [100, 100, 100]),
            [{"lender": "BAJAJ FINANCE LTD", "monthly_emi": D(200)}],
            1,
        ),  # other EMI
    ],
)
def test_f3_undisclosed_loan(rows, loans, count):
    assert len(flags.undisclosed_loans(rows, loans)) == count


def pair(back_amount=100, days=2, party="MEHTA", other_credits=900):
    return [
        row(0, "RTGS DR MEHTA", debit=100),
        row(1, f"RTGS CR {party}", credit=back_amount, day=START + timedelta(days=days)),
        row(2, "UPI CR SOMEONE", credit=other_credits),
    ]


@pytest.mark.parametrize(
    "rows, found",
    [
        (pair(), True),
        (pair(back_amount=103), False),
        (pair(days=4), False),
        (pair(party="SHARMA"), False),
        (pair(other_credits=100_000), False),  # too small a share of the month
    ],
)
def test_f4_circular_money(rows, found):
    assert bool(flags.circular_money(rows)) is found


def test_f4_ignores_a_bounced_cheque():
    rows = [
        row(0, "CHQ DEP SHARMA", credit=100, category="customer_receipt"),
        row(1, "CHQ RETURN SHARMA INSUFFICIENT FUNDS", debit=100, category="returned_payment"),
    ]
    rows.insert(0, row(9, "NEFT DR SHARMA", debit=100))
    assert not flags.circular_money(rows)


@pytest.mark.parametrize("big, found", [(501, True), (500, False)])
def test_f8_one_big_customer(big, found):
    rows = [row(0, "RTGS CR BIG", credit=big), row(1, "UPI CR SMALL", credit=1000 - big)]
    assert bool(flags.big_customer(rows, D(1000))) is found


def test_cash_deposits_are_never_a_customer():
    rows = [row(0, "CASH DEPOSIT SELF", credit=900, category="cash_deposit")]
    assert not flags.big_customer(rows, D(900))


def test_rules_sort_first_and_the_model_gets_only_the_rest():
    rows = [
        row(0, "CASH DEPOSIT SELF", credit=5),
        row(1, "IMPS CR OWN ACCOUNT", credit=5),
        row(2, "NACH DR X FINANCE", debit=5),
        row(3, "CHQ RETURN X", debit=5),
        row(4, "UPI CR SHOP", credit=5),
        row(5, "UPI CR SHOP", credit=7),
        row(6, "UPI CR ODD", credit=5),
    ]
    gateway = fake_gateway(
        lambda content: {
            "items": [
                {"id": 0, "category": "customer_receipt"},
                {"id": 1, "category": "supplier_payment"},
            ]
        }
    )  # impossible for money in
    sort_transactions(rows, gateway)
    assert [t.category for t in rows] == [
        "cash_deposit",
        "own_transfer",
        "loan_repayment",
        "returned_payment",
        "customer_receipt",
        "customer_receipt",
        "unknown",
    ]
    assert gateway.provider.prompts == ["0 | in | UPI CR SHOP\n1 | in | UPI CR ODD"]


def test_a_bounce_is_taken_off_credits_once():
    rows = [
        row(0, "a", credit=100, category="returned_payment"),
        row(1, "b", debit=40, category="returned_payment"),
    ]
    assert bank_summary(rows)["returns"] == 140


@pytest.mark.parametrize(
    "rules, flagged, unverified, confirmed, result",
    [
        ({"P1": "OUTSIDE_POLICY"}, [], ["x"], [], "INSUFFICIENT_INFORMATION"),
        ({"P1": None}, [], [], [], "INSUFFICIENT_INFORMATION"),
        ({"P1": "OUTSIDE_POLICY", "P2": "REFER"}, ["F1"], [], [], "OUTSIDE_POLICY"),
        ({"P1": "PASS"}, ["F1"], [], [], "REFER"),
        ({"P1": "PASS"}, [], [], ["v"], "REFER"),
        ({"P1": "PASS"}, [], [], [], "WITHIN_POLICY"),
    ],
)
def test_order_of_results(rules, flagged, unverified, confirmed, result):
    assert decide(rules, flagged, unverified, confirmed) == result


@pytest.mark.parametrize("status, listed", [(ESCALATED, True), (CONFIRMED, False)])
def test_a_failed_check_stays_open_until_the_officer_confirms(status, listed):
    reading = Reading(
        values={"v": Value("v", D(1), status=status)},
        checks=[Check("bank_rows", False, "bad row", ["v"])],
    )
    assessment = assess(reading)
    assert ("check failed: bad row" in assessment.reasons) is listed
    assert assessment.result == "INSUFFICIENT_INFORMATION"


def test_an_empty_case_is_never_clean():
    assert assess(Reading()).result == "INSUFFICIENT_INFORMATION"
