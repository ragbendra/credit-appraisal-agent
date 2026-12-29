// What the Documents screen shows: the uploaded files and what is still needed.

import { dayMonth, monthName, rupees } from "./format";
import type { CaseDetail, CaseValue, Findings } from "./types";

export const MAX_BYTES = 5 * 1024 * 1024;

const KINDS = [
  [
    "application",
    "Application form",
    "Business name, PAN, years in business, amount requested and expected sales.",
  ],
  ["profit_and_loss", "Profit and loss statement", "Two years of income and expenses."],
  ["balance_sheet", "Balance sheet", "Two years of what the business owns and owes."],
  ["gst_summary", "GST summary", "Taxable sales and tax for 12 months."],
  ["loan_list", "Loan list", "Existing loans with lender and monthly EMI."],
  ["bank_statement", "Bank statements", "12 months of one bank account, one file a month."],
] as const;

export type FileTone = "green" | "red" | "ink";

export interface FileRow {
  id: number;
  name: string;
  detail: string;
  coverage: string;
  mark: string;
  tone: FileTone;
  /** Rows that need attention are highlighted. */
  highlighted: boolean;
}

export interface Item {
  key: string;
  title: string;
  detail: string;
  missing: boolean;
}

/** "2025-04" as "Apr 2025". */
const month = (value: string) => `${monthName(Number(value.slice(5, 7)))} ${value.slice(0, 4)}`;

/** Why a file cannot be sent, or null. The server checks again. */
export function refusal(file: { name: string; size: number }): string | null {
  if (!file.name.toLowerCase().endsWith(".pdf")) return "Only PDF files are accepted";
  return file.size > MAX_BYTES ? "The file is larger than 5 MB" : null;
}

/** Open undisclosed loans, as the lender and the monthly amount. */
function hiddenLoans(findings: Findings | undefined) {
  return (findings?.flags ?? [])
    .filter((flag) => flag.id === "F3" && !flag.dismissed)
    .map((flag) => ({
      lender: flag.detail.split(":")[0],
      amount: rupees(flag.detail.split(" ").at(-1)),
    }));
}

export function viewDocuments(data: CaseDetail, values?: CaseValue[], findings?: Findings) {
  const loans = hiddenLoans(findings);
  const rows: FileRow[] = data.documents.map((file) => {
    const found = values?.filter((v) => v.document_id === file.id) ?? [];
    const doubtful = found.filter((v) => v.status === "escalated").length;
    const pages = file.page_sizes.length;
    let detail = `Uploaded ${dayMonth(file.uploaded_at.slice(0, 10))} · ${pages} page${pages === 1 ? "" : "s"}`;
    let mark = "○ RECEIVED";
    let tone: FileTone = "ink";
    if (file.kind === null) {
      [mark, tone] = ["✕ NOT RECOGNISED", "red"];
    } else if (doubtful) {
      [mark, tone] = ["! TO CONFIRM", "red"];
      detail += ` · ${doubtful} value${doubtful === 1 ? "" : "s"} in doubt`;
    } else if (file.kind === "loan_list" && loans.length) {
      [mark, tone] = ["! DISCREPANCY", "red"];
      detail += ` · Omits ${loans.map((l) => l.lender).join(", ")}`;
    } else if (found.length) {
      [mark, tone] = ["✓ CHECKS PASSED", "green"];
    }
    const kind = KINDS.find(([key]) => key === file.kind)?.[1] ?? "Unknown";
    const coverage = file.month ? month(file.month) : kind;
    return {
      id: file.id,
      name: file.name,
      detail,
      coverage,
      mark,
      tone,
      highlighted: tone === "red",
    };
  });

  const items: Item[] = KINDS.map(([key, title, about]) => {
    const months = key === "bank_statement" ? data.missing_months : [];
    return {
      key,
      title,
      detail: months.length ? `Missing: ${months.map(month).join(", ")}.` : about,
      missing: data.missing_documents.includes(key) || months.length > 0,
    };
  }).sort((a, b) => Number(b.missing) - Number(a.missing));
  const missing = items.filter((item) => item.missing).length;

  const unknown = rows.filter((row) => row.mark.endsWith("RECOGNISED"));
  const note = data.error
    ? data.error
    : unknown.length
      ? `${unknown.map((r) => r.name).join(", ")} could not be recognised and will not be used.`
      : missing && data.documents.length
        ? "The case cannot be fully assessed until every document below is uploaded."
        : loans.length
          ? `Bank statement shows a regular ${loans[0].amount} debit to ${loans[0].lender} that is not in the loan list.`
          : null;

  return { rows, items, missing, note };
}
