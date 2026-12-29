import { describe, expect, it } from "vitest";
import { fromPaise, paise, percent, rupees, times } from "./format";

describe("rupees", () => {
  it.each([
    ["0", "₹0"],
    ["999", "₹999"],
    ["1000", "₹1,000"],
    ["100000", "₹1,00,000"],
    ["13150000", "₹1,31,50,000"],
    ["-42500", "−₹42,500"],
    ["99.5", "₹100"],
    ["-0.2", "₹0"],
    ["12345678901234567890", "₹1,23,45,67,89,01,23,45,67,890"],
  ])("%s", (input, shown) => expect(rupees(input)).toBe(shown));

  it("keeps paise when asked", () => expect(rupees("1234.565", true)).toBe("₹1,234.57"));

  it("never shows a missing value as zero", () => {
    for (const missing of [null, undefined, "", "abc"]) expect(rupees(missing)).toBe("—");
  });
});

it("shows ratios and shares", () => {
  expect(times("1.0833")).toBe("1.08x");
  expect(percent("0.286")).toBe("28.6%");
  expect(times(null)).toBe("—");
});

it("adds amounts exactly, in paise", () => {
  expect(fromPaise(paise("0.10") + paise("0.20"))).toBe("0.30");
  expect(fromPaise(paise("100") - paise("250.5"))).toBe("-150.50");
});
