"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/Button";
import { DEMO, DEMO_NOTE } from "@/lib/demo";
import { ease, press, timing } from "@/lib/motion";
import type { CaseDetail } from "@/lib/types";

const MotionLink = motion.create(Link);

const STEPS = [
  ["queued", "Waiting for the worker"],
  ["reading", "Reading the documents"],
  ["sorting", "Sorting the bank transactions"],
  ["assessed", "Applying the policy"],
  ["memo", "Writing the draft memo"],
] as const;

/** Where the pipeline is. It only ever shows what the backend reports. */
function Progress({ step }: { step: string | null }) {
  const at = Math.max(
    0,
    STEPS.findIndex(([key]) => key === step),
  );
  return (
    <ol className="grid grid-cols-5 gap-gutter-xs" aria-label="Processing steps">
      {STEPS.map(([key, text], index) => (
        <li key={key} className="flex flex-col gap-gutter-xs" aria-current={index === at}>
          <span className="block h-1.5 bg-rule overflow-hidden">
            {index <= at && (
              <motion.span
                className="block h-full w-full origin-left bg-ink-navy"
                initial={{ scaleX: 0 }}
                animate={index < at ? { scaleX: 1 } : { scaleX: [0.15, 0.9, 0.15] }}
                transition={
                  index < at
                    ? { duration: timing.reveal, ease }
                    : { duration: 1.6, repeat: Infinity, ease: "easeInOut" }
                }
              />
            )}
          </span>
          <span
            className={`font-label text-label-sm uppercase ${index === at ? "text-ink-navy" : "text-ink-muted"}`}
          >
            {index < at ? "✓ " : ""}
            {text}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The button that sends the case to the worker, and what happens next. */
export function Process({ data, onRun }: { data: CaseDetail; onRun: () => Promise<unknown> }) {
  const [problem, setProblem] = useState<string | null>(null);
  const working = data.status === "queued" || data.status === "running";
  const done = data.status === "review" || data.status === "closed";

  async function run() {
    setProblem(null);
    try {
      await onRun();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "It could not be started.");
    }
  }

  return (
    <section
      aria-label="Processing"
      className="flex flex-col gap-gutter-md border-t border-rule pt-gutter-lg"
    >
      {working && (
        <div role="status">
          <Progress step={data.step} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-gutter-sm">
        {data.status !== "closed" && (
          <Button
            size="md"
            variant={done ? "secondary" : "primary"}
            disabled={DEMO || working || data.documents.length === 0}
            onClick={run}
          >
            {done || data.status === "error" ? "Process again" : "Process case"}
          </Button>
        )}
        {done && (
          <MotionLink
            href={`/cases/${data.id}/findings`}
            className="bg-ink-navy text-paper border border-ink-navy px-gutter-md py-gutter-sm font-label text-label-md uppercase tracking-wider hover:bg-ink-muted"
            {...press}
          >
            Open Findings
          </MotionLink>
        )}
        <span className="font-body text-body-sm text-ink-muted">
          {DEMO && data.status !== "closed"
            ? DEMO_NOTE
            : data.status === "review"
              ? "Uploading or processing again clears your corrections and dismissals."
              : data.documents.length === 0
                ? "Upload a file first."
                : null}
        </span>
      </div>
      {problem && (
        <p role="alert" className="font-label text-label-sm text-red-pencil">
          ! {problem}
        </p>
      )}
    </section>
  );
}
