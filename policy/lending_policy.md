# Lending policy (invented for a demo)

Working capital loans to small trading businesses run by one owner. The system never
approves or rejects a loan. A loan officer decides.

## P1 Years in business
The business needs a trading history long enough to judge.
- Pass: at least 3 years
- Refer: at least 2 years and under 3 years
- Outside policy: under 2 years

## P2 Current ratio
Current assets divided by current liabilities shows whether short-term dues can be met.
- Pass: at least 1.25
- Refer: at least 1.00 and under 1.25
- Outside policy: under 1.00

## P3 Outside liabilities to tangible net worth
This shows how much the business relies on money that is not the owner's.
- Pass: at most 3.0
- Refer: above 3.0 and at most 4.5
- Outside policy: above 4.5
- Also outside policy: tangible net worth is zero or negative

## P4 Interest coverage
Profit before tax and interest, divided by interest, shows whether interest is affordable.
- Pass: at least 2.0
- Refer: at least 1.25 and under 2.0
- Outside policy: under 1.25
- Also pass: there is no interest cost

## P5 Returned payments
Returned payments in the statement year, counted once each.
- Pass: at most 2
- Refer: above 2 and at most 6
- Outside policy: above 6

## P6 Sales gaps
The larger of the bank gap and the GST gap, ignoring direction. A gap is not proof of fraud.
- Pass: at most 15%
- Refer: above 15% and at most 35%
- Outside policy: above 35%

## P7 Cash deposits
Cash deposits as a share of adjusted credits.
- Pass: at most 30%
- Refer: above 30%
- Outside policy: never

## P8 Declared loans
Every loan seen in the bank account must be in the list of existing loans. A debit series
that the officer dismisses as not a loan is not counted.
- Pass: at most 0
- Refer: above 0
- Outside policy: never

## P9 Amount requested
The largest working capital loan covered by this policy.
- Pass: at most ₹5 crore
- Refer: never
- Outside policy: above ₹5 crore

## G1 Order of results
When several results apply, the first of these wins: error, insufficient information,
outside policy, refer, within policy.

## G2 Ratios that cannot be computed
A rule whose ratio cannot be computed gives refer, except where the rule says otherwise.

## G3 Red flags
An open red flag means at least refer. A dismissed flag stays visible. Dismissing a flag
does not change a policy rule, except as stated under declared loans.

## G4 Loan amount
The eligible amount is the total working capital limit, including any existing bank limit.
It is not an additional loan.
