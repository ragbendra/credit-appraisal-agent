"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/Button";
import { Stamp } from "@/components/Stamp";
import { ease, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import { flags, verdict } from "@/lib/sample/findings";
import type { Link } from "./links";

export function Verdict({ onLink }: { onLink: Link }) {
  const [first, done] = useFirstTime("findings-flags");
  return (
    <section
      aria-labelledby="verdict-heading"
      className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-center pb-gutter-lg border-b-2 border-ink-navy"
    >
      <div className="md:col-span-5 flex flex-col items-start justify-center py-gutter-sm">
        <Stamp id="findings-stamp" {...verdict} />
      </div>
      <div className="md:col-span-7 flex flex-col gap-gutter-sm">
        <h2 id="verdict-heading" className="font-headline text-headline-md text-ink-navy">
          {verdict.reasonsTitle}
        </h2>
        <ol className="flex flex-col border-t border-rule">
          {flags.map((flag, index) => (
            <motion.li
              key={flag.id}
              className="py-gutter-sm border-b border-rule-soft flex flex-col gap-gutter-xs"
              initial={first ? { opacity: 0, x: 16 } : false}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: timing.reveal,
                ease,
                delay: timing.stamp + index * timing.stagger * 2,
              }}
              onAnimationComplete={done}
            >
              <Flag flag={flag} number={index + 1} onLink={onLink} />
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Flag({
  flag,
  number,
  onLink,
}: {
  flag: (typeof flags)[number];
  number: number;
  onLink: Link;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [missing, setMissing] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const label = String(number).padStart(2, "0");
  const still = useReducedMotion();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!input.trim()) return setMissing(true);
    setReason(input.trim());
    setOpen(false);
  }

  return (
    <>
      <div className="flex items-baseline justify-between gap-gutter-sm">
        {/* Choosing a reason shows its rows on the evidence sheet. */}
        <motion.div
          role="button"
          tabIndex={0}
          className="flex items-baseline gap-gutter-sm cursor-pointer"
          whileHover={{ x: 3 }}
          transition={{ duration: timing.press }}
          onClick={(e) => onLink(e.currentTarget, flag.evidence)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            onLink(e.currentTarget, flag.evidence);
          }}
        >
          <span className="font-label text-label-md text-red-pencil tabular-nums shrink-0">
            {label}
          </span>
          <p
            className={`font-body text-body-md tabular-nums text-pretty transition-colors ${reason ? "line-through text-ink-muted" : "text-ink-navy"}`}
          >
            <strong className="font-semibold">{flag.title}</strong> — {flag.detail}
          </p>
        </motion.div>
        {reason && (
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
        <p className="font-body text-body-sm text-ink-muted text-pretty">
          <strong className="font-label text-label-sm uppercase text-ink-navy">Rule:</strong>{" "}
          {flag.rule}
        </p>
        <p className="font-body text-body-sm text-ink-muted text-pretty">
          <strong className="font-label text-label-sm uppercase text-ink-navy">
            Ask borrower:
          </strong>{" "}
          {flag.question}
        </p>
        {reason && (
          <motion.p
            className="font-body text-body-sm text-ink-navy bg-rule-soft border-l-2 border-ink-navy px-gutter-sm py-gutter-xs"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
          >
            Dismissed by officer: {reason}
          </motion.p>
        )}
        {!reason && (
          <div className="flex items-center gap-gutter-xs pt-gutter-xs">
            <Button
              onClick={() => {
                setOpen(true);
                setMissing(false);
              }}
            >
              Dismiss with reason
            </Button>
          </div>
        )}
        <AnimatePresence initial={false}>
          {open && (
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
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    setMissing(false);
                  }}
                  className="w-full border border-ink-navy bg-paper px-gutter-sm py-gutter-xs font-body text-body-sm text-ink-navy rounded-none focus:outline-none focus:ring-1 focus:ring-ink-navy"
                  placeholder={`Required reason for dismissing flag ${label}`}
                  aria-invalid={missing}
                />
                {missing && (
                  <motion.p
                    className="font-label text-label-sm text-red-pencil"
                    role="alert"
                    initial={{ x: 0 }}
                    animate={{ x: [0, -6, 6, -3, 0] }}
                  >
                    ! Reason is required to dismiss.
                  </motion.p>
                )}
                <div className="flex items-center justify-end gap-gutter-xs">
                  <Button onClick={() => setOpen(false)}>Cancel</Button>
                  <Button type="submit" variant="primary">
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
