import { describe, expect, it } from "vitest";
import { citations, evidence, history, period, when } from "./memo";
import type { CaseValue, Memo, Transaction } from "./types";

const row = (key: string, day: string, debit: string, credit: string): Transaction => ({
  key,
  day,
  narration: `NACH ${key}`,
  debit,
  credit,
  category: "loan_repayment",
  sorted_by: "rule",
});

const value = (key: string, change: Partial<CaseValue> = {}): CaseValue => ({
  id: 1,
  key,
  value: "4000000.00",
  text: "40,00,000",
  status: "verified",
  reason: null,
  document_id: 1,
  document: "application.pdf",
  page: 1,
  box: null,
  type: "money",
  old_value: null,
  correction_reason: null,
  ...change,
});

const section = (id: string, change: Partial<Memo["sections"][number]>) => ({
  id,
  title: id,
  written_by: "code" as const,
  sentences: [],
  columns: [],
  rows: [],
  ...change,
});

describe("citations", () => {
  it("numbers only what has a source", () => {
    const memo: Memo = {
      name: "A",
      result: "REFER",
      version: 1,
      decision: null,
      sections: [
        section("request", {
          sentences: [
            { text: "No source.", sources: [] },
            { text: "One.", sources: ["a"] },
          ],
        }),
        section("loans", { rows: [{ cells: ["Bank", "", "₹10"], sources: ["b"] }] }),
        section("questions", { sentences: [{ text: "Why?", sources: ["c"] }] }),
      ],
    };
    expect(citations(memo).map((c) => [c.id, c.tag, c.quote])).toEqual([
      ["request:s1", "SENTENCE 1", "One."],
      ["loans:r0", "ROW 1", "Bank · ₹10"],
      ["questions:s0", "QUESTION 1", "Why?"],
    ]);
  });
});

describe("evidence", () => {
  it("shows cells of one bank row as that row, once", () => {
    const rows = [row("bank_statement.2026-03.4", "2026-03-05", "42500.00", "0.00")];
    const found = evidence(
      ["bank_statement.2026-03.4.debit", "bank_statement.2026-03.4"],
      [value("bank_statement.2026-03.4.debit", { document: "march.pdf" })],
      rows,
    );
    expect(found).toEqual([
      {
        key: "bank_statement.2026-03.4",
        source: "march.pdf",
        right: "05 Mar 2026 · −₹42,500",
        detail: "NACH bank_statement.2026-03.4",
      },
    ]);
  });

  it("shows a value with its file and page", () => {
    const [item] = evidence(
      ["application.amount_requested"],
      [value("application.amount_requested")],
      [],
    );
    expect(item.source).toBe("application.pdf");
    expect(item.right).toBe("₹40,00,000");
    expect(item.detail).toBe("Amount requested · page 1");
  });

  it("says when a source is not there, never zero", () => {
    expect(evidence(["loan_list.0.lender"], [], [])[0].right).toBe("! Not found");
  });
});

it("gives the months the bank rows cover", () => {
  expect(period([row("b", "2026-03-31", "1", "0"), row("a", "2025-04-01", "1", "0")])).toBe(
    "Apr ’25 – Mar ’26",
  );
  expect(period([])).toBe("—");
});

it("lists the history newest first", () => {
  const events = [
    { action: "created", detail: {}, created_at: "2026-03-22T10:14:00" },
    {
      action: "decided",
      detail: { decision: "refer", reason: "x" },
      created_at: "2026-03-23T11:05:00",
    },
  ];
  expect(history(events).map((e) => [e.text, e.time])).toEqual([
    ["Decision recorded: Refer", "23 Mar · 11:05"],
    ["Case opened", "22 Mar · 10:14"],
  ]);
  expect(when("2026-01-05T09:07:00")).toBe("05 Jan · 09:07");
});
