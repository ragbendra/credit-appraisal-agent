# SME Credit Appraisal Agent

A small business asks for a working capital loan. A loan officer uploads its documents. The
system reads them, checks that the numbers agree, calculates ratios, raises warning signs,
tests the file against a lending policy and writes a draft credit memo. The officer decides.

**The system never approves or rejects a loan.**

The lending policy is invented and all data is synthetic.

## Results

Not measured yet with a real model. The tests in this repository use a fake model, so they show
that the code works and say nothing about how accurate the reading is.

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

## How a case works

1. The officer uploads PDFs: application, 12 monthly bank statements, P&L and balance sheet for
   two years, GST sales summary and loan list.
2. The model reads the values. Code checks them: balances, totals and months.
3. A value that fails a check goes to the officer, who confirms or corrects it beside the page
   it came from.
4. Code calculates the ratios, the red flags F1 to F9 and the policy rules P1 to P8.
5. The result is one of `ERROR`, `INSUFFICIENT_INFORMATION`, `OUTSIDE_POLICY`, `REFER` or
   `WITHIN_POLICY`. If more than one applies, the first in this list wins.
6. A memo is drafted. Its numbers link to their sources. The officer records a decision.

The model reads and sorts. It does not calculate, and it cannot change or decide anything.

## Parts

| Folder | Contents |
|---|---|
| `backend/app` | API (FastAPI), worker (LangGraph), checks, ratios, flags, memo, MCP server |
| `frontend` | Web app (Next.js) |
| `policy` | Lending policy, rules file and field list |
| `eval` | Case generator and measuring code |

PostgreSQL with `pgvector` holds the data.

## Run it

You need Docker and a free-tier Gemini API key.

```
copy .env.example .env
```

(`cp` on macOS or Linux.) In `.env`, set `GEMINI_API_KEY`, `LLM_MODEL`, `EMBEDDING_MODEL` and a
database password. Then:

```
docker compose up --build
```

Open http://localhost:3000. The API is on http://localhost:8000.

There is no sign-in. The ports are open to your own computer only. Do not put it on a network
as it is.

## Set up for tests and measuring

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

### Make sample documents

This writes the PDFs of the 10 building cases to `eval/out/pdfs`, to upload in the web app:

```
python -c "from pathlib import Path; from eval.generator.pdfs import render; from eval.generator.scenarios import BUILDING_CASES; from eval.generator.truth import build; [render(build(s), Path('eval/out/pdfs')/s['case_id']) for s in BUILDING_CASES]"
```

## Measure it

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

The 30 final cases are in `eval/generator/final_cases.py`. Run them only after the product is
frozen: no more changes to prompts, rules or code because of what a run shows.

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

The demo is read-only. It serves saved cases, so visitors use no model quota.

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

- Synthetic data, English text PDFs, one business type, an invented policy and two bank
  layouts.
- No expert review and no real users.
- It cannot spot accounts that were not submitted, cash sales, or a forged document whose
  numbers add up.
- It is not a real credit decision system.
- The loan is meant to be up to ₹5 crore, but a larger request is not stopped.
- If a bank month is missing, the rules that need a full year (P5 to P8) are not assessed.
- A bounced cheque is not counted as money going round in a circle (F4).
