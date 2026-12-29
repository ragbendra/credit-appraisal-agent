// Turns the API's findings into what each part of the Findings screen shows.
// Nothing here changes a result: the backend has already decided it.

import { dayMonth, fromPaise, monthName, paise, percent, rupees, times } from "./format";
import type { Findings, Flag, PolicyRule, Transaction } from "./types";

export type Tone = "pass" | "refer" | "outside" | "unknown" | "none";

/** One numbered reason beside the stamp. Only flags can be dismissed. */
export interface Reason {
  key: string;
  title: string;
  detail: string;
  rule?: string;
  question?: string;
  evidence: string[];
  flagKey?: string;
  dismissal: string | null;
}

export interface StatementRow {
  id: string;
  date: string;
  text: string;
  amount: string;
  /** Set on evidence rows. A boxed mark is one that needs an answer. */
  mark?: { text: string; boxed?: boolean };
}

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

/** The policy rule that says the same thing as a flag. */
const SAME_AS: Record<string, string> = { P5: "F6", P6: "F5", P7: "F7", P8: "F3" };

const CHECK_FLAGS: Record<string, string> = {
  bank_rows: "F1",
  bank_months: "F2",
  balance_sheet: "F9",
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** "bank_statement.2025-07.5.debit" as "bank statement 2025-07 row 6 debit". */
function label(key: string): string {
  const parts = key.split(".");
  if (parts[0] === "bank_statement" && parts.length === 4) {
    parts[2] = `row ${Number(parts[2]) + 1}`;
  }
  return parts.join(" ").replaceAll("_", " ");
}

function list(items: string[], most = 3): string {
  const rest = items.length - most;
  return `${items.slice(0, most).join(", ")}${rest > 0 ? ` and ${rest} more` : ""}`;
}

/** The statement rows behind a list of evidence keys. Other values have no row. */
function rowKeys(evidence: string[], known: Set<string>): string[] {
  const rows = evidence.map((key) => (known.has(key) ? key : key.split(".").slice(0, 3).join(".")));
  return [...new Set(rows.filter((key) => known.has(key)))];
}

const total = (rows: Transaction[], side: "debit" | "credit") =>
  fromPaise(rows.reduce((sum, row) => sum + paise(row[side]), 0n));

const share = (part: string, whole: string) => percent(String(Number(part) / Number(whole)));

function partyOf(flag: Flag): string {
  return flag.detail.split(":")[0];
}

function flagDetail(flag: Flag, data: Findings, rows: Transaction[]): string {
  const adjusted = data.bank?.adjusted_credits as string | undefined;
  const failed = (name: string) =>
    data.checks.filter((c) => !c.ok && c.id.split(":")[0] === name).map((c) => c.message);
  switch (flag.id) {
    case "F1":
      return `${plural(rows.length, "bank row")} did not add up.`;
    case "F2": {
      // "2025-09 is missing" reads better as "Sep 2025 is missing".
      const named = failed("bank_months")
        .join("; ")
        .replace(/(\d{4})-(\d{2})/g, (_, year, month) => `${monthName(Number(month))} ${year}`);
      return `${named}.`;
    }
    case "F3": {
      const amount = rows[0] ? rupees(rows[0].debit) : "—";
      return `${plural(rows.length, "debit")} of ${amount} to ${partyOf(flag)}, not in the loan list.`;
    }
    case "F4":
      return `${plural(rows.length, "bank row")} where money went out and came back.`;
    case "F5":
      return `Bank gap ${percent(data.sales?.bank_gap.value ?? null)}, GST gap ${percent(data.sales?.gst_gap.value ?? null)}.`;
    case "F6":
      return `${plural(rows.length, "returned payment")} in the year.`;
    case "F7":
      return `Cash deposits are ${percent(data.metrics.cash_deposit_share?.value ?? null)} of adjusted credits.`;
    case "F8": {
      const paid = total(rows, "credit");
      const part = adjusted ? ` (${share(paid, adjusted)} of adjusted credits)` : "";
      return `${partyOf(flag)} paid ${rupees(paid)}${part}.`;
    }
    default: {
      const years = data.checks
        .filter((c) => !c.ok && c.id.startsWith("balance_sheet:"))
        .map((c) => c.id.split(":")[1]);
      return `The two sides of the ${years.join(" and ")} balance sheet differ.`;
    }
  }
}

function observed(metric: string, data: Findings): string {
  const figure = data.metrics[metric];
  if (!figure || figure.value === null) {
    return !figure || figure.reason === "missing" ? "—" : (figure.reason ?? "—");
  }
  if (["current_ratio", "quick_ratio", "tol_to_tnw", "interest_coverage"].includes(metric)) {
    return times(figure.value);
  }
  if (
    ["net_margin", "revenue_growth", "largest_sales_gap", "cash_deposit_share"].includes(metric)
  ) {
    return percent(figure.value);
  }
  return metric === "years_in_business" ? `${figure.value} yrs` : figure.value;
}

function limit(rule: PolicyRule): string {
  const sign = { ">=": "≥", "<=": "≤", "<": "<", ">": ">" }[rule.pass.op];
  const value = rule.pass.value;
  if (rule.unit === "percent") return `${sign} ${Number(value) * 100}%`;
  if (rule.unit === "years") return `${sign} ${value} yrs`;
  const isRatio = ["current_ratio", "tol_to_tnw", "interest_coverage"].includes(rule.metric);
  return `${sign} ${isRatio ? times(value) : value}`;
}

const toneOf = (outcome: Findings["rules"][string]): Tone =>
  outcome === "PASS" ? "pass" : outcome === "REFER" ? "refer" : outcome ? "outside" : "unknown";

function otherReasons(data: Findings, open: Set<string>): Reason[] {
  const notes: Reason[] = [];
  const add = (key: string, title: string, detail: string) =>
    notes.push({ key, title, detail, evidence: [], dismissal: null });
  const after = (prefix: string) =>
    data.reasons.filter((r) => r.startsWith(prefix)).map((r) => r.slice(prefix.length));

  for (const name of after("missing document: ")) {
    add(
      `document:${name}`,
      "Missing document",
      `${name.replaceAll("_", " ")} has not been uploaded.`,
    );
  }
  const unverified = after("not verified: ");
  if (unverified.length) {
    add(
      "unverified",
      `${plural(unverified.length, "value")} not verified`,
      `${list(unverified.map(label))}.`,
    );
  }
  const reported = new Set(after("check failed: "));
  for (const check of data.checks) {
    const flag = CHECK_FLAGS[check.id.split(":")[0]];
    if (!check.ok && reported.has(check.message) && !(flag && open.has(flag))) {
      add(`check:${check.id}`, "Check failed", `${check.message.replaceAll("_", " ")}.`);
    }
  }
  const unknown = data.policy.filter((rule) => data.rules[rule.id] === null);
  if (unknown.length) {
    add(
      "unassessed",
      `${plural(unknown.length, "policy rule")} not assessed`,
      `${unknown.map((r) => `${r.id} ${r.title}`).join(", ")}.`,
    );
  }
  for (const rule of data.policy) {
    const outcome = data.rules[rule.id];
    const flagged = outcome === "REFER" && open.has(SAME_AS[rule.id]);
    if (outcome === null || outcome === "PASS" || flagged) continue;
    const verdict = outcome === "REFER" ? "needs judgement" : "outside policy";
    add(
      rule.id,
      `${rule.id} ${rule.title}`,
      `${observed(rule.metric, data)} against ${limit(rule)}: ${verdict}.`,
    );
  }
  const confirmed = after("confirmed by officer: ");
  if (confirmed.length) {
    add("confirmed", "Confirmed as printed", `${list(confirmed.map(label))}.`);
  }
  return notes;
}

function reasons(data: Findings, transactions: Transaction[]) {
  const known = new Map(transactions.map((t) => [t.key, t]));
  const keys = new Set(known.keys());
  const flags: Reason[] = [...data.flags]
    .sort((a, b) => Number(a.dismissed) - Number(b.dismissed))
    .map((flag) => {
      const evidence = rowKeys(flag.evidence, keys);
      const rows = evidence.map((key) => known.get(key)!);
      return {
        key: flag.key,
        flagKey: flag.key,
        title: flag.title,
        detail: flagDetail(flag, data, rows),
        rule: `${flag.id} · ${flag.rule}`,
        question: flag.question,
        evidence,
        dismissal: flag.dismissed ? (flag.dismissal_reason ?? "") : null,
      };
    });
  const open = new Set(data.flags.filter((f) => !f.dismissed).map((f) => f.id));
  return [...flags, ...otherReasons(data, open)];
}

function verdict(data: Findings, items: Reason[]) {
  const openFlags = data.flags.filter((f) => !f.dismissed).length;
  const count = items.filter((r) => r.dismissal === null).length;
  const number = WORDS[count] ?? String(count);
  const noun = count === 1 ? "reason" : "reasons";
  const titles = {
    REFER: `${number} ${noun} for referral`,
    OUTSIDE_POLICY: `${number} ${noun} it is outside policy`,
    INSUFFICIENT_INFORMATION: "Why the information is insufficient",
    WITHIN_POLICY: "No rule is broken and no flag is open",
    ERROR: "Processing failed",
  };
  return {
    result: data.result,
    heading: "SYSTEM RESULT",
    note: openFlags ? `${openFlags} OPEN FLAG${openFlags === 1 ? "" : "S"}` : "NO OPEN FLAGS",
    title: titles[data.result],
  };
}

/** The year the bank statements cover, April to March. */
function financialYear(transactions: Transaction[]): number | null {
  const last = transactions.reduce((latest, t) => (t.day > latest ? t.day : latest), "");
  if (!last) return null;
  return Number(last.slice(0, 4)) - (Number(last.slice(5, 7)) < 4 ? 1 : 0);
}

const yearLabel = (start: number) => `FY ${start}–${String(start + 1).slice(2)}`;

function moneyTrail(data: Findings, transactions: Transaction[], period: string) {
  const bank = data.bank as Record<string, string> | null;
  if (!bank || Number(bank.all_credits) <= 0) return null;
  const rows = (category: string) =>
    transactions.filter((t) => t.category === category).map((t) => t.key);
  return {
    subtitle: `${period} bank credits, from all money in to adjusted credits`,
    total: Number(bank.all_credits),
    adjusted: Number(bank.adjusted_credits),
    removed: [
      {
        label: "Own transfers",
        amount: Number(bank.own_transfers),
        evidence: rows("own_transfer"),
      },
      {
        label: "Loans received",
        amount: Number(bank.loans_received),
        evidence: rows("loan_received"),
      },
      { label: "Returns", amount: Number(bank.returns), evidence: rows("returned_payment") },
    ],
  };
}

const signed = (value: string) => `${paise(value) < 0n ? "" : "+"}${rupees(value)}`;

function salesComparison(data: Findings, period: string) {
  const sales = data.sales;
  if (!sales) return null;
  const rule = data.policy.find((r) => r.metric === "largest_sales_gap");
  const most = Number(rule?.pass.value ?? "0.15");
  const limitText = `${most * 100}%`;
  const amount = (value: string | null | undefined) => (value == null ? null : Number(value));
  const gap = (
    name: string,
    from: string | null | undefined,
    to: string | null | undefined,
    figure: { value: string | null },
  ) => {
    const known = from != null && to != null && figure.value !== null;
    const sign = Number(figure.value) < 0 ? "" : "+";
    const within = Math.abs(Number(figure.value)) <= most;
    const tone: Tone = !known || !sales.verified ? "unknown" : within ? "pass" : "refer";
    return {
      label: name,
      value: known
        ? `${signed(fromPaise(paise(from) - paise(to)))} (${sign}${percent(figure.value)})`
        : "—",
      tone,
    };
  };
  const gaps = [
    gap("Gap 1 · Accounts vs. GST", sales.revenue, sales.gst_taxable_sales, sales.gst_gap),
    gap(
      "Gap 2 · Expected receipts vs. Bank",
      sales.expected_receipts,
      sales.adjusted_credits,
      sales.bank_gap,
    ),
  ];
  const unknown = gaps.some((g) => g.tone === "unknown");
  const within = gaps.every((g) => g.tone === "pass");
  const bank = data.bank as Record<string, string> | null;
  return {
    subtitle: `${period} turnover across GST returns, accounts and adjusted bank credits. Expected receipts ${rupees(sales.expected_receipts)} = revenue + GST tax − rise in receivables.`,
    badge: {
      text: unknown
        ? "○ NOT VERIFIED"
        : within
          ? `✓ BOTH GAPS ≤ ${limitText}`
          : `! A GAP ABOVE ${limitText}`,
      tone: (unknown ? "unknown" : within ? "pass" : "refer") as Tone,
    },
    figures: [
      {
        label: "GST TAXABLE SALES",
        amount: amount(sales.gst_taxable_sales),
        note: "12 monthly returns",
      },
      { label: "ACCOUNTS (P&L)", amount: amount(sales.revenue), note: "Revenue for the year" },
      {
        label: "BANK (ADJUSTED)",
        amount: amount(sales.adjusted_credits),
        note: bank ? `${share(bank.adjusted_credits, bank.all_credits)} of all credits` : "",
      },
    ],
    gaps,
  };
}

/** 42500 as "42.5k" and 125000 as "1.25L". */
function compact(value: string): string {
  const n = Number(value);
  if (n >= 100000) return `${+(n / 100000).toFixed(2)}L`;
  return n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n);
}

/** One twelve-month strip for each undisclosed loan. */
function timelines(data: Findings, transactions: Transaction[], start: number | null) {
  if (start === null) return [];
  const known = new Map(transactions.map((t) => [t.key, t]));
  return data.flags
    .filter((flag) => flag.id === "F3")
    .map((flag) => {
      const rows = flag.evidence.flatMap((key) => known.get(key) ?? []);
      const months = Array.from({ length: 12 }, (_, i) => {
        const month = ((i + 3) % 12) + 1;
        const year = month >= 4 ? start : start + 1;
        const prefix = `${year}-${String(month).padStart(2, "0")}`;
        const row = rows.find((t) => t.day.startsWith(prefix));
        return {
          name: monthName(month),
          row: row?.key ?? null,
          amount: row ? compact(row.debit) : null,
          title: row ? `${dayMonth(row.day)}: ${rupees(row.debit)}` : "No debit",
        };
      });
      const seen = months.filter((m) => m.row).length;
      const amount = rows[0] ? rupees(rows[0].debit) : "—";
      return {
        key: flag.key,
        subtitle: `Regular debit of ${amount} to ${partyOf(flag)} that is not in the loan list (Apr ${start} – Mar ${start + 1})`,
        badge: `! ${seen} / 12 MONTHS`,
        months,
        total: `TOTAL OF THESE DEBITS: ${rupees(total(rows, "debit"))}`,
        warning: flag.dismissed ? "DISMISSED: NOT COUNTED AS A LOAN" : "! NOT IN THE LOAN LIST",
      };
    });
}

function ratioTable(data: Findings, items: Reason[], transactions: Transaction[]) {
  const rule = (metric: string) => data.policy.find((r) => r.metric === metric);
  const flagRows = (id: string) =>
    items.filter((r) => r.rule?.startsWith(`${id} `)).flatMap((r) => r.evidence);
  const evidence: Record<string, string[]> = {
    returned_payments: transactions
      .filter((t) => t.category === "returned_payment")
      .map((t) => t.key),
    cash_deposit_share: transactions.filter((t) => t.category === "cash_deposit").map((t) => t.key),
    undisclosed_loans: flagRows("F3"),
  };
  const rows = [
    ["current_ratio", "Current ratio"],
    ["quick_ratio", "Quick ratio"],
    ["tol_to_tnw", ""],
    ["interest_coverage", ""],
    ["net_margin", "Net margin"],
    ["revenue_growth", "Revenue growth"],
    ["years_in_business", ""],
    ["returned_payments", ""],
    ["largest_sales_gap", ""],
    ["cash_deposit_share", ""],
    ["undisclosed_loans", ""],
  ].map(([metric, name]) => {
    const policy = rule(metric);
    return {
      name: policy ? `${policy.id} · ${policy.title}` : name,
      observed: observed(metric, data),
      policy: policy ? limit(policy) : "—",
      tone: policy ? toneOf(data.rules[policy.id]) : ("none" as Tone),
      evidence: evidence[metric] ?? [],
    };
  });
  const outcomes = Object.values(data.rules);
  const passed = outcomes.filter((o) => o === "PASS").length;
  return { count: `${passed} PASS · ${outcomes.length - passed} REVIEW`, rows };
}

function statement(items: Reason[], transactions: Transaction[]): StatementRow[] {
  const marks = new Map<string, StatementRow["mark"]>();
  // Later entries win, so the plain exclusions go first and the flags after.
  const excluded: Record<string, string> = {
    own_transfer: "Own transfer — excluded",
    loan_received: "Loan received — excluded",
    returned_payment: "Reversal — excluded",
  };
  for (const t of transactions) {
    if (excluded[t.category]) marks.set(t.key, { text: excluded[t.category] });
  }
  const open = items.filter((r) => r.flagKey && r.dismissal === null);
  for (const flag of [...open].reverse()) {
    const series = flag.rule?.startsWith("F3 ");
    const sorted = [...flag.evidence].sort();
    for (const key of flag.evidence) {
      const nth = `(${sorted.indexOf(key) + 1}/${sorted.length})`;
      marks.set(key, {
        text: series ? `! Undisclosed debit ${nth}` : `! ${flag.title}`,
        boxed: true,
      });
    }
  }
  return [...transactions]
    .sort((a, b) => b.day.localeCompare(a.day))
    .map((t) => {
      const money = Number(t.credit) > 0 ? t.credit : t.debit;
      const text = rupees(money, paise(money) % 100n !== 0n).replace("₹", "");
      return {
        id: t.key,
        date: dayMonth(t.day),
        text: t.narration,
        amount: `${Number(t.credit) > 0 ? "+" : "−"}${text}`,
        mark: marks.get(t.key),
      };
    });
}

export function viewFindings(data: Findings, transactions: Transaction[]) {
  const start = financialYear(transactions);
  const period = start === null ? "The year’s" : yearLabel(start);
  const items = reasons(data, transactions);
  const first = items.find((r) => r.flagKey && r.dismissal === null && r.evidence.length);
  return {
    verdict: verdict(data, items),
    reasons: items,
    trail: moneyTrail(data, transactions, period),
    sales: salesComparison(data, period),
    timelines: timelines(data, transactions, start),
    ratios: ratioTable(data, items, transactions),
    statement: {
      period: start === null ? "Bank statement" : `Bank statement ${yearLabel(start)}`,
      rows: statement(items, transactions),
      note: first
        ? {
            ref: `${first.rule!.split(" ")[0]} · ${first.evidence.length} ${first.evidence.length === 1 ? "ROW" : "ROWS"}`,
            text: `${first.detail} Ask: ${first.question}`,
          }
        : null,
    },
  };
}

export type FindingsView = ReturnType<typeof viewFindings>;
