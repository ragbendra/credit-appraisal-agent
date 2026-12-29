import { describe, expect, it } from "vitest";
import { MAX_BYTES, refusal, viewDocuments } from "./documents";
import recorded from "./fixtures/undisclosed-loan.json";
import type { CaseDetail, CaseValue, Findings } from "./types";

const file = (id: number, name: string, kind: string | null, month: string | null = null) => ({
  id,
  name,
  kind,
  month,
  page_sizes: [[595, 842]] as [number, number][],
  uploaded_at: "2026-12-25T10:00:00+05:45",
});

const data = {
  documents: [
    file(1, "loan_list.pdf", "loan_list"),
    file(2, "bank_2025-04.pdf", "bank_statement", "2025-04"),
    file(3, "photo.pdf", null),
  ],
  missing_documents: ["application"],
  missing_months: ["2025-09"],
  error: null,
} as unknown as CaseDetail;

const value = (document_id: number, status: string) =>
  ({ document_id, status }) as unknown as CaseValue;

describe("documents screen", () => {
  it("lists what is missing first, with the missing months", () => {
    const view = viewDocuments(data);
    expect(view.missing).toBe(2);
    expect(view.items.slice(0, 2).map((i) => i.key)).toEqual(["application", "bank_statement"]);
    expect(view.items[1].detail).toBe("Missing: Sep 2025.");
  });

  it("does not call a file checked before it has been read", () => {
    const [loans, bank, photo] = viewDocuments(data).rows;
    expect(loans.mark).toBe("○ RECEIVED");
    expect(bank.coverage).toBe("Apr 2025");
    expect(photo.mark).toBe("✕ NOT RECOGNISED");
  });

  it("marks doubtful values and a loan list that leaves a loan out", () => {
    const values = [value(1, "verified"), value(2, "escalated")];
    const [loans, bank] = viewDocuments(
      data,
      values,
      recorded.findings as unknown as Findings,
    ).rows;
    expect(loans.mark).toBe("! DISCREPANCY");
    expect(loans.detail).toContain("Omits KINARA CAPITAL");
    expect(bank.mark).toBe("! TO CONFIRM");
  });

  it("refuses what the server would refuse", () => {
    expect(refusal({ name: "a.PDF", size: 10 })).toBeNull();
    expect(refusal({ name: "a.xlsx", size: 10 })).toBe("Only PDF files are accepted");
    expect(refusal({ name: "a.pdf", size: MAX_BYTES + 1 })).toBe("The file is larger than 5 MB");
  });
});
