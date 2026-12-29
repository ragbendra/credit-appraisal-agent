import { describe, expect, it } from "vitest";
import { viewFindings } from "./findings";
import recorded from "./fixtures/undisclosed-loan.json";
import type { Findings, Transaction } from "./types";

// Recorded from the real API with the fake model: a case with one undisclosed loan.
// The statement is cut down to the loan's rows and a few others.
const data = recorded.findings as unknown as Findings;
const rows = recorded.transactions as Transaction[];
const view = viewFindings(data, rows);
const copy = () => structuredClone(data);

describe("findings screen", () => {
  it("shows the system result, never an officer's verdict", () => {
    expect(view.verdict).toEqual({
      result: "REFER",
      heading: "SYSTEM RESULT",
      note: "1 OPEN FLAG",
      title: "One reason for referral",
    });
    expect(JSON.stringify(view).toLowerCase()).not.toContain("officer");
  });

  it("lists the flag once, without repeating its policy rule", () => {
    expect(view.reasons).toHaveLength(1);
    expect(view.reasons[0].detail).toBe(
      "12 debits of ₹42,500 to KINARA CAPITAL, not in the loan list.",
    );
    expect(view.reasons[0].rule).toMatch(/^F3 · /);
    expect(view.reasons[0].evidence).toHaveLength(12);
  });

  it("marks the loan's twelve rows and draws its twelve months", () => {
    const marked = view.statement.rows.filter((r) => r.mark?.boxed);
    expect(marked).toHaveLength(12);
    expect(marked.map((r) => r.mark!.text)).toContain("! Undisclosed debit (12/12)");
    expect(view.timelines).toHaveLength(1);
    expect(view.timelines[0].badge).toBe("! 12 / 12 MONTHS");
    expect(view.timelines[0].months.map((m) => m.name).slice(0, 2)).toEqual(["Apr", "May"]);
    expect(view.timelines[0].months.every((m) => m.row && m.amount === "42.5k")).toBe(true);
    expect(view.timelines[0].total).toBe("TOTAL OF THESE DEBITS: ₹5,10,000");
  });

  it("shows both sales gaps", () => {
    expect(view.sales!.badge.text).toBe("✓ BOTH GAPS ≤ 15%");
    expect(view.sales!.gaps.map((g) => g.value)).toEqual([
      "+₹3,60,000 (+1.0%)",
      "+₹7,49,641 (+2.0%)",
    ]);
  });

  it("shows each policy rule with its outcome", () => {
    const row = (start: string) => view.ratios.rows.find((r) => r.name.startsWith(start))!;
    expect(row("P2")).toMatchObject({ observed: "1.73x", policy: "≥ 1.25x", tone: "pass" });
    expect(row("P8")).toMatchObject({ observed: "1", policy: "≤ 0", tone: "refer" });
    expect(row("Quick")).toMatchObject({ policy: "—", tone: "none" });
    expect(view.ratios.count).toBe("7 PASS · 1 REVIEW");
  });

  it("keeps a dismissed flag visible, with its reason, and unmarks its rows", () => {
    const changed = copy();
    changed.flags[0].dismissed = true;
    changed.flags[0].dismissal_reason = "Rent paid to the owner";
    changed.result = "WITHIN_POLICY";
    changed.rules.P8 = "PASS";
    const after = viewFindings(changed, rows);
    expect(after.verdict.note).toBe("NO OPEN FLAGS");
    expect(after.reasons[0].dismissal).toBe("Rent paid to the owner");
    expect(after.statement.rows.some((r) => r.mark)).toBe(false);
    expect(after.statement.note).toBeNull();
    expect(after.timelines[0].warning).toContain("DISMISSED");
  });

  it("says what is missing instead of showing zero", () => {
    const changed = copy();
    changed.result = "INSUFFICIENT_INFORMATION";
    changed.flags = [];
    changed.bank = null;
    changed.sales = null;
    changed.rules = { ...changed.rules, P5: null, P6: null };
    changed.metrics = {};
    changed.reasons = ["not verified: bank_statement.2025-07.5.debit"];
    const after = viewFindings(changed, []);
    expect(after.trail).toBeNull();
    expect(after.sales).toBeNull();
    expect(after.timelines).toEqual([]);
    expect(after.reasons.map((r) => r.title)).toEqual([
      "1 value not verified",
      "2 policy rules not assessed",
      "P8 Declared loans",
    ]);
    expect(after.reasons[0].detail).toBe("bank statement 2025-07 row 6 debit.");
    expect(after.ratios.rows.find((r) => r.name.startsWith("P2"))!.observed).toBe("—");
  });
});
