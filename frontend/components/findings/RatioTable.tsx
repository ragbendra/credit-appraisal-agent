"use client";

import { motion } from "motion/react";
import { timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import { ratios } from "@/lib/sample/findings";
import type { Link } from "./links";

const HEAD = "py-gutter-sm font-label text-label-md uppercase tracking-wider text-ink-muted";
const MARK =
  "inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 border font-label text-label-sm uppercase";

export function RatioTable({ onLink }: { onLink: Link }) {
  const [first, done] = useFirstTime("findings-ratios");
  return (
    <section aria-labelledby="ratios-heading" className="flex flex-col gap-gutter-md">
      <div className="flex items-baseline justify-between gap-gutter-sm">
        <h2 id="ratios-heading" className="font-headline text-headline-md text-ink-navy">
          {ratios.title}
        </h2>
        <span className="font-label text-label-sm uppercase text-ink-muted tabular-nums">
          {ratios.count}
        </span>
      </div>
      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-ink-navy">
              <th scope="col" className={`${HEAD} pr-gutter-md`}>
                Ratio / Metric
              </th>
              <th scope="col" className={`${HEAD} px-gutter-md text-right`}>
                Observed
              </th>
              <th scope="col" className={`${HEAD} px-gutter-md text-right`}>
                Policy
              </th>
              <th scope="col" className={`${HEAD} pl-gutter-md text-right`}>
                Margin
              </th>
            </tr>
          </thead>
          <motion.tbody
            initial={first ? "hidden" : false}
            whileInView="shown"
            viewport={{ once: true, amount: 0.3 }}
            transition={{ staggerChildren: timing.stagger }}
            onAnimationComplete={done}
          >
            {ratios.rows.map((row) => (
              <motion.tr
                key={row.name}
                className={`border-b border-rule ${row.evidence ? "cursor-pointer" : ""}`}
                variants={{ hidden: { opacity: 0, x: -10 }, shown: { opacity: 1, x: 0 } }}
                whileHover={{ backgroundColor: "#ECF1F7" }}
                tabIndex={row.evidence ? 0 : undefined}
                onClick={(e) => row.evidence && onLink(e.currentTarget, row.evidence)}
                onKeyDown={(e) => {
                  if (!row.evidence || e.key !== "Enter") return;
                  onLink(e.currentTarget, row.evidence);
                }}
              >
                <td className="py-gutter-sm pr-gutter-md font-body text-body-md text-ink-navy">
                  {row.name}
                </td>
                <td
                  className={`py-gutter-sm px-gutter-md text-right font-title text-title-md tabular-nums ${row.pass ? "text-ink-navy" : "text-red-pencil"}`}
                >
                  {row.observed}
                </td>
                <td className="py-gutter-sm px-gutter-md text-right font-body text-body-md text-ink-muted tabular-nums">
                  {row.policy}
                </td>
                <td className="py-gutter-sm pl-gutter-md text-right">
                  <span
                    className={`${MARK} ${row.pass ? "bg-stamp-green-tint text-stamp-green border-stamp-green" : "bg-red-pencil-tint text-red-pencil border-red-pencil"}`}
                  >
                    {row.pass ? "✓ PASS" : "! REVIEW"}
                  </span>
                </td>
              </motion.tr>
            ))}
          </motion.tbody>
        </table>
      </div>
    </section>
  );
}
