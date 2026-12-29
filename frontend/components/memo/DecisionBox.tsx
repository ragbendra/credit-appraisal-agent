"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/Button";
import { DECISIONS, when } from "@/lib/memo";
import { press } from "@/lib/motion";
import type { DecisionKind, Memo } from "@/lib/types";
import { SheetHead } from "./SheetHead";

const SELECTED: Record<DecisionKind, string> = {
  approve: "border-stamp-green bg-stamp-green-tint text-stamp-green",
  refer: "border-red-pencil bg-red-pencil-tint text-red-pencil",
  decline: "border-red-pencil bg-red-pencil-tint text-red-pencil",
};

/** The officer's own decision. Nothing is chosen for them. */
export function DecisionBox({
  recorded,
  locked,
  onDecide,
}: {
  recorded: Memo["decision"];
  /** Why nothing can be recorded now, or null. */
  locked: string | null;
  onDecide: (decision: DecisionKind, reason: string) => Promise<unknown>;
}) {
  const [choice, setChoice] = useState<DecisionKind | null>(null);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = recorded?.decision ?? choice;
  const off = locked !== null || recorded !== null;

  async function record() {
    setProblem(null);
    if (!chosen) return setProblem("Choose Approve, Refer or Decline.");
    if (!reason.trim()) return setProblem("Write the reason for the decision.");
    try {
      await onDecide(chosen, reason.trim());
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "It could not be recorded.");
    }
  }

  return (
    <section
      className="bg-paper border border-rule paper-sheet p-gutter-lg flex flex-col gap-gutter-md"
      aria-labelledby="decision-heading"
    >
      <SheetHead id="decision-heading" eyebrow="SIGN-OFF" title="Officer decision box">
        {recorded && (
          <span className="font-label text-label-sm uppercase text-ink-muted tabular-nums">
            {when(recorded.decided_at)}
          </span>
        )}
      </SheetHead>
      <fieldset className="grid grid-cols-3 gap-gutter-sm" disabled={off}>
        <legend className="sr-only">Officer decision</legend>
        {(Object.keys(DECISIONS) as DecisionKind[]).map((kind) => (
          <motion.label
            key={kind}
            className={`py-gutter-sm px-gutter-sm font-label text-label-md uppercase text-center has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink-navy ${
              chosen === kind
                ? `border-2 ${SELECTED[kind]}`
                : `border border-rule bg-paper text-ink-navy ${off ? "opacity-50" : "cursor-pointer hover:border-ink-navy"}`
            }`}
            {...(off ? {} : press)}
          >
            <input
              type="radio"
              name="decision"
              className="sr-only"
              checked={chosen === kind}
              onChange={() => setChoice(kind)}
            />
            {DECISIONS[kind].mark} {DECISIONS[kind].text}
          </motion.label>
        ))}
      </fieldset>
      <div className="flex flex-col gap-gutter-xs">
        <label
          htmlFor="decision-reason"
          className="font-label text-label-sm uppercase text-ink-muted"
        >
          Decision rationale &amp; conditions
        </label>
        <textarea
          id="decision-reason"
          rows={3}
          maxLength={500}
          className="w-full border border-ink-navy bg-paper p-gutter-sm font-body text-body-sm text-ink-navy rounded-none focus:outline-none focus:ring-1 focus:ring-ink-navy disabled:border-rule"
          value={recorded ? recorded.reason : reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={off}
        />
      </div>
      <Button variant="primary" size="md" className="w-full" disabled={off} onClick={record}>
        {recorded
          ? "Decision recorded"
          : `Record ${chosen ? `${DECISIONS[chosen].text} ` : ""}decision`}
      </Button>
      {problem && (
        <p role="alert" className="font-label text-label-sm text-red-pencil">
          ! {problem}
        </p>
      )}
      <p className="font-body text-body-sm text-ink-muted">
        {locked ??
          (recorded
            ? "The case is closed."
            : "Recording a decision closes the case. It cannot be undone.")}
      </p>
    </section>
  );
}
