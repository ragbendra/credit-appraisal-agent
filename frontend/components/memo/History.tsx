"use client";

import { motion } from "motion/react";
import { ErrorState, Skeleton } from "@/components/States";
import { history } from "@/lib/memo";
import { ease, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import type { AuditEvent } from "@/lib/types";
import { SheetHead } from "./SheetHead";

export function History({
  events,
  problem,
  onRetry,
}: {
  events?: AuditEvent[];
  problem?: string;
  onRetry: () => unknown;
}) {
  const [first, done] = useFirstTime("memo-history");
  const lines = events && history(events);
  return (
    <section
      className="bg-paper border border-rule paper-sheet p-gutter-lg flex flex-col gap-gutter-md"
      aria-labelledby="history-heading"
    >
      <SheetHead id="history-heading" eyebrow="AUDIT TRAIL" title="Case history">
        {lines && (
          <span className="font-label text-label-sm uppercase text-ink-muted tabular-nums">
            {lines.length} events
          </span>
        )}
      </SheetHead>
      {!lines ? (
        problem ? (
          <ErrorState message={problem} onRetry={onRetry} />
        ) : (
          <Skeleton width="100%" height={140} />
        )
      ) : (
        <ul className="flex flex-col border-t border-rule">
          {lines.map((line, index) => (
            <motion.li
              key={line.id}
              className="py-gutter-sm border-b border-rule-soft flex items-baseline justify-between gap-gutter-sm"
              initial={first ? { opacity: 0, y: 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(index, 10) * timing.stagger, ease }}
              whileHover={{ x: 3 }}
              onAnimationComplete={done}
            >
              <span className="font-body text-body-sm text-ink-navy">{line.text}</span>
              <span className="font-label text-label-sm text-ink-muted tabular-nums shrink-0">
                {line.time}
              </span>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  );
}
