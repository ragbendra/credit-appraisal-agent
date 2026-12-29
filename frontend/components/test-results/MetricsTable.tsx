"use client";

import { motion } from "motion/react";
import { ease, spring, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import type { Row, Status } from "@/lib/testResults";

const BADGES: Record<Status, [string, string]> = {
  pass: ["✓ Pass", "bg-stamp-green-tint text-stamp-green border-stamp-green"],
  fail: ["✗ Fail", "bg-red-pencil-tint text-red-pencil border-red-pencil"],
  none: ["--", "bg-rule-soft text-ink-muted border-rule"],
};

export const HEAD =
  "py-gutter-sm font-label text-label-md uppercase tracking-wider text-ink-muted font-medium";

export function MetricsTable({ id, columns, rows }: { id: string; columns: string; rows: Row[] }) {
  const [first, done] = useFirstTime(id);
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b-2 border-ink-navy">
            <th scope="col" className={`pr-gutter-md ${HEAD}`}>
              {columns}
            </th>
            <th scope="col" className={`px-gutter-md text-right ${HEAD}`}>
              Result
            </th>
            <th scope="col" className={`px-gutter-md text-right ${HEAD}`}>
              Target
            </th>
            <th scope="col" className={`pl-gutter-md text-right ${HEAD}`}>
              Pass or Fail
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const [text, colours] = BADGES[row.status];
            const delay = index * timing.stagger;
            return (
              <motion.tr
                key={row.id}
                className="border-b border-rule hover:bg-rule-soft"
                initial={first ? { opacity: 0, y: 8 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay, duration: timing.reveal, ease }}
                onAnimationComplete={index === rows.length - 1 ? done : undefined}
              >
                <td className="py-gutter-md pr-gutter-md font-body text-body-md text-ink-navy">
                  {row.label}
                </td>
                <td className="py-gutter-md px-gutter-md text-right font-title text-title-md text-ink-navy tabular-nums">
                  {row.result}
                  {row.detail && (
                    <span className="block font-body text-body-sm font-normal text-ink-muted">
                      {row.detail}
                    </span>
                  )}
                </td>
                <td className="py-gutter-md px-gutter-md text-right font-body text-body-md text-ink-muted tabular-nums">
                  {row.target}
                </td>
                <td className="py-gutter-md pl-gutter-md text-right">
                  <motion.span
                    className={`inline-flex items-center px-gutter-sm py-0.5 border font-label text-label-sm uppercase tabular-nums whitespace-nowrap ${colours}`}
                    initial={first ? { opacity: 0, scale: 1.4 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ ...spring, delay: delay + timing.reveal }}
                  >
                    {text}
                  </motion.span>
                </td>
              </motion.tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
