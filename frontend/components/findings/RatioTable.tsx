"use client";

import { motion } from "motion/react";
import type { FindingsView } from "@/lib/findings";
import { timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import type { Link } from "./links";
import { MARKS } from "./marks";

const HEAD = "py-gutter-sm font-label text-label-md uppercase tracking-wider text-ink-muted";
const MARK =
  "inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 border font-label text-label-sm uppercase whitespace-nowrap";

export function RatioTable({ ratios, onLink }: { ratios: FindingsView["ratios"]; onLink: Link }) {
  const [first, done] = useFirstTime("findings-ratios");
  return (
    <section aria-labelledby="ratios-heading" className="flex flex-col gap-gutter-md">
      <div className="flex items-baseline justify-between gap-gutter-sm">
        <h2 id="ratios-heading" className="font-headline text-headline-md text-ink-navy">
          Underwriting ratio ledger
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
            {ratios.rows.map((row) => {
              const linked = row.evidence.length > 0;
              const bad = row.tone === "refer" || row.tone === "outside";
              return (
                <motion.tr
                  key={row.name}
                  className={`border-b border-rule ${linked ? "cursor-pointer" : ""}`}
                  variants={{ hidden: { opacity: 0, x: -10 }, shown: { opacity: 1, x: 0 } }}
                  whileHover={{ backgroundColor: "#ECF1F7" }}
                  tabIndex={linked ? 0 : undefined}
                  onClick={(e) => linked && onLink(e.currentTarget, row.evidence)}
                  onKeyDown={(e) => {
                    if (!linked || e.key !== "Enter") return;
                    onLink(e.currentTarget, row.evidence);
                  }}
                >
                  <td className="py-gutter-sm pr-gutter-md font-body text-body-md text-ink-navy">
                    {row.name}
                  </td>
                  <td
                    className={`py-gutter-sm px-gutter-md text-right font-title text-title-md tabular-nums ${bad ? "text-red-pencil" : "text-ink-navy"}`}
                  >
                    {row.observed}
                  </td>
                  <td className="py-gutter-sm px-gutter-md text-right font-body text-body-md text-ink-muted tabular-nums">
                    {row.policy}
                  </td>
                  <td className="py-gutter-sm pl-gutter-md text-right">
                    <span className={`${MARK} ${MARKS[row.tone].className}`}>
                      {MARKS[row.tone].text}
                    </span>
                  </td>
                </motion.tr>
              );
            })}
          </motion.tbody>
        </table>
      </div>
    </section>
  );
}
