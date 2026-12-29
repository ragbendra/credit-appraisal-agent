import { describe, expect, it } from "vitest";
import { share, waterfall } from "./chart";

// The figures drawn in the Stitch design, to check the chart against its coordinates.
const moneyTrail = {
  total: 18420000,
  removed: [
    { label: "Own transfers", amount: 2840000 },
    { label: "Loans received", amount: 1850000 },
    { label: "Reversals", amount: 580000 },
  ],
  adjusted: 13150000,
};

const bars = waterfall(moneyTrail.total, moneyTrail.removed, moneyTrail.adjusted);

describe("money trail", () => {
  it("has the bar positions of the design", () => {
    expect(bars.map((b) => [b.x, b.y, b.height])).toEqual([
      [42, 35, 145],
      [174, 35, 22.4],
      [306, 57.4, 14.6],
      [438, 71.9, 5],
      [570, 76.5, 103.5],
    ]);
  });

  it("joins each bar to the next", () => {
    expect(bars.slice(0, 4).map((b) => b.end)).toEqual([35, 57.4, 71.9, 76.5]);
  });

  it("shows the shares of the design", () => {
    const shown = bars.map((b) => share(b.amount, moneyTrail.total));
    expect(shown).toEqual(["100.0%", "15.4%", "10.0%", "3.1%", "71.4%"]);
  });
});
