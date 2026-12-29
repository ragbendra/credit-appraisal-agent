"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/Button";
import type { Citation, Evidence } from "@/lib/memo";
import { ease, timing } from "@/lib/motion";
import { SheetHead } from "./SheetHead";

const MOST = 6; // a total can rest on hundreds of bank rows

export function Sources({ chosen, items }: { chosen: Citation | null; items: Evidence[] }) {
  // Which citation the full list was asked for, so the next one starts short again.
  const [opened, setOpened] = useState<string | null>(null);
  const all = opened === chosen?.id;
  const shown = all ? items : items.slice(0, MOST);
  return (
    <section
      className="bg-paper border border-rule paper-sheet p-gutter-lg flex flex-col gap-gutter-md"
      aria-labelledby="sources-heading"
      aria-live="polite"
    >
      <SheetHead
        id="sources-heading"
        eyebrow="EVIDENCE CITATIONS"
        title="Sources for selected sentence"
      >
        {chosen && (
          <span className="px-gutter-sm py-0.5 bg-highlighter text-ink-navy border border-ink-navy font-label text-label-sm uppercase">
            {chosen.tag}
          </span>
        )}
      </SheetHead>
      {!chosen ? (
        <p className="font-body text-body-sm text-ink-muted">
          ○ Nothing in this memo has a source.
        </p>
      ) : (
        // A new key for each choice, so the quote and its sources slide in afresh.
        <motion.div
          key={chosen.id}
          className="flex flex-col gap-gutter-md"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: timing.dialog, ease }}
        >
          <div className="bg-highlighter p-gutter-sm border border-ink-navy">
            <p className="font-body text-body-sm text-ink-navy font-semibold text-pretty">
              “{chosen.quote}”
            </p>
          </div>
          <ul className="flex flex-col border-t border-rule">
            {shown.map((item, index) => (
              <motion.li
                key={item.key}
                className="py-gutter-sm border-b border-rule flex flex-col gap-gutter-xs"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index, MOST) * timing.stagger, ease }}
                whileHover={{ x: 3 }}
              >
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm uppercase text-ink-navy break-all">
                    {item.source}
                  </span>
                  <span className="font-label text-label-sm text-red-pencil tabular-nums">
                    {item.right}
                  </span>
                </div>
                {item.detail && (
                  <p className="font-body text-body-sm text-ink-muted tabular-nums">
                    {item.detail}
                  </p>
                )}
              </motion.li>
            ))}
          </ul>
          {items.length > MOST && (
            <Button className="self-start" onClick={() => setOpened(all ? null : chosen.id)}>
              {all ? "Show fewer" : `Show all ${items.length}`}
            </Button>
          )}
        </motion.div>
      )}
    </section>
  );
}
