import { describe, expect, it } from "vitest";
import { margin, note, totals } from "./cases";
import type { CaseSummary } from "./types";

const base: CaseSummary = {
  id: 1,
  name: "Iyer Agencies",
  status: "review",
  step: "assessed",
  version: 2,
  result: "REFER",
  open_flags: 1,
  unverified: 0,
  decision: null,
  created_at: "2026-12-25T10:00:00+05:45",
  amount_requested: "4000000",
  missing_documents: [],
  first_flag: "Undisclosed loan",
};

describe("case list", () => {
  it("only marks a case as passed when the result is within policy", () => {
    const results = [
      "WITHIN_POLICY",
      "REFER",
      "OUTSIDE_POLICY",
      "INSUFFICIENT_INFORMATION",
      "ERROR",
      null,
    ] as const;
    expect(results.map((result) => margin({ result }).group)).toEqual([
      "pass",
      "refer",
      "refer",
      "review",
      "review",
      "review",
    ]);
  });

  it("says what each case is waiting on", () => {
    expect(note(base)).toBe("1 flag · Undisclosed loan");
    expect(note({ ...base, unverified: 2 })).toBe("2 values not verified");
    expect(note({ ...base, status: "running" })).toBe("Being processed");
    expect(note({ ...base, status: "draft", missing_documents: ["loan_list"] })).toBe(
      "1 document to upload",
    );
    expect(note({ ...base, status: "closed", decision: "refer" })).toBe("Closed · decision: refer");
  });

  it("counts each group", () => {
    expect(totals([base, { ...base, result: null }])).toEqual({ refer: 1, review: 1, pass: 0 });
  });
});
