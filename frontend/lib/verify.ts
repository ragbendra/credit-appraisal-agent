// What the Verify screen shows: the doubtful values and where each one is on its page.

import { dayMonth, monthName, rupees } from "./format";
import type { CaseDocument, CaseValue } from "./types";

const KINDS: Record<string, string> = {
  application: "Application form",
  profit_and_loss: "Profit and loss statement",
  balance_sheet: "Balance sheet",
  gst_summary: "GST summary",
  loan_list: "Loan list",
  bank_statement: "Bank statement",
};

export type Tone = "red" | "green" | "ink";

export interface QueueCard {
  id: number;
  value: CaseValue;
  /** "05 MAR · DEBIT". */
  badge: string;
  /** Short status at the top right of the card. */
  tag: string;
  tone: Tone;
  open: boolean;
  printed: string;
  converted: string;
  /** The value before it was corrected. */
  before: string | null;
}

/** "2025-04" as "Apr 2025". */
export function month(value: string): string {
  return `${monthName(Number(value.slice(5, 7)))} ${value.slice(0, 4)}`;
}

const words = (name: string) => {
  const spaced = name.replaceAll("_", " ");
  return name === "pan" || name === "emi"
    ? name.toUpperCase()
    : spaced[0].toUpperCase() + spaced.slice(1);
};

/** What the value is, from its key, such as "bank_statement.2025-04.3.debit". */
export function label(key: string, day?: string | null): string {
  const [kind, ...rest] = key.split(".");
  const field = words(rest.at(-1) ?? kind);
  if (rest.length < 2) return field;
  const [group] = rest;
  if (kind === "bank_statement") {
    // A transaction is known by its date; its row number is only used without one.
    if (rest.length === 2) return `${field} · ${month(group)}`;
    const when = day ? dayMonth(day) : `${month(group)}, row ${Number(rest[1]) + 1}`;
    return `${when} · ${field}`;
  }
  if (kind === "gst_summary") return `${field} · ${month(group)}`;
  if (kind === "loan_list") return `${field} · loan ${Number(group) + 1}`;
  return `${field} · ${group}`;
}

export function show(value: string | null, type: CaseValue["type"]): string {
  if (value === null) return "—";
  if (type === "money") return rupees(value, !/^-?\d+(\.0+)?$/.test(value));
  if (type === "date") return `${dayMonth(value)} ${value.slice(0, 4)}`;
  return value;
}

function tagOf(value: CaseValue): [string, Tone] {
  if (value.status === "confirmed") return ["✓ CONFIRMED", "green"];
  if (value.status === "corrected") return ["✎ CORRECTED", "ink"];
  const reason = value.reason ?? "";
  if (reason.startsWith("check failed")) return ["! CHECK FAILED", "red"];
  if (reason.includes("not found") || reason.includes("balance not readable"))
    return ["! NOT FOUND", "red"];
  if (reason.includes("two different")) return ["! TWO VALUES", "red"];
  if (reason.includes("readable") || reason.includes("could not be read"))
    return ["! NOT READABLE", "red"];
  return ["! TO CONFIRM", "red"];
}

/** Every value that was ever in doubt: those still open, and those already settled. */
export function queue(values: CaseValue[]): QueueCard[] {
  const days = new Map(
    values.filter((v) => v.key.endsWith(".date")).map((v) => [v.key.slice(0, -5), v.value]),
  );
  return values
    .filter((v) => v.status !== "verified")
    .map((value) => {
      const [tag, tone] = tagOf(value);
      const day = days.get(value.key.slice(0, value.key.lastIndexOf(".")));
      return {
        id: value.id,
        value,
        badge: label(value.key, day).toUpperCase(),
        tag,
        tone,
        open: value.status === "escalated",
        printed: value.text || "—",
        converted: show(value.value, value.type),
        before: value.status === "corrected" ? show(value.old_value, value.type) : null,
      };
    });
}

/** The box as percentages of the page, so it stays in place at any size. */
export function place(box: [number, number, number, number], [width, height]: [number, number]) {
  const [left, top, right, bottom] = box;
  return {
    left: (left / width) * 100,
    top: (top / height) * 100,
    width: ((right - left) / width) * 100,
    height: ((bottom - top) / height) * 100,
  };
}

/** The page to show for a value. A value that was not found opens its document at page 1. */
export function source(value: CaseValue, documents: CaseDocument[]) {
  const document = documents.find((d) => d.id === value.document_id);
  if (!document) return null;
  const page = value.page ?? 1;
  const size = document.page_sizes[page - 1];
  if (!size) return null;
  return {
    document,
    page,
    pages: document.page_sizes.length,
    size,
    title: (document.kind && KINDS[document.kind]) || document.name,
    period: document.month ? month(document.month) : "",
    box: value.box && place(value.box, size),
  };
}

export type Source = NonNullable<ReturnType<typeof source>>;
