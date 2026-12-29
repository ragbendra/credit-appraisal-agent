"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type FormEvent, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { Stamp } from "@/components/Stamp";
import type { FindingsView, Reason } from "@/lib/findings";
import { ease, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import type { Link } from "./links";

/** Saves a dismissal. Rejects with a message to show. */
export type Dismiss = (flagKey: string, reason: string) => Promise<void>;

interface Props {
  verdict: FindingsView["verdict"];
  reasons: Reason[];
  onLink: Link;
  onDismiss: Dismiss;
  /** Why nothing can be dismissed now, or null when it can. */
  locked: string | null;
}

export function Verdict({ verdict, reasons, onLink, onDismiss, locked }: Props) {
  const [first, done] = useFirstTime("findings-flags");
  return (
    <section
      aria-labelledby="verdict-heading"
      className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-center pb-gutter-lg border-b-2 border-ink-navy"
    >
      <div className="md:col-span-5 flex flex-col items-start justify-center py-gutter-sm">
        <Stamp
          key={verdict.result}
          id={`findings-stamp-${verdict.result}`}
          result={verdict.result}
          heading={verdict.heading}
          note={verdict.note}
        />
      </div>
      <div className="md:col-span-7 flex flex-col gap-gutter-sm">
        <h2 id="verdict-heading" className="font-headline text-headline-md text-ink-navy">
          {verdict.title}
        </h2>
        <ol className="flex flex-col border-t border-rule">
          {reasons.map((reason, index) => (
            <motion.li
              key={reason.key}
              className="py-gutter-sm border-b border-rule-soft flex flex-col gap-gutter-xs"
              initial={first ? { opacity: 0, x: 16 } : false}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: timing.reveal,
                ease,
                delay: timing.stamp + Math.min(index, 8) * timing.stagger * 2,
              }}
              onAnimationComplete={done}
            >
              <Item
                item={reason}
                number={index + 1}
                onLink={onLink}
                onDismiss={onDismiss}
                locked={locked}
              />
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Item({
  item,
  number,
  onLink,
  onDismiss,
  locked,
}: {
  item: Reason;
  number: number;
  onLink: Link;
  onDismiss: Dismiss;
  locked: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);
  const label = String(number).padStart(2, "0");
  const still = useReducedMotion();
  const dismissed = item.dismissal !== null;
  const linked = item.evidence.length > 0;

  async function save() {
    if (busy.current || !item.flagKey) return;
    if (!input.trim()) return setProblem("Reason is required to dismiss.");
    busy.current = true;
    setProblem(null);
    try {
      await onDismiss(item.flagKey, input.trim());
      setOpen(false);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "It could not be saved.");
    } finally {
      busy.current = false;
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save();
  }

  return (
    <>
      <div className="flex items-baseline justify-between gap-gutter-sm">
        {/* Choosing a reason shows its rows on the evidence sheet. */}
        <motion.div
          role={linked ? "button" : undefined}
          tabIndex={linked ? 0 : undefined}
          className={`flex items-baseline gap-gutter-sm ${linked ? "cursor-pointer" : ""}`}
          whileHover={linked ? { x: 3 } : undefined}
          transition={{ duration: timing.press }}
          onClick={(e) => linked && onLink(e.currentTarget, item.evidence)}
          onKeyDown={(e) => {
            if (!linked || (e.key !== "Enter" && e.key !== " ")) return;
            e.preventDefault();
            onLink(e.currentTarget, item.evidence);
          }}
        >
          <span className="font-label text-label-md text-red-pencil tabular-nums shrink-0">
            {label}
          </span>
          <p
            className={`font-body text-body-md tabular-nums text-pretty transition-colors ${dismissed ? "line-through text-ink-muted" : "text-ink-navy"}`}
          >
            <strong className="font-semibold">{item.title}</strong> — {item.detail}
          </p>
        </motion.div>
        {dismissed && (
          <motion.span
            className="shrink-0 px-gutter-xs py-0.5 border border-ink-navy bg-rule-soft text-ink-navy font-label text-label-sm uppercase"
            initial={{ opacity: 0, scale: 1.4 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            DISMISSED
          </motion.span>
        )}
      </div>
      <div className="pl-6 flex flex-col gap-gutter-xs">
        {item.rule && (
          <p className="font-body text-body-sm text-ink-muted text-pretty">
            <strong className="font-label text-label-sm uppercase text-ink-navy">Rule:</strong>{" "}
            {item.rule}
          </p>
        )}
        {item.question && (
          <p className="font-body text-body-sm text-ink-muted text-pretty">
            <strong className="font-label text-label-sm uppercase text-ink-navy">
              Ask borrower:
            </strong>{" "}
            {item.question}
          </p>
        )}
        {dismissed && (
          <motion.p
            className="font-body text-body-sm text-ink-navy bg-rule-soft border-l-2 border-ink-navy px-gutter-sm py-gutter-xs"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
          >
            Dismissed: {item.dismissal}
          </motion.p>
        )}
        {item.flagKey && !dismissed && (
          <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
            <Button
              disabled={locked !== null}
              onClick={() => {
                setOpen(true);
                setProblem(null);
              }}
            >
              Dismiss with reason
            </Button>
            {locked && <span className="font-body text-body-sm text-ink-muted">{locked}</span>}
          </div>
        )}
        <AnimatePresence initial={false}>
          {open && !dismissed && (
            <motion.form
              className="overflow-hidden"
              noValidate
              onSubmit={submit}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: still ? 0 : timing.dialog, ease }}
            >
              <div className="flex flex-col gap-gutter-xs border-t border-rule pt-gutter-xs pb-1 px-px">
                <input
                  autoFocus
                  type="text"
                  maxLength={500}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    setProblem(null);
                  }}
                  className="w-full border border-ink-navy bg-paper px-gutter-sm py-gutter-xs font-body text-body-sm text-ink-navy rounded-none focus:outline-none focus:ring-1 focus:ring-ink-navy"
                  placeholder={`Required reason for dismissing flag ${label}`}
                  aria-invalid={problem !== null}
                />
                {problem && (
                  <motion.p
                    className="font-label text-label-sm text-red-pencil"
                    role="alert"
                    initial={{ x: 0 }}
                    animate={{ x: [0, -6, 6, -3, 0] }}
                  >
                    ! {problem}
                  </motion.p>
                )}
                <div className="flex items-center justify-end gap-gutter-xs">
                  <Button onClick={() => setOpen(false)}>Cancel</Button>
                  <Button variant="primary" onClick={save}>
                    Confirm dismiss
                  </Button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
