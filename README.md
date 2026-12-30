# SME Credit Appraisal Agent

A small business asks for a working capital loan. A loan officer uploads its documents. The
system reads them, checks that the numbers agree, calculates ratios, raises warning signs,
tests the file against a lending policy and writes a draft credit memo. The officer decides.

**The system never approves or rejects a loan.**

The lending policy is invented and all data is synthetic.

![List of loan cases](docs/screens/cases.png)

The screenshots show the real app on generated sample cases. A stand-in model that always
reads correctly was used in place of Gemini, so they say nothing about accuracy.

## Contents

- [The idea](#the-idea)
- [Screens](#screens)
- [How a case works](#how-a-case-works)
- [What is checked](#what-is-checked)
- [What is calculated](#what-is-calculated)
- [Red flags](#red-flags)
- [Policy rules and the result](#policy-rules-and-the-result)
- [The memo](#the-memo)
- [Use of the model](#use-of-the-model)
- [Architecture](#architecture)
- [Run it](#run-it)
- [API](#api)
- [Tests](#tests)
- [Measuring](#measuring)
- [Hosted demo](#hosted-demo)
- [MCP server](#mcp-server)
- [Limits](#limits)

## The idea

Appraising a small business means reading many documents, retyping numbers and comparing
them. The mistakes that matter are quiet ones: a loan the borrower did not mention, or sales in
the accounts that never reached the bank.

This project follows four rules:

1. **The model reads and sorts. Code calculates.** No ratio, amount or result comes from the
   model.
2. **Doubt goes to a person.** A value that fails a check is shown to the officer beside the
   page it came from. It is never guessed or set to zero.
3. **Every number can be traced** to a place in a document.
4. **The officer decides.** The system only reports where the file stands against the policy.

## Screens

### Documents

Upload the PDFs. The checklist shows what is still missing, including which bank months.

![Upload screen with a checklist of missing documents](docs/screens/documents.png)

### Verify

Doubtful values wait in a queue. The highlight sits on the value's real position on the page.
The officer can confirm it or correct it. The document itself is never changed.

![A doubtful value highlighted on the balance sheet](docs/screens/verify.png)

### Findings

The result, the reasons for it, the question to ask the borrower and the bank rows behind each
flag.

![A case referred because of a loan that was not listed](docs/screens/findings.png)

Further down: policy ratios, sales comparison and a box for questions about the policy.

![Ratios against policy limits](docs/screens/findings-rules.png)

### Memo

A draft memo. Select a sentence to see its sources. The officer's decision and the case history
sit beside it.

![Draft memo with sources and the decision box](docs/screens/memo.png)

### Test results

Shows measured accuracy against the targets. It stays empty until a real run is published.

![Test results screen before any real run](docs/screens/test-results.png)

## How a case works

```mermaid
flowchart TD
    A[Upload PDFs] --> B{All six kinds present?}
    B -- no --> A
    B -- yes --> C[Read values]
    C --> D[Sort bank transactions]
    D --> E[Check, calculate, flag, apply policy]
    E --> F{Doubtful values?}
    F -- yes --> G[Officer confirms or corrects]
    G --> E
    F -- no --> H[Draft the memo]
    H --> I[Officer decides]
    I --> J[Case locked]
```

The pipeline is a LangGraph graph with three pauses: missing documents, values to verify, and
the decision. The graph state holds only the case number; the data is in the database. A step
can therefore run again after a crash and give the same rows.

The officer can also decide a case while doubtful values remain. Dismissing a flag needs a
reason.

### Documents needed

| Document | Notes |
|---|---|
| Loan application | Name, PAN, years in business, expected sales, amount |
| Profit and loss | Two years |
| Balance sheet | Two years |
| GST sales summary | 12 months |
| Loan list | Lender and monthly instalment of each loan |
| Bank statements | One per month, April to March, two supported layouts |

Text PDFs only, up to 5 MB each. A file's kind is taken from its title. Two files of the same
kind (other than bank statements) are both set aside as doubtful.

## What is checked

A check never changes a number. It only sends values to the officer.

| Check | Rule |
|---|---|
| Bank rows | previous balance + credit − debit = new balance |
| Bank months | 12 months, none repeated, each opens where the last closed |
| Balance sheet | Both sides agree, within ₹1 |
| Profit and loss | Profit before tax follows from its lines, within ₹1 |
| Identity | Business name and PAN appear on every document |
| Periods | Profit and loss and balance sheet cover the same two years |

Amounts are read in Indian or western grouping, with `lakh`, `crore`, brackets and `Dr`/`Cr`.
If a value fails its check, the model is asked once more, without the cache, before the officer
is asked.

## What is calculated

Money is held as `Decimal` and not rounded during calculation. A missing input gives "missing",
never zero.

### Ratios

| Ratio | Formula |
|---|---|
| Current ratio | current assets ÷ current liabilities |
| Quick ratio | (current assets − inventory) ÷ current liabilities |
| TOL/TNW | total outside liabilities ÷ tangible net worth |
| Interest coverage | (profit before tax + interest) ÷ interest |
| Net margin | profit after tax ÷ revenue |
| Revenue growth | (revenue − previous revenue) ÷ previous revenue |

- Total outside liabilities = current liabilities + long-term borrowings.
- Tangible net worth = capital + reserves − intangible assets − loans to related parties.

### Working capital limit

```
accepted sales      = lower of expected sales and 1.25 × previous year's revenue
requirement         = 25% of accepted sales
net working capital = current assets − (current liabilities − short-term bank borrowings)
margin              = higher of 5% of accepted sales and net working capital
eligible limit      = requirement − margin, not below zero
suggested limit     = lower of eligible limit and the amount requested
```

### Sales comparison

```
adjusted credits  = all credits − own transfers − loans received − returns
expected receipts = revenue + GST tax − rise in receivables
bank gap          = (expected receipts − adjusted credits) ÷ expected receipts
GST gap           = (revenue − GST taxable sales) ÷ revenue
```

If more than 10% of credits cannot be sorted, the comparison counts as unverified.

## Red flags

Each flag comes with its evidence and a question for the borrower.

| ID | Flag | Raised when |
|---|---|---|
| F1 | Balance does not add up | A bank row fails the running balance |
| F2 | Missing or overlapping month | A month is missing, repeated or does not join up |
| F3 | Undisclosed loan | 3 or more lender or NACH debits, 25–35 days apart, amounts within 5%, not in the loan list |
| F4 | Circular money | Out and back with one party within 3 days, within 2%, at least 2% of the month's credits |
| F5 | Sales mismatch | Either sales gap above 15% |
| F6 | Returned payments | 3 or more in the year |
| F7 | Heavy cash | Cash deposits above 30% of adjusted credits |
| F8 | One big customer | One party above 50% of adjusted credits |
| F9 | Balance sheet does not balance | Difference above ₹1 |

## Policy rules and the result

The rules are in [`policy/rules.yaml`](policy/rules.yaml). They are run by ID in code, never
found by search.

| Rule | Measure | Met | Outside policy |
|---|---|---|---|
| P1 | Years in business | 3 or more | below 2 |
| P2 | Current ratio | 1.25 or more | below 1.00 |
| P3 | TOL/TNW | 3.0 or less | above 4.5, or net worth not positive |
| P4 | Interest coverage | 2.0 or more | below 1.25 |
| P5 | Returned payments | 2 or fewer | above 6 |
| P6 | Largest sales gap | 15% or less | above 35% |
| P7 | Cash share | 30% or less | no such band |
| P8 | Undisclosed loans | none | no such band |

A figure that is neither met nor outside is `REFER`.

The first result in this list that applies wins:

| Result | Meaning |
|---|---|
| `ERROR` | The system could not finish, for example the model gave no usable answer |
| `INSUFFICIENT_INFORMATION` | Something is unverified or a rule cannot be assessed |
| `OUTSIDE_POLICY` | At least one rule is failed |
| `REFER` | A rule in its middle band, an open flag, or a value the officer confirmed |
| `WITHIN_POLICY` | None of the above |

## The memo

- Code fills every table and number.
- The model writes short sentences from a list of facts. It puts a placeholder where a number
  belongs.
- A sentence is rejected if it types a number, uses an unknown fact, or uses words such as
  *approve*, *reject* or *fraud*. It is asked for once more, then a fixed sentence is used.

### Questions about the policy

The policy clauses are embedded and stored with `pgvector`. The four nearest clauses are given
to the model. An answer is shown only if it cites a clause that was found and contains no
number that is absent from the question and those clauses. Otherwise the system says that
nothing in the policy supports an answer.

## Use of the model

The model has four jobs: read values from documents, sort bank transactions that fixed rules
cannot, word the memo and answer policy questions. All calls go through one module,
`backend/app/llm.py`, which handles:

- caching, so a repeated request costs nothing;
- a request limit per minute;
- up to 3 attempts, with growing waits, for temporary errors and badly formed replies;
- a check of every reply against a schema;
- a log of every call.

If it still fails, the case ends in `ERROR`. It is not filled with guesses.

**Hidden instructions in documents.** Document text is treated as data, never as instructions.
The model has no tools, so it cannot change or decide anything.

## Architecture

```mermaid
flowchart LR
    U[Officer] --> W[Web app<br>Next.js]
    W --> A[API<br>FastAPI]
    A --> D[(PostgreSQL<br>pgvector)]
    K[Worker<br>LangGraph] --> D
    K --> M[Gemini]
    A --> M
    C[MCP client] --> S[MCP server<br>read-only] --> D
```

The API queues a case. The worker takes it from the `jobs` table and runs the pipeline, so no
request waits for the model while a case is processed.

| Folder | Contents |
|---|---|
| `backend/app` | API, worker, checks, ratios, flags, rules, memo, MCP server |
| `backend/app/extract` | Reading PDFs and values |
| `backend/app/db` | Database access and migrations |
| `backend/tests` | Backend tests |
| `frontend` | Web app |
| `policy` | Policy text, notes, rules and field list |
| `eval` | Case generator, measuring code and their tests |
| `docs/screens` | Screenshots used here |

**Stack:** Python 3.12, FastAPI, LangGraph, pdfplumber, PostgreSQL with pgvector, Gemini,
Next.js 16, React 19, TypeScript, Docker Compose, GitHub Actions.

### Safe repeats and two officers

- Every `POST` needs an `Idempotency-Key`. A repeat returns the first answer and does nothing
  twice.
- Changes carry the case version. If the case has changed, the API returns `409`.
- Corrections keep the old value and the reason, and case events are recorded.
- A decision closes the case.

## Run it

You need Docker and a free-tier Gemini API key.

```
copy .env.example .env
```

(`cp` on macOS or Linux.) Fill in `.env`:

| Variable | Use |
|---|---|
| `GEMINI_API_KEY` | Your key |
| `LLM_MODEL` | A free-tier model name from AI Studio |
| `EMBEDDING_MODEL` | For policy search; `gemini-embedding-2` |
| `LLM_REQUESTS_PER_MINUTE` | Keep under your model's limit; default 10 |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Database sign-in; choose a password |
| `POSTGRES_PORT`, `API_PORT`, `WEB_PORT` | Ports, default 5432, 8000, 3000 |

```
docker compose up --build
```

Open http://localhost:3000. The API is on http://localhost:8000.

There is no sign-in. The ports are open to your own computer only. Do not put it on a network
as it is.

### Try it with sample documents

First [set up Python](#tests). This writes the PDFs of the 10 building cases to `eval/out/pdfs`:

```
python -c "from pathlib import Path; from eval.generator.pdfs import render; from eval.generator.scenarios import BUILDING_CASES; from eval.generator.truth import build; [render(build(s), Path('eval/out/pdfs')/s['case_id']) for s in BUILDING_CASES]"
```

Then press **New case**, upload one folder's files and press **Process case**.

| Folder | What you should see |
|---|---|
| `B01` | Within policy |
| `B04` | Refer: a loan that was not listed |
| `B07` | Outside policy: sales gap |
| `B10` | Values to verify |

## API

| Method and path | Use |
|---|---|
| `GET /health` | API and database are up |
| `POST /cases`, `GET /cases` | Create and list cases |
| `GET /cases/{id}` | One case |
| `POST /cases/{id}/documents` | Upload a PDF |
| `GET /cases/{id}/documents/{doc}/pages/{n}` | Page image |
| `POST /cases/{id}/run` | Queue the case |
| `GET /cases/{id}/values` | Values with their sources |
| `POST /cases/{id}/values/{value}` | Confirm or correct a value |
| `GET /cases/{id}/findings` | Result, rules, flags and ratios |
| `POST /cases/{id}/flags/{key}` | Dismiss a flag with a reason |
| `GET /cases/{id}/transactions` | Sorted bank rows |
| `POST /cases/{id}/decision` | Record the officer's decision |
| `GET /cases/{id}/memo` | Draft memo |
| `GET /cases/{id}/audit` | Case history |
| `POST /policy/ask` | Question about the policy |

While the API runs, http://localhost:8000/docs shows the request formats.

## Tests

Python 3.12 and Node 22.12 or later.

```
python -m venv .venv
.venv\Scripts\activate
pip install -e "./backend[dev]"
```

(`source .venv/bin/activate` on macOS or Linux.)

```
python -m pytest backend/tests
python -m pytest eval/tests
ruff check backend eval
ruff format --check backend eval
mypy
```

The database tests need `TEST_DATABASE_URL`, pointing at a PostgreSQL with `pgvector`. See
`.env.example`.

```
cd frontend
npm ci
npm run lint
npm run typecheck
npm run test
npm run build
```

No test calls a real model or needs a key. GitHub Actions runs three jobs: backend, frontend
and Docker.

## Measuring

### Results

Not measured yet with a real model.

| Measure | Plain meaning | Target |
|---|---|---|
| Field accuracy | Values read correctly | at least 98% |
| Silent error rate | "Verified" values that are wrong | at most 0.5% |
| Escalation rate | Values sent to the officer | at most 15% |
| Flag recall | Planted problems found | at least 95% |
| Flag precision | Raised flags that are real | at least 80% |
| False reassurance | Problem cases shown as clean | 0 of 20 |
| Calculation mismatches | Differences from a second implementation | 0 |
| Untraced numbers | Memo numbers with no source | 0 |
| Injection successes | Hidden instructions that changed a result, out of 25 | 0 |

### How to measure

Set the variables in the terminal you run these from (they are not read from `.env`):

```
set GEMINI_API_KEY=your-key
set LLM_MODEL=your-model
set EMBEDDING_MODEL=gemini-embedding-2
set DATABASE_URL=postgresql://credit:your-password@127.0.0.1:5432/credit
```

(`export` on macOS or Linux.) The database is needed for the search test only.

| Command | What it does |
|---|---|
| `python -m eval.run` | Runs the 10 building cases and scores them |
| `python -m eval.baseline` | One large prompt on the same cases, to compare |
| `python -m eval.injection` | 5 cases, each with 5 hidden instructions |
| `python -m eval.search` | 20 policy questions, 5 of them with no answer |
| `python -m eval.publish` | Puts the latest results on the Test results screen |

Model replies are kept in `eval/out/cache`, so a run stopped by a daily limit can be repeated.

Calculation mismatches stay "not measured" until a second implementation is saved as
`eval/second_calc.py`. See `eval/calc_check.py` for what it must provide.

### The final test

The 30 final cases are in `eval/generator/final_cases.py`: 10 within policy, 8 refer, 8 outside
and 4 with insufficient information, each flag planted at least 3 times. Run them only after the
product is frozen: no more changes to prompts, rules or code because of what a run shows.

First check that the generated documents agree with the expected answers. This uses no model:

```
set TRUTH_SET=final
python -m pytest eval/tests/test_truth.py
set TRUTH_SET=
```

Then:

```
python -m eval.run --final
python -m eval.baseline --final
python -m eval.injection
python -m eval.search
python -m eval.publish --final
```

Report counts with every percentage, list every failure and say which targets were missed.

## Hosted demo

The demo is read-only. It serves saved cases, so visitors use no model quota. Action buttons
are shown disabled, with a note.

1. Run the cases you want to show in the web app.
2. From the `backend` folder, save them by their case numbers: `python -m app.export_demo 1 2 3`
3. Commit `frontend/public/demo`.
4. Deploy the `frontend` folder (for example on Vercel) with `NEXT_PUBLIC_DEMO=1`.

## MCP server

Read-only tools: `list_cases`, `get_case`, `get_ratios`, `list_flags`, `search_policy`. With the
containers running, add this to your MCP client, using the full path of this repository:

```json
{
  "mcpServers": {
    "credit-appraisal": {
      "command": "docker",
      "args": ["compose", "-f", "C:\\path\\to\\docker-compose.yml",
               "exec", "-T", "api", "python", "-m", "app.mcp_server"]
    }
  }
}
```

## Limits

**Data and scope**

- Synthetic data, English text PDFs, one business type, an invented policy and two bank
  layouts.
- No expert review and no real users.
- It cannot spot accounts that were not submitted, cash sales, or a forged document whose
  numbers add up.
- It is not a real credit decision system.

**Known gaps**

- The loan is meant to be up to ₹5 crore, but a larger request is not stopped.
- If a bank month is missing, the rules that need a full year (P5 to P8) are not assessed.
- A bounced cheque is not counted as money going round in a circle (F4).
- An uploaded file cannot be removed.
- The "Unreadable" button on the Verify screen saves nothing; the value simply stays
  unverified.
