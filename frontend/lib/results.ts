import type { Result } from "./types";

/** How each of the five system results is shown. */
export const RESULTS: Record<Result, { text: string; tone: "pass" | "refer" | "review" }> = {
  WITHIN_POLICY: { text: "Within policy", tone: "pass" },
  REFER: { text: "Refer", tone: "refer" },
  OUTSIDE_POLICY: { text: "Outside policy", tone: "refer" },
  INSUFFICIENT_INFORMATION: { text: "Insufficient information", tone: "review" },
  ERROR: { text: "Error", tone: "review" },
};
