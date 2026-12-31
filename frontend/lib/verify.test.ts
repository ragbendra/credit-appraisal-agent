import { describe, expect, it } from "vitest";
import type { CaseDocument, CaseValue } from "./types";
import { label, place, queue, source } from "./verify";

const value = (key: string, more: Partial<CaseValue> = {}): CaseValue => ({
  id: 1,
  key,
  value: "42500",
  text: "42,500.00",
  status: "escalated",
  reason: "check failed: balances do not add up",
  document_id: 7,
  document: "bank.pdf",
  page: 2,
  box: [100, 200, 160, 212],
  type: "money",
  old_value: null,
  correction_reason: null,
  ...more,
});

describe("verify screen", () => {
  it("queues only values that were in doubt, named by the row's date", () => {
    const cards = queue([
      value("bank_statement.2026-03.3.date", {
        status: "verified",
        value: "2026-03-05",
        type: "date",
      }),
      value("bank_statement.2026-03.3.debit"),
      value("profit_and_loss.2025-26.revenue", {
        status: "confirmed",
        reason: null,
      }),
    ]);
    expect(cards.map((c) => [c.badge, c.tag, c.converted, c.open])).toEqual([
      ["05 MAR · DEBIT", "! CHECK FAILED", "₹42,500", true],
      ["REVENUE · 2025-26", "✓ CONFIRMED", "₹42,500", false],
    ]);
  });

  it("shows the old value beside a corrected one", () => {
    const [card] = queue([
      value("application.pan", {
        status: "corrected",
        reason: null,
        value: "ABCDE1234F",
        old_value: null,
        type: "text",
      }),
    ]);
    expect([card.badge, card.before, card.converted]).toEqual(["PAN", "—", "ABCDE1234F"]);
  });

  it("never shows a missing value as zero", () => {
    const [card] = queue([value("loan_list.0.emi", { value: null, text: null })]);
    expect([card.badge, card.printed, card.converted]).toEqual(["EMI · LOAN 1", "—", "—"]);
    expect(label("bank_statement.2025-04.opening")).toBe("Opening · Apr 2025");
  });

  it("places the highlight from the real position on the page", () => {
    expect(place([60, 84, 120, 105], [600, 840])).toEqual({
      left: 10,
      top: 10,
      width: 10,
      height: 2.5,
    });
  });

  it("opens the value's own page, or page 1 without a highlight if it was not found", () => {
    const documents = [
      {
        id: 7,
        name: "bank.pdf",
        kind: "bank_statement",
        month: "2026-03",
        page_sizes: [
          [600, 840],
          [600, 840],
        ],
        uploaded_at: "",
      },
    ] as CaseDocument[];
    expect(source(value("x"), documents)).toMatchObject({
      page: 2,
      pages: 2,
      title: "Bank statement",
      period: "Mar 2026",
    });
    expect(source(value("x", { page: null, box: null }), documents)).toMatchObject({
      page: 1,
      box: null,
    });
    expect(source(value("x", { document_id: null }), documents)).toBeNull();
  });
});
