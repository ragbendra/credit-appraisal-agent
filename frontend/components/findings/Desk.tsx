"use client";

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Reveal } from "@/components/Reveal";
import type { FindingsView } from "@/lib/findings";
import { ease, timing } from "@/lib/motion";
import { AskPolicy } from "./AskPolicy";
import { DebitTimelines } from "./DebitTimeline";
import { EvidenceSheet } from "./EvidenceSheet";
import type { Link } from "./links";
import { MoneyTrail } from "./MoneyTrail";
import { RatioTable } from "./RatioTable";
import { SalesComparison } from "./SalesComparison";
import { type Dismiss, Verdict } from "./Verdict";

const MOST_LINES = 3; // more than this would be a tangle; every row is still marked

interface Trace {
  from: Element;
  rows: string[];
  count: number; // so that each choice draws its lines afresh
}

/** A curve from the chosen number to the left edge of each row that supports it. */
function lines(desk: HTMLElement, { from, rows }: Trace): string[] {
  if (!from.isConnected) return [];
  const box = desk.getBoundingClientRect();
  const start = from.getBoundingClientRect();
  const x1 = start.right - box.left;
  const y1 = start.top + start.height / 2 - box.top;
  const found = [...desk.querySelectorAll("[data-row]")].filter((row) =>
    rows.includes(row.getAttribute("data-row") ?? ""),
  );
  return found.slice(0, MOST_LINES).map((row) => {
    const end = row.getBoundingClientRect();
    const x2 = end.left - box.left;
    const y2 = end.top + end.height / 2 - box.top;
    const middle = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${middle} ${y1}, ${middle} ${y2}, ${x2} ${y2}`;
  });
}

function Unavailable({ title }: { title: string }) {
  return (
    <section className="flex flex-col gap-gutter-xs pb-gutter-lg border-b border-rule">
      <h2 className="font-headline text-headline-md text-ink-navy">{title}</h2>
      <p className="font-body text-body-sm text-ink-muted">
        ○ Not calculated: a required bank month, row or figure is missing.
      </p>
    </section>
  );
}

export function Desk({
  view,
  onDismiss,
  locked,
}: {
  view: FindingsView;
  onDismiss: Dismiss;
  locked: string | null;
}) {
  const desk = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const [trace, setTrace] = useState<Trace | null>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const clear = useCallback(() => setTrace(null), []);

  // Choosing the same number again takes the lines away.
  const link: Link = useCallback((from, rows) => {
    setPaths([]);
    setTrace((old) => (old?.from === from ? null : { from, rows, count: (old?.count ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    const escape = (e: KeyboardEvent) => e.key === "Escape" && clear();
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [clear]);

  // Measured after the rows are on the page, and again if the sheets change size.
  useEffect(() => {
    const node = desk.current;
    if (!node || !trace) return;
    const draw = () => setPaths(lines(node, trace));
    const frame = requestAnimationFrame(draw);
    const sizes = new ResizeObserver(draw);
    sizes.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
    };
  }, [trace]);

  return (
    <div
      ref={desk}
      className="relative max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start"
    >
      <article className="lg:col-span-7 bg-paper border border-rule paper-sheet p-gutter-xl flex flex-col gap-section">
        <Verdict
          verdict={view.verdict}
          reasons={view.reasons}
          onLink={link}
          onDismiss={onDismiss}
          locked={locked}
        />
        <Reveal id="findings-reveal-trail">
          {view.trail ? (
            <MoneyTrail trail={view.trail} onLink={link} />
          ) : (
            <Unavailable title="Money trail" />
          )}
        </Reveal>
        <Reveal id="findings-reveal-sales">
          {view.sales ? (
            <SalesComparison sales={view.sales} />
          ) : (
            <Unavailable title="Sales comparison: GST, accounts & bank" />
          )}
        </Reveal>
        <Reveal id="findings-reveal-timeline">
          <DebitTimelines timelines={view.timelines} onLink={link} />
        </Reveal>
        <Reveal id="findings-reveal-ratios">
          <RatioTable ratios={view.ratios} onLink={link} />
        </Reveal>
        <Reveal id="findings-reveal-policy">
          <AskPolicy />
        </Reveal>
      </article>
      <EvidenceSheet statement={view.statement} linked={trace?.rows ?? []} onFilter={clear} />

      <svg
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {trace &&
          paths.map((path, index) => (
            <motion.path
              key={`${trace.count}-${index}`}
              d={path}
              fill="none"
              stroke="#C8312B"
              strokeWidth="1.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: still ? 0 : timing.highlight, ease }}
            />
          ))}
      </svg>
    </div>
  );
}
