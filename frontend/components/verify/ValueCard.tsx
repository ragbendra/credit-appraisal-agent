"use client";

import { AnimatePresence, motion } from "motion/react";
import { type KeyboardEvent, type Ref, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { DEMO } from "@/lib/demo";
import { ease, timing } from "@/lib/motion";
import type { QueueCard } from "@/lib/verify";

const TAG = {
  red: "text-red-pencil",
  green: "text-stamp-green",
  ink: "text-ink-navy",
};
const LABEL = "font-label text-label-sm uppercase text-ink-muted";
const INPUT =
  "w-full border border-ink-navy bg-paper px-gutter-sm py-gutter-xs font-body text-body-sm text-ink-navy rounded-none focus:outline-none focus:ring-1 focus:ring-ink-navy";

export type Change = {
  action: "confirm" | "correct";
  value?: string;
  reason?: string;
};

/** A note or form that opens and closes. */
function Panel({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: timing.dialog, ease }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ValueCard({
  card,
  selected,
  locked,
  saving,
  ref,
  onSelect,
  onStep,
  onSave,
  onResize,
}: {
  card: QueueCard;
  selected: boolean;
  /** The case can no longer be changed. */
  locked: boolean;
  /** Some card is being saved. */
  saving: boolean;
  ref: Ref<HTMLDivElement>;
  onSelect: () => void;
  /** Move to the card above (-1) or below (1). */
  onStep: (by: number) => void;
  /** Resolves to an error message, or null when saved. */
  onSave: (change: Change) => Promise<string | null>;
  onResize: () => void;
}) {
  const { value } = card;
  const [panel, setPanel] = useState<"correct" | "unreadable" | null>(null);
  const [entry, setEntry] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const save = useRef<HTMLButtonElement>(null);
  const editing = panel === "correct";

  function open(next: typeof panel) {
    onSelect();
    setError("");
    setPanel(next);
    if (next === "correct") {
      setEntry(value.value ?? "");
      setReason("");
    }
  }

  async function send(change: Change) {
    onSelect();
    setError("");
    const failure = await onSave(change);
    if (failure) setError(failure);
    else setPanel(null);
  }

  function submit() {
    if (!entry.trim() || !reason.trim()) {
      setError("Both new value and reason are required.");
      return;
    }
    return send({
      action: "correct",
      value: entry.trim(),
      reason: reason.trim(),
    });
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && panel) {
      setPanel(null);
      setError("");
      event.currentTarget.focus();
    } else if (event.target === event.currentTarget) {
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      onStep(step);
    }
  }

  const enter = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    save.current?.click();
  };

  return (
    <motion.div
      ref={ref}
      tabIndex={0}
      role="group"
      aria-label={card.badge}
      aria-current={selected}
      onClick={onSelect}
      onFocus={onSelect}
      onKeyDown={keys}
      whileHover={{ x: selected ? 0 : -2 }}
      transition={{ duration: timing.press }}
      onAnimationComplete={onResize}
      className={`bg-paper p-gutter-md flex flex-col gap-gutter-sm cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-navy ${
        // The padding takes up the thinner border, so selecting moves nothing.
        selected ? "border-2 border-ink-navy" : "border border-rule m-px hover:border-ink-navy"
      }`}
    >
      <div className="flex items-center justify-between gap-gutter-sm">
        <span
          className={`font-label text-label-sm uppercase ${
            selected
              ? "text-ink-navy bg-highlighter px-gutter-xs border border-ink-navy"
              : "text-ink-muted"
          }`}
        >
          {selected && "SELECTED · "}
          {card.badge}
        </span>
        <motion.span
          key={card.tag}
          className={`font-label text-label-sm uppercase ${TAG[card.tone]}`}
          initial={card.open ? false : { opacity: 0, scale: 1.4 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: timing.stamp, ease }}
        >
          {card.tag}
        </motion.span>
      </div>

      <div className="grid grid-cols-2 gap-gutter-sm border-y border-rule py-gutter-sm">
        <div className="min-w-0 break-words">
          <span className={`${LABEL} block`}>Text as printed</span>
          <span className="font-title text-title-md text-ink-navy tabular-nums">
            {card.printed}
          </span>
        </div>
        <div className="min-w-0 break-words">
          <span className={`${LABEL} block`}>
            {value.type === "money" || value.type === "number" ? "Converted number" : "Read as"}
          </span>
          <div className="flex flex-wrap items-baseline gap-gutter-xs">
            {card.before !== null && (
              <span className="font-body text-body-sm text-ink-muted line-through tabular-nums">
                {card.before}
              </span>
            )}
            <span className="font-title text-title-md text-ink-navy tabular-nums">
              {card.converted}
            </span>
          </div>
        </div>
      </div>

      {card.open && value.reason && (
        <p className="font-body text-body-sm text-ink-muted text-pretty">
          <strong className="text-ink-navy font-semibold">Why doubted:</strong> {value.reason}
        </p>
      )}

      <Panel open={value.status === "corrected" && !editing}>
        <div className="border-l-4 border-ink-navy bg-rule-soft p-gutter-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm uppercase text-ink-navy font-semibold">
            ✎ Corrected
          </span>
          <p className="font-body text-body-sm text-ink-navy text-pretty">
            {value.correction_reason}
          </p>
        </div>
      </Panel>

      <Panel open={editing}>
        <div className="border-t border-ink-navy pt-gutter-sm flex flex-col gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className={LABEL}>New value{value.type === "date" && " (YYYY-MM-DD)"}</span>
            <input
              autoFocus
              type={value.type === "date" ? "date" : "text"}
              className={`${INPUT} tabular-nums`}
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              onKeyDown={enter}
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className={LABEL}>
              Reason <span className="text-red-pencil">*</span>
            </span>
            <input
              type="text"
              className={INPUT}
              maxLength={500}
              placeholder="Explain why this value is being corrected"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              onKeyDown={enter}
            />
          </label>
          <div className="flex items-center justify-end gap-gutter-xs">
            <Button disabled={saving} onClick={() => open(null)}>
              Cancel
            </Button>
            <Button ref={save} variant="primary" disabled={saving} onClick={submit}>
              Save correction
            </Button>
          </div>
        </div>
      </Panel>

      <Panel open={panel === "unreadable"}>
        <p
          className="border-l-4 border-red-pencil bg-red-pencil-tint p-gutter-sm small"
          role="status"
        >
          Nothing is changed. The value stays in doubt, and the case result stays “insufficient
          information” until it is confirmed or corrected.
        </p>
      </Panel>

      {error && (
        <p className="font-label text-label-sm text-red-pencil" role="alert">
          ! {error}
        </p>
      )}

      {!editing && !locked && (
        <div className="grid grid-cols-3 gap-gutter-xs pt-gutter-xs">
          <Button
            variant="confirm"
            disabled={DEMO || saving || !card.open || value.value === null}
            title={value.value === null ? "There is no value to confirm. Correct it." : undefined}
            onClick={() => send({ action: "confirm" })}
          >
            ✓ Confirm
          </Button>
          <Button disabled={DEMO || saving} onClick={() => open("correct")}>
            ✎ Correct
          </Button>
          <Button
            variant="warn"
            disabled={DEMO || saving || !card.open}
            aria-expanded={panel === "unreadable"}
            onClick={() => open(panel === "unreadable" ? null : "unreadable")}
          >
            ? Unreadable
          </Button>
        </div>
      )}
    </motion.div>
  );
}
