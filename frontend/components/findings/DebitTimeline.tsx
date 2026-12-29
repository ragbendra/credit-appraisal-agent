"use client";

import { motion } from "motion/react";
import { timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import { timeline } from "@/lib/sample/findings";
import type { Link } from "./links";

export function DebitTimeline({ onLink }: { onLink: Link }) {
  const [first, done] = useFirstTime("findings-timeline");
  return (
    <section
      aria-labelledby="timeline-heading"
      className="flex flex-col gap-gutter-md pb-gutter-lg border-b border-rule"
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <h2 id="timeline-heading" className="font-headline text-headline-md text-ink-navy">
            {timeline.title}
          </h2>
          <p className="font-body text-body-sm text-ink-muted tabular-nums">{timeline.subtitle}</p>
        </div>
        <span
          role="status"
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 bg-red-pencil-tint text-red-pencil border border-red-pencil rounded-none"
        >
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
            const row = timeline.inStatement[month];
            return (
              <motion.div
                key={month}
                className={`p-gutter-xs flex flex-col items-center gap-gutter-xs text-center ${index < 11 ? "border-r border-rule" : ""} ${row ? "bg-red-pencil-tint cursor-pointer" : ""}`}
                variants={{ hidden: {}, shown: {} }}
                whileHover={{ y: -3 }}
                whileTap={row ? { scale: 0.95 } : undefined}
                role={row ? "button" : undefined}
                tabIndex={row ? 0 : undefined}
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
                  {month.toUpperCase()}
                </span>
                <motion.span
                  className="w-3 h-3 bg-red-pencil inline-block"
                  title={`05 ${month}: ${timeline.debit}${row ? " (in statement)" : ""}`}
                  variants={{ hidden: { scale: 0 }, shown: { scale: [0, 1.5, 1] } }}
                />
                <motion.span
                  className="font-body text-label-sm text-red-pencil font-semibold tabular-nums"
                  variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
                >
                  {timeline.amount}
                </motion.span>
              </motion.div>
            );
          })}
        </motion.div>
        <div className="border-t border-rule px-gutter-sm py-gutter-xs bg-rule-soft flex items-center justify-between">
          <span className="font-label text-label-sm text-ink-muted tabular-nums">
            {timeline.total}
          </span>
          <span className="font-label text-label-sm text-red-pencil uppercase">
            {timeline.warning}
          </span>
        </div>
      </div>
    </section>
  );
}
