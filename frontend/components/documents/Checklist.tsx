"use client";

import { motion } from "motion/react";
import type { Item } from "@/lib/documents";
import { TONES } from "@/components/cases/marks";
import { ease, timing } from "@/lib/motion";

const MARK =
  "shrink-0 inline-flex items-center px-gutter-sm py-0.5 border font-label text-label-sm uppercase";

export function Checklist({
  items,
  missing,
  note,
}: {
  items: Item[];
  missing: number;
  note: string | null;
}) {
  return (
    <aside className="lg:col-span-5 bg-paper border border-rule paper-sheet p-gutter-lg flex flex-col gap-gutter-md">
      <div className="border-b-2 border-ink-navy pb-gutter-sm flex items-center justify-between gap-gutter-sm">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted block">
            FILE COMPLETENESS
          </span>
          <h2 className="font-headline text-headline-md text-ink-navy">
            Checklist of missing items
          </h2>
        </div>
        <motion.span
          key={missing}
          role="status"
          className={`${MARK} rounded-none tracking-wider tabular-nums ${TONES[missing ? "red" : "green"].mark}`}
          initial={{ scale: 1.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          {missing ? `✗ ${missing} MISSING` : "✓ COMPLETE"}
        </motion.span>
      </div>

      {note && (
        <motion.div
          key={note}
          className="border-l-4 border-red-pencil bg-red-pencil-tint p-gutter-md flex flex-col gap-gutter-xs"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: timing.reveal, ease }}
          whileHover={{ x: 3 }}
        >
          <span className="font-label text-label-sm uppercase tracking-wider text-red-pencil">
            ! MARGIN NOTE
          </span>
          <p className="font-body text-body-sm text-ink-navy text-pretty">{note}</p>
        </motion.div>
      )}

      <ul className="flex flex-col border-t border-rule">
        {items.map((item) => (
          // A received item moves down to join the others.
          <motion.li
            layout="position"
            key={item.key}
            className={`border-b flex justify-between gap-gutter-md ${item.missing ? "py-gutter-md border-rule items-start" : "py-gutter-sm border-rule-soft items-center"}`}
            whileHover={{ x: 3 }}
          >
            {item.missing ? (
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md text-ink-navy">{item.title}</span>
                <span className="font-body text-body-sm text-ink-muted tabular-nums">
                  {item.detail}
                </span>
              </div>
            ) : (
              <span className="font-body text-body-sm text-ink-muted">{item.title}</span>
            )}
            <motion.span
              key={String(item.missing)}
              className={`${MARK} ${TONES[item.missing ? "red" : "green"].mark}`}
              initial={{ scale: 1.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              {item.missing ? "✗ MISSING" : "✓ RECEIVED"}
            </motion.span>
          </motion.li>
        ))}
      </ul>
    </aside>
  );
}
