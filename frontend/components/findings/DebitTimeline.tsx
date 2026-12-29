"use client";

import { motion } from "motion/react";
import type { FindingsView } from "@/lib/findings";
import { timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import type { Link } from "./links";

type Timeline = FindingsView["timelines"][number];

export function DebitTimelines({ timelines, onLink }: { timelines: Timeline[]; onLink: Link }) {
  return (
    <section
      aria-labelledby="timeline-heading"
      className="flex flex-col gap-gutter-md pb-gutter-lg border-b border-rule"
    >
      <h2 id="timeline-heading" className="font-headline text-headline-md text-ink-navy">
        12-month recurring debit timeline
      </h2>
      {timelines.length === 0 && (
        <p className="font-body text-body-sm text-ink-muted">
          No regular lender debit outside the loan list was found.
        </p>
      )}
      {timelines.map((timeline) => (
        <Strip key={timeline.key} timeline={timeline} onLink={onLink} />
      ))}
    </section>
  );
}

function Strip({ timeline, onLink }: { timeline: Timeline; onLink: Link }) {
  const [first, done] = useFirstTime(`findings-timeline-${timeline.key}`);
  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <p className="font-body text-body-sm text-ink-muted tabular-nums">{timeline.subtitle}</p>
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 bg-red-pencil-tint text-red-pencil border border-red-pencil rounded-none">
          <span className="font-label text-label-sm uppercase tracking-wider tabular-nums">
            {timeline.badge}
          </span>
        </span>
      </div>

      <div className="border border-rule bg-paper overflow-x-auto">
        <motion.div
          className="grid grid-cols-12 min-w-[620px] relative"
          initial={first ? "hidden" : false}
          whileInView="shown"
          viewport={{ once: true, amount: 0.8 }}
          transition={{ staggerChildren: timing.debitMark }}
          onAnimationComplete={done}
        >
          {timeline.months.map((month, index) => {
            const row = month.row;
            return (
              <motion.div
                key={month.name}
                className={`p-gutter-xs flex flex-col items-center gap-gutter-xs text-center ${index < 11 ? "border-r border-rule" : ""} ${row ? "bg-red-pencil-tint cursor-pointer" : ""}`}
                variants={{ hidden: {}, shown: {} }}
                whileHover={{ y: -3 }}
                whileTap={row ? { scale: 0.95 } : undefined}
                role={row ? "button" : undefined}
                tabIndex={row ? 0 : undefined}
                aria-label={row ? `${month.name}, ${month.title}: show the row` : undefined}
                onClick={(e) => row && onLink(e.currentTarget, [row])}
                onKeyDown={(e) => {
                  if (!row || (e.key !== "Enter" && e.key !== " ")) return;
                  e.preventDefault();
                  onLink(e.currentTarget, [row]);
                }}
              >
                <span
                  className={`font-label text-label-sm uppercase ${row ? "text-ink-navy" : "text-ink-muted"}`}
                >
                  {month.name.toUpperCase()}
                </span>
                <motion.span
                  className={`w-3 h-3 inline-block ${row ? "bg-red-pencil" : "border border-rule"}`}
                  title={month.title}
                  variants={{ hidden: { scale: 0 }, shown: { scale: [0, 1.5, 1] } }}
                />
                <motion.span
                  className="font-body text-label-sm text-red-pencil font-semibold tabular-nums"
                  variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
                >
                  {month.amount ?? "—"}
                </motion.span>
              </motion.div>
            );
          })}
        </motion.div>
        <div className="border-t border-rule px-gutter-sm py-gutter-xs bg-rule-soft flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-label text-label-sm text-ink-muted tabular-nums">
            {timeline.total}
          </span>
          <span className="font-label text-label-sm text-red-pencil uppercase">
            {timeline.warning}
          </span>
        </div>
      </div>
    </div>
  );
}
