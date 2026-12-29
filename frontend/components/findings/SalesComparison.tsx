"use client";

import { motion } from "motion/react";
import { CountUp } from "@/components/CountUp";
import type { FindingsView } from "@/lib/findings";
import { press } from "@/lib/motion";
import { MARKS } from "./marks";

type Sales = NonNullable<FindingsView["sales"]>;

export function SalesComparison({ sales }: { sales: Sales }) {
  const last = sales.figures.length - 1;
  return (
    <section
      aria-labelledby="sales-comparison-heading"
      className="flex flex-col gap-gutter-md pb-gutter-lg border-b border-rule"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm">
        <div>
          <h2
            id="sales-comparison-heading"
            className="font-headline text-headline-md text-ink-navy"
          >
            Sales comparison: GST, accounts &amp; bank
          </h2>
          <p className="font-body text-body-sm text-ink-muted tabular-nums">{sales.subtitle}</p>
        </div>
        <span
          className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 border font-label text-label-sm uppercase ${MARKS[sales.badge.tone].className}`}
        >
          {sales.badge.text}
        </span>
      </div>

      <div className="grid grid-cols-3 border border-ink-navy bg-paper">
        {sales.figures.map((figure, index) => {
          const marked = index === last;
          return (
            <motion.div
              key={figure.label}
              className={`p-gutter-md flex flex-col gap-gutter-xs ${marked ? "bg-highlighter" : "border-r border-rule"}`}
              whileHover={{ y: -3 }}
            >
              <span
                className={`font-label text-label-sm uppercase ${marked ? "text-ink-navy" : "text-ink-muted"}`}
              >
                {figure.label}
              </span>
              <span className="font-figure text-headline-md text-ink-navy tabular-nums">
                {figure.amount === null ? (
                  "—"
                ) : (
                  <CountUp id={`findings-sales-${index}`} amount={figure.amount} />
                )}
              </span>
              <span
                className={`font-body text-body-sm ${marked ? "text-ink-navy" : "text-ink-muted"}`}
              >
                {figure.note}
              </span>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 border border-rule bg-rule-soft">
        {sales.gaps.map((gap, index) => (
          <div
            key={gap.label}
            className={`px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm ${index === 0 ? "border-b sm:border-b-0 sm:border-r border-rule" : ""}`}
          >
            <div>
              <span className="font-label text-label-sm uppercase text-ink-muted block">
                {gap.label}
              </span>
              <span className="font-title text-title-md text-ink-navy tabular-nums">
                {gap.value}
              </span>
            </div>
            <motion.span
              className={`shrink-0 px-gutter-xs py-0.5 border font-label text-label-sm uppercase ${MARKS[gap.tone].className}`}
              {...press}
            >
              {MARKS[gap.tone].text}
            </motion.span>
          </div>
        ))}
      </div>
    </section>
  );
}
