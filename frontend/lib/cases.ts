// How each case is shown in the list. The backend has already decided the result.

import type { CaseSummary } from "./types";

export type Group = "refer" | "review" | "pass";

export interface Margin {
  group: Group;
  /** The stamp and the row's margin mark. The symbol says the same as the colour. */
  stamp: string;
  mark: string;
  tone: "red" | "green" | "ink";
}

export function margin(item: Pick<CaseSummary, "result">): Margin {
  switch (item.result) {
    case "REFER":
      return { group: "refer", stamp: "REFER", mark: "! REFER", tone: "red" };
    case "OUTSIDE_POLICY":
      return { group: "refer", stamp: "OUTSIDE", mark: "✕ OUTSIDE", tone: "red" };
    case "WITHIN_POLICY":
      return { group: "pass", stamp: "PASS", mark: "✓ PASS", tone: "green" };
    case "ERROR":
      return { group: "review", stamp: "ERROR", mark: "✕ ERROR", tone: "red" };
    default:
      // Not processed yet, or something is missing or unverified.
      return { group: "review", stamp: "REVIEW", mark: "○ REVIEW", tone: "ink" };
  }
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The short line beside each case. */
export function note(item: CaseSummary): string {
  if (item.status === "error") return "Processing failed";
  if (item.status === "queued" || item.status === "running") return "Being processed";
  if (item.status === "draft") {
    const missing = item.missing_documents.length;
    return missing ? `${count(missing, "document")} to upload` : "Ready to process";
  }
  if (item.decision) return `Closed · decision: ${item.decision}`;
  if (item.unverified) return `${count(item.unverified, "value")} not verified`;
  const flags = count(item.open_flags, "flag");
  return item.first_flag ? `${flags} · ${item.first_flag}` : flags;
}

export function totals(items: CaseSummary[]) {
  const found = { refer: 0, review: 0, pass: 0 };
  for (const item of items) found[margin(item).group] += 1;
  return found;
}
