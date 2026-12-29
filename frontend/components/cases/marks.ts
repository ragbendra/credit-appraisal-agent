import type { Margin } from "@/lib/cases";

export const TONES: Record<Margin["tone"], { mark: string; stamp: string }> = {
  red: {
    mark: "bg-red-pencil-tint text-red-pencil border-red-pencil",
    stamp: "border-red-pencil text-red-pencil",
  },
  green: {
    mark: "bg-stamp-green-tint text-stamp-green border-stamp-green",
    stamp: "border-stamp-green text-stamp-green",
  },
  ink: {
    mark: "bg-rule-soft text-ink-navy border-ink-navy",
    stamp: "border-ink-navy text-ink-navy",
  },
};
