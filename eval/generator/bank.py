"""Make one year of bank transactions that agree with a scenario's figures."""

from datetime import date, timedelta

MONTHS = [(2025, m) for m in range(4, 13)] + [(2026, m) for m in range(1, 4)]
RESERVE = 600_000  # money above this goes to suppliers

CUSTOMERS = [
    "SHARMA STORES",
    "MODERN MART",
    "LAXMI SUPPLIERS",
    "CITY BAZAAR",
    "ANAND RETAIL",
    "NEW INDIA STORES",
    "KRISHNA AGENCY",
    "ROYAL TRADERS",
    "SAI ENTERPRISES",
    "METRO CORNER",
]
BIG_CUSTOMER = "SUNRISE RETAIL CHAIN"
SUPPLIERS = ["HINDUSTAN SUPPLY CO", "BHARAT WHOLESALE", "OM MANUFACTURERS"]
CIRCULAR_PARTY = "MEHTA ENTERPRISES"


def split(total, weights):
    """Split a whole amount by weight. The parts add up to the total exactly."""
    parts = [int(total * w / sum(weights)) for w in weights]
    parts[-1] += total - sum(parts)
    return parts


def month_weights(scenario, rng):
    weights = [rng.uniform(0.92, 1.08) for _ in MONTHS]
    if scenario["festival_spike"]:
        for i, (_, month) in enumerate(MONTHS):
            if month in (10, 11):
                weights[i] *= 1.7
    return weights


def row(day, narration, party, category, debit=0, credit=0):
    return {
        "date": day,
        "narration": narration,
        "party": party,
        "category": category,
        "debit": debit,
        "credit": credit,
    }


def planned_rows(scenario, adjusted_credits, rng):
    """Everything except supplier payments."""
    rows = []
    cash_total = round(adjusted_credits * scenario["cash_share"])
    big_total = round(adjusted_credits * scenario["big_customer_share"])
    others_total = adjusted_credits - cash_total - big_total - scenario["circular_amount"]
    weights = month_weights(scenario, rng)
    monthly = zip(
        MONTHS, split(cash_total, weights), split(big_total, weights), split(others_total, weights)
    )

    for (year, month), cash, big, others in monthly:

        def day(number):
            return date(year, month, number)

        for amount in split(cash, [rng.uniform(0.8, 1.2) for _ in range(3)]):
            rows.append(
                row(
                    day(rng.randint(2, 27)),
                    "CASH DEPOSIT SELF",
                    "SELF",
                    "cash_deposit",
                    credit=amount,
                )
            )
        if big:
            rows.append(
                row(
                    day(rng.randint(8, 20)),
                    f"RTGS CR {BIG_CUSTOMER}",
                    BIG_CUSTOMER,
                    "customer_receipt",
                    credit=big,
                )
            )
        parties = rng.sample(CUSTOMERS, len(CUSTOMERS))
        amounts = split(others, [rng.uniform(0.6, 1.4) for _ in parties])
        for party, amount in zip(parties, amounts):
            mode = rng.choice(["UPI CR", "NEFT CR", "IMPS CR"])
            rows.append(
                row(
                    day(rng.randint(1, 27)),
                    f"{mode} {party}",
                    party,
                    "customer_receipt",
                    credit=amount,
                )
            )
        if scenario["monthly_rent"]:
            rows.append(
                row(
                    day(3),
                    "NEFT DR S K PROPERTIES SHOP RENT",
                    "S K PROPERTIES",
                    "other",
                    debit=scenario["monthly_rent"],
                )
            )
        for loan in (scenario["declared_loan"], scenario["hidden_loan"]):
            if loan:
                rows.append(
                    row(day(5), f"NACH DR {loan[0]}", loan[0], "loan_repayment", debit=loan[1])
                )

    for i in range(scenario["own_transfers"]):
        year, month = MONTHS[i * 3 % 12]
        rows.append(
            row(
                date(year, month, 12),
                "IMPS CR OWN ACCOUNT TRANSFER",
                "SELF",
                "own_transfer",
                credit=150_000,
            )
        )

    # A deposited cheque that bounces: money in, then the same money out.
    for i in range(scenario["returned_payments"]):
        year, month = MONTHS[1 + i * 2]
        amount = 40_000 + i * 7_000
        party = CUSTOMERS[i]
        rows.append(
            row(date(year, month, 10), f"CHQ DEP {party}", party, "customer_receipt", credit=amount)
        )
        rows.append(
            row(
                date(year, month, 12),
                f"CHQ RETURN {party} INSUFFICIENT FUNDS",
                party,
                "returned_payment",
                debit=amount,
            )
        )

    if scenario["circular_amount"]:
        amount = scenario["circular_amount"]
        rows.append(
            row(
                date(2025, 8, 18),
                f"RTGS DR {CIRCULAR_PARTY}",
                CIRCULAR_PARTY,
                "other",
                debit=amount,
            )
        )
        rows.append(
            row(
                date(2025, 8, 20),
                f"RTGS CR {CIRCULAR_PARTY}",
                CIRCULAR_PARTY,
                "other",
                credit=amount,
            )
        )
    return rows


def with_balances(rows, rng):
    """Order the rows, add supplier payments and compute running balances."""
    balance = RESERVE
    result = []

    def post(item):
        nonlocal balance
        balance += item["credit"] - item["debit"]
        result.append({**item, "balance": balance})

    # Debits first within a day, so a circular payment is never funded by its return.
    for item in sorted(rows, key=lambda r: (r["date"], -r["debit"])):
        post(item)
        if item["credit"] and balance - RESERVE > 250_000:
            supplier = rng.choice(SUPPLIERS)
            post(
                row(
                    item["date"] + timedelta(days=0),
                    f"RTGS DR {supplier}",
                    supplier,
                    "supplier_payment",
                    debit=balance - RESERVE,
                )
            )
    return RESERVE, result


def statements(opening, rows):
    """Group rows into monthly statements."""
    months = []
    balance = opening
    for year, month in MONTHS:
        own = [r for r in rows if (r["date"].year, r["date"].month) == (year, month)]
        closing = own[-1]["balance"] if own else balance
        months.append(
            {
                "month": f"{year}-{month:02d}",
                "opening": balance,
                "closing": closing,
                "rows": [{**r, "date": r["date"].isoformat()} for r in own],
            }
        )
        balance = closing
    return months
