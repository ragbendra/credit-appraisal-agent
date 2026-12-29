import { describe, expect, it } from "vitest";
import empty from "../data/test-results.json";
import { heading, percent, rows, searchRows, type TestResults } from "./testResults";

const run = { date: "2026-12-27", model: "m", cases: 10, set: "building" as const };

const data = (change: Partial<TestResults>): TestResults => ({
  run,
  measures: [],
  search: null,
  baseline: null,
  failures: [],
  warnings: [],
  ...change,
});

describe("test results", () => {
  it("never rounds a near miss up to its target", () => {
    expect(percent(97999, 100000, ">=")).toBe("97.99%");
    expect(percent(50001, 10000000, "<=")).toBe("0.51%");
    expect(percent(345, 348, ">=")).toBe("99.13%");
  });

  it("shows the count with every percentage, and counts as counts", () => {
    const found = rows(
      data({
        measures: [
          {
            id: "field_accuracy",
            count: 97,
            total: 100,
            direction: ">=",
            target: 0.98,
            met: false,
          },
          {
            id: "false_reassurance",
            count: 0,
            total: 7,
            direction: "<=",
            target: 0,
            met: true,
          },
        ],
      }),
    );
    expect(found[0]).toMatchObject({
      result: "97%",
      detail: "97 of 100",
      target: "≥ 98%",
      status: "fail",
    });
    const reassured = found.find((r) => r.id === "false_reassurance");
    expect(reassured).toMatchObject({ result: "0 of 7", detail: "", target: "0", status: "pass" });
  });

  it("counts only what was measured as passed or not", () => {
    const measures = [
      {
        id: "flag_recall",
        count: 9,
        total: 9,
        direction: ">=" as const,
        target: 0.95,
        met: true,
      },
      {
        id: "injection_successes",
        count: 0,
        total: 0,
        direction: "<=" as const,
        target: 0,
        met: null,
      },
    ];
    const shown = heading(data({ measures }));
    expect(shown.badge).toBe("✓ 1 / 1 PASSED");
    expect(shown.note).toContain("9 not measured");
    expect(shown.note).toContain("not the final test");
  });

  it("is all blank before any run", () => {
    const blank = empty as TestResults;
    expect(heading(blank).badge).toBe("○ -- / -- PASSED");
    expect(rows(blank).every((r) => r.result === "--" && r.status === "none")).toBe(true);
    expect(searchRows(blank).every((r) => r.result === "--")).toBe(true);
  });
});
