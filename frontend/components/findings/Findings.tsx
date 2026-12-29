"use client";

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Reveal } from "@/components/Reveal";
import { ease, timing } from "@/lib/motion";
import { DebitTimeline } from "./DebitTimeline";
import { EvidenceSheet } from "./EvidenceSheet";
import type { Link } from "./links";
import { MoneyTrail } from "./MoneyTrail";
import { RatioTable } from "./RatioTable";
import { SalesComparison } from "./SalesComparison";
import { Verdict } from "./Verdict";

interface Trace {
  rows: string[];
  paths: string[];
}

const NONE: Trace = { rows: [], paths: [] };

export function Findings() {
  const desk = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const [trace, setTrace] = useState<Trace>(NONE);
  const clear = useCallback(() => setTrace(NONE), []);

  /** A line from the chosen number to the edge of each row that supports it. */
  const link: Link = useCallback((from, rows) => {
    const box = desk.current?.getBoundingClientRect();
    if (!box) return;
    const start = from.getBoundingClientRect();
    const x1 = start.right - box.left;
    const y1 = start.top + start.height / 2 - box.top;
    const paths = rows.flatMap((id) => {
      const row = desk.current?.querySelector(`[data-row="${id}"]`);
      if (!row) return [];
      const end = row.getBoundingClientRect();
      const x2 = end.left - box.left;
      const y2 = end.top + end.height / 2 - box.top;
      const middle = (x1 + x2) / 2;
      return [`M ${x1} ${y1} C ${middle} ${y1}, ${middle} ${y2}, ${x2} ${y2}`];
    });
    // Choosing the same number again takes the line away.
    setTrace((old) => (old.paths.join() === paths.join() ? NONE : { rows, paths }));
  }, []);

  useEffect(() => {
    const escape = (e: KeyboardEvent) => e.key === "Escape" && clear();
    window.addEventListener("keydown", escape);
    // The lines are measured once, so drop them when the sheets change size.
    const sizes = new ResizeObserver(clear);
    if (desk.current) sizes.observe(desk.current);
    return () => {
      window.removeEventListener("keydown", escape);
      sizes.disconnect();
    };
  }, [clear]);

  return (
    <div
      ref={desk}
      className="relative max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start"
    >
      <article className="lg:col-span-7 bg-paper border border-rule paper-sheet p-gutter-xl flex flex-col gap-section">
        <Verdict onLink={link} />
        <Reveal id="findings-reveal-trail">
          <MoneyTrail onLink={link} />
        </Reveal>
        <Reveal id="findings-reveal-sales">
          <SalesComparison />
        </Reveal>
        <Reveal id="findings-reveal-timeline">
          <DebitTimeline onLink={link} />
        </Reveal>
        <Reveal id="findings-reveal-ratios">
          <RatioTable onLink={link} />
        </Reveal>
      </article>
      <EvidenceSheet linked={trace.rows} onFilter={clear} />

      <svg
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {trace.paths.map((path) => (
          <motion.path
            key={path}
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
