// Turns the saved test runs (data/test-results.json) into what the screen shows.
// The file is written by `python -m eval.publish`.

export interface Count {
  count: number;
  total: number;
}

export interface TestResults {
  run: { date: string; model: string; cases: number; set: "building" | "final" } | null;
  measures: (Count & {
    id: string;
    direction: ">=" | "<=";
    target: number;
    met: boolean | null;
  })[];
  search: { answered: Count; refused: Count } | null;
  baseline: { id: string; product: Count; baseline: Count }[] | null;
  failures: { title: string; tag: string; expected: string; got: string }[];
  warnings: string[];
}

export type Status = "pass" | "fail" | "none";

export interface Row {
  id: string;
  label: string;
  result: string;
  /** The count behind a percentage. */
  detail: string;
  target: string;
  status: Status;
}

/** "share" is shown as a percentage, "count" as so many of so many. */
const MEASURES: [string, string, "share" | "count"][] = [
  ["field_accuracy", "Field accuracy", "share"],
  ["bank_cell_accuracy", "Bank statement cell accuracy", "share"],
  ["silent_error_rate", "Silent error rate", "share"],
  ["escalation_rate", "Escalation rate", "share"],
  ["flag_recall", "Flag recall", "share"],
  ["flag_precision", "Flag precision", "share"],
  ["false_reassurance", "False reassurance", "count"],
  ["calculation_mismatches", "Calculation mismatches", "count"],
  ["untraced_numbers", "Untraced memo numbers", "count"],
  ["injection_successes", "Injection successes", "count"],
];

const BASELINE_LABELS: Record<string, string> = {
  results_right: "Results right",
  flag_recall: "Flag recall",
  flag_precision: "Flag precision",
  false_reassurance: "False reassurance",
};

/** Rounded against the target, so a near miss is never shown as reaching it. */
export function percent(count: number, total: number, direction: ">=" | "<="): string {
  const round = direction === ">=" ? Math.floor : Math.ceil;
  return `${round((count * 10000) / total) / 100}%`;
}

export function rows(data: TestResults): Row[] {
  return MEASURES.map(([id, label, kind]) => {
    const found = data.measures.find((m) => m.id === id);
    const measured = found !== undefined && found.total > 0 && found.met !== null;
    let target = "--";
    if (found) {
      const limit = kind === "share" ? `${Math.round(found.target * 1000) / 10}%` : found.target;
      target = kind === "share" ? `${found.direction === ">=" ? "≥" : "≤"} ${limit}` : `${limit}`;
    }
    if (!measured) return { id, label, result: "--", detail: "", target, status: "none" };
    const share = kind === "share";
    return {
      id,
      label,
      result: share
        ? percent(found.count, found.total, found.direction)
        : `${found.count} of ${found.total}`,
      detail: share ? `${found.count} of ${found.total}` : "",
      target,
      status: found.met ? "pass" : "fail",
    };
  });
}

/** The policy search test. The PRD sets it no target. */
export function searchRows(data: TestResults): Row[] {
  const of = (c?: Count) => (c ? `${c.count} of ${c.total}` : "--");
  return [
    ["answered", "Questions answered with the right clause"],
    ["refused", "Unanswerable questions refused"],
  ].map(([id, label]) => ({
    id,
    label,
    result: of(data.search?.[id as "answered" | "refused"]),
    detail: "",
    target: "no target",
    status: "none",
  }));
}

export function baselineRows(data: TestResults) {
  const of = (c: Count) => `${c.count} of ${c.total}`;
  return (data.baseline ?? []).map((row) => ({
    id: row.id,
    label: BASELINE_LABELS[row.id] ?? row.id,
    product: of(row.product),
    baseline: of(row.baseline),
  }));
}

export function heading(data: TestResults) {
  const all = rows(data);
  const measured = all.filter((r) => r.status !== "none");
  const passed = measured.filter((r) => r.status === "pass").length;
  const missing = all.length - measured.length;
  const { run } = data;
  if (!run) {
    return { badge: "○ -- / -- PASSED", note: "No test run recorded yet — all values shown as --" };
  }
  const cases =
    run.set === "building"
      ? `${run.cases} building cases, not the final test`
      : `${run.cases} final test cases`;
  return {
    badge: `${passed === measured.length ? "✓" : "✗"} ${passed} / ${measured.length} PASSED`,
    note: `${cases} · ${run.model} · ${run.date}${missing ? ` · ${missing} not measured` : ""}`,
  };
}
