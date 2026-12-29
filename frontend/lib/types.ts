// What the API returns. Money and ratios are exact decimal text.

export type Result =
  "ERROR" | "INSUFFICIENT_INFORMATION" | "OUTSIDE_POLICY" | "REFER" | "WITHIN_POLICY";

export type CaseStatus = "draft" | "queued" | "running" | "review" | "error" | "closed";

export type Step =
  | "queued"
  | "documents"
  | "reading"
  | "sorting"
  | "assessed"
  | "verify"
  | "memo"
  | "decision"
  | "closed";

export type DecisionKind = "approve" | "refer" | "decline";

export interface CaseSummary {
  amount_requested: string | null;
  missing_documents: string[];
  /** The title of the first open red flag. */
  first_flag: string | null;
  id: number;
  name: string;
  status: CaseStatus;
  step: Step | null;
  version: number;
  result: Result | null;
  open_flags: number;
  unverified: number;
  decision: DecisionKind | null;
  created_at: string;
}

export interface CaseDocument {
  id: number;
  name: string;
  kind: string | null;
  month: string | null;
  page_sizes: [number, number][];
  uploaded_at: string;
}

export interface CaseDetail extends CaseSummary {
  documents: CaseDocument[];
  missing_months: string[];
  job: { status: string; error: string | null } | null;
  error: string | null;
  reasons: string[];
  decision_reason: string | null;
}

export interface CaseValue {
  id: number;
  key: string;
  value: string | null;
  text: string | null;
  status: "verified" | "escalated" | "confirmed" | "corrected";
  reason: string | null;
  document_id: number | null;
  document: string | null;
  page: number | null;
  /** In PDF points from the top left of the page: x0, top, x1, bottom. */
  box: [number, number, number, number] | null;
  type: "money" | "number" | "date" | "text";
  /** Set once the value has been corrected. */
  old_value: string | null;
  correction_reason: string | null;
}

export interface Figure {
  value: string | null;
  reason: string | null;
}

export interface Flag {
  id: string;
  key: string;
  title: string;
  rule: string;
  question: string;
  detail: string;
  evidence: string[];
  dismissed: boolean;
  dismissal_reason: string | null;
}

export interface Findings {
  result: Result;
  reasons: string[];
  rules: Record<string, "PASS" | "REFER" | "OUTSIDE_POLICY" | null>;
  flags: Flag[];
  ratios: Record<string, Figure>;
  totals: Record<string, string | null>;
  loan: Record<string, string> | null;
  sales: {
    expected_receipts: string | null;
    bank_gap: Figure;
    gst_gap: Figure;
    verified: boolean;
    largest_sales_gap: Figure;
    revenue: string | null;
    gst_taxable_sales: string | null;
    adjusted_credits: string | null;
  } | null;
  bank: Record<string, string | number> | null;
  checks: { id: string; ok: boolean; message: string; keys: string[] }[];
  metrics: Record<string, Figure>;
  policy: PolicyRule[];
}

export interface PolicyAnswer {
  supported: boolean;
  answer: string;
  /** The clauses the answer rests on. Empty when nothing supports one. */
  clauses: { id: string; title: string; text: string }[];
}

export interface PolicyRule {
  id: string;
  title: string;
  metric: string;
  unit: "years" | "number" | "percent";
  pass: { op: ">=" | "<=" | "<" | ">"; value: string };
}

export interface Transaction {
  key: string;
  day: string;
  narration: string;
  debit: string;
  credit: string;
  category: string;
  sorted_by: "rule" | "model";
}

export interface AuditEvent {
  action: string;
  detail: Record<string, unknown>;
  created_at: string;
}

export interface MemoRow {
  cells: string[];
  /** Value and transaction keys. */
  sources: string[];
}

export interface MemoSection {
  id: string;
  title: string;
  written_by: "model" | "template" | "code";
  sentences: { text: string; sources: string[] }[];
  columns: string[];
  rows: MemoRow[];
}

export interface Memo {
  name: string;
  result: Result;
  version: number;
  sections: MemoSection[];
  decision: { decision: DecisionKind; reason: string; decided_at: string } | null;
}
