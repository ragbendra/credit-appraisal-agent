from decimal import Decimal

import pytest

from app.money import parse_amount


@pytest.mark.parametrize(
    "text, expected",
    [
        ("1,00,000", "100000"),
        ("100,000", "100000"),
        ("12,34,56,789.50", "123456789.50"),
        ("Rs. 40 lakh", "4000000"),
        ("₹4.2 crore", "42000000"),
        ("(8,00,000)", "-800000"),
        ("-500", "-500"),
        ("6,00,000.00 Cr", "600000"),
        ("42,500.00 Dr", "-42500"),
        ("0.00", "0"),
    ],
)
def test_reads_printed_amounts(text, expected):
    assert parse_amount(text) == Decimal(expected)


@pytest.mark.parametrize(
    "text",
    [
        None,
        "",
        "-",
        "NIL",
        "42,5OO.00",
        "1,2,3",
        "12 34",
        "5 Cr",
        "Rs. 5 lakh Cr",
        "(500) Dr",
        "1.2.3",
    ],
)
def test_doubtful_text_is_missing_not_zero(text):
    assert parse_amount(text) is None
