import type { Tone } from "@/lib/findings";

const RED = "bg-red-pencil-tint text-red-pencil border-red-pencil";
const PLAIN = "bg-rule-soft text-ink-navy border-ink-navy";

/** The margin marks. The words say the same as the colours. */
export const MARKS: Record<Tone, { text: string; className: string }> = {
  pass: { text: "✓ PASS", className: "bg-stamp-green-tint text-stamp-green border-stamp-green" },
  refer: { text: "! REVIEW", className: RED },
  outside: { text: "✕ OUTSIDE", className: RED },
  unknown: { text: "○ NOT ASSESSED", className: PLAIN },
  none: { text: "NO RULE", className: "bg-paper text-ink-muted border-rule" },
};
