// Turns the memo, its sources and the audit log into what the Memo screen shows.

import { dayMonth, monthName } from "./format";
import { RESULTS } from "./results";
import type { AuditEvent, CaseValue, DecisionKind, Memo, Result, Transaction } from "./types";
import { label, show } from "./verify";

export const DECISIONS: Record<DecisionKind, { mark: string; text: string }> = {
  approve: { mark: "✓", text: "Approve" },
  refer: { mark: "!", text: "Refer" },
  decline: { mark: "✗", text: "Decline" },
};

/** A sentence or table row whose sources can be opened. */
export interface Citation {
  id: string;
  /** "SENTENCE 2". */
  tag: string;
  quote: string;
  sources: string[];
}

export const sentenceId = (section: string, index: number) => `${section}:s${index}`;
export const rowId = (section: string, index: number) => `${section}:r${index}`;

/** Everything in the memo that has a source, in reading order. */
export function citations(memo: Memo): Citation[] {
  const found: Citation[] = [];
  const counts: Record<string, number> = {};
  const add = (id: string, kind: string, quote: string, sources: string[]) => {
    if (!sources.length) return;
    counts[kind] = (counts[kind] ?? 0) + 1;
    found.push({ id, tag: `${kind} ${counts[kind]}`, quote, sources });
  };
  for (const section of memo.sections) {
    const kind = section.id === "questions" ? "QUESTION" : "SENTENCE";
    section.sentences.forEach((s, i) => add(sentenceId(section.id, i), kind, s.text, s.sources));
    section.rows.forEach((r, i) =>
      add(rowId(section.id, i), "ROW", r.cells.filter(Boolean).join(" · "), r.sources),
    );
  }
  return found;
}

export interface Evidence {
  key: string;
  source: string;
  right: string;
  detail: string;
}

/** What each key points at. Several cells of one bank row are shown as that row, once. */
export function evidence(
  keys: string[],
  values: CaseValue[],
  transactions: Transaction[],
): Evidence[] {
  const rows = new Map(transactions.map((t) => [t.key, t]));
  const byKey = new Map(values.map((v) => [v.key, v]));
  const found = new Map<string, Evidence>();
  for (const key of keys) {
    const rowKey = key.split(".").slice(0, 3).join(".");
    const row = rows.get(rowKey);
    if (row) {
      const out = Number(row.debit) > 0;
      const file = values.find((v) => v.key.startsWith(`${rowKey}.`))?.document;
      found.set(rowKey, {
        key: rowKey,
        source: file ?? "Bank statement",
        right: `${dayMonth(row.day)} ${row.day.slice(0, 4)} · ${out ? "−" : "+"}${show(out ? row.debit : row.credit, "money")}`,
        detail: row.narration,
      });
      continue;
    }
    const value = byKey.get(key);
    if (value) {
      const page = value.page ? ` · page ${value.page}` : "";
      found.set(key, {
        key,
        source: value.document ?? "Entered value",
        right: show(value.value, value.type),
        detail: `${label(value.key)}${page}`,
      });
    } else {
      found.set(key, { key, source: label(key), right: "! Not found", detail: "" });
    }
  }
  return [...found.values()];
}

/** "Apr ’25 – Mar ’26", from the first and last bank rows. */
export function period(transactions: Transaction[]): string {
  const days = transactions.map((t) => t.day).sort();
  if (!days.length) return "—";
  const short = (day: string) => `${monthName(Number(day.slice(5, 7)))} ’${day.slice(2, 4)}`;
  return `${short(days[0])} – ${short(days[days.length - 1])}`;
}

/** "23 Mar · 11:05", in the reader's own time zone. */
export function when(iso: string): string {
  const at = new Date(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(at.getDate())} ${monthName(at.getMonth() + 1)} · ${two(at.getHours())}:${two(at.getMinutes())}`;
}

function sentence({ action, detail }: AuditEvent): string {
  const text = (name: string) => String(detail[name] ?? "");
  switch (action) {
    case "created":
      return "Case opened";
    case "uploaded":
      return `File uploaded: ${text("name")}`;
    case "run requested":
      return "Processing started";
    case "waiting for documents":
      return "Waiting for documents";
    case "read":
      return `Findings calculated · ${RESULTS[text("result") as Result]?.text ?? text("result")}`;
    case "value confirmed":
    case "value corrected":
      return `${action === "value confirmed" ? "Value confirmed" : "Value corrected"}: ${label(text("key"))}`;
    case "flag dismissed":
      return `Flag ${text("flag").split(":")[0]} dismissed: ${text("reason")}`;
    case "memo written":
      return "Draft memo written";
    case "decided":
      return `Decision recorded: ${DECISIONS[text("decision") as DecisionKind]?.text ?? text("decision")}`;
    case "locked":
      return "Case locked";
    case "error":
      return `Processing failed: ${text("message")}`;
    default:
      return action;
  }
}

/** The audit log, newest first. */
export function history(events: AuditEvent[]) {
  return events
    .map((e, index) => ({ id: index, text: sentence(e), time: when(e.created_at) }))
    .reverse();
}
