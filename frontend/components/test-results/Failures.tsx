"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/Button";
import { ease, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import type { TestResults } from "@/lib/testResults";

const MOST = 20;
const ITEM = "py-gutter-md border-b border-rule flex items-center justify-between gap-gutter-md";
const TAG =
  "font-label text-label-sm uppercase text-ink-muted tabular-nums border border-rule px-gutter-sm py-0.5";

export function Failures({ data }: { data: TestResults }) {
  const [all, setAll] = useState(false);
  const [first, done] = useFirstTime("test-failures");
  const { run, failures } = data;
  const shown = all ? failures : failures.slice(0, MOST);
  const note = !run
    ? "No test run recorded yet. Run python -m eval.run, then python -m eval.publish, to fill in failed case IDs, expected results and what was observed."
    : failures.length
      ? "Every failure from the latest run is listed here."
      : "No failures in the latest run.";
  return (
    <aside
      className="lg:col-span-5 bg-paper border border-rule paper-sheet p-gutter-lg flex flex-col gap-gutter-md"
      aria-labelledby="failures-heading"
    >
      <div className="border-b-2 border-ink-navy pb-gutter-sm flex items-center justify-between gap-gutter-sm">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted block">
            REGRESSION LOG
          </span>
          <h2 id="failures-heading" className="font-headline text-headline-md text-ink-navy">
            Failed cases
          </h2>
        </div>
        <span className="inline-flex items-center px-gutter-sm py-0.5 bg-rule-soft text-ink-navy border border-rule font-label text-label-sm uppercase tabular-nums">
          {run ? failures.length : "--"} FAILED
        </span>
      </div>
      <div className="border-l-4 border-ink-navy bg-rule-soft p-gutter-md">
        <p className="font-body text-body-sm text-ink-navy text-pretty">{note}</p>
      </div>
      {(!run || shown.length > 0) && (
        <ul className="flex flex-col border-t border-rule">
          {!run
            ? [0, 1, 2].map((n) => (
                <li key={n} className={ITEM}>
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-title text-title-md text-ink-navy">Case --</span>
                    <span className="font-body text-body-sm text-ink-muted">
                      Expected: -- · Observed: --
                    </span>
                  </div>
                  <span className={TAG}>--</span>
                </li>
              ))
            : shown.map((failure, index) => (
                <motion.li
                  key={index}
                  className={ITEM}
                  initial={first ? { opacity: 0, x: 12 } : false}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(index, 10) * timing.stagger, ease }}
                  whileHover={{ x: 3 }}
                  onAnimationComplete={done}
                >
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span className="font-title text-title-md text-ink-navy tabular-nums">
                      {failure.title}
                    </span>
                    <span className="font-body text-body-sm text-ink-muted tabular-nums break-words">
                      Expected: {failure.expected} · Observed: {failure.got}
                    </span>
                  </div>
                  <span className={`${TAG} shrink-0 max-w-[45%] break-words`}>{failure.tag}</span>
                </motion.li>
              ))}
        </ul>
      )}
      {failures.length > MOST && (
        <Button className="self-start" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${failures.length}`}
        </Button>
      )}
    </aside>
  );
}
