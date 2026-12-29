"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { type Group, margin, note, totals } from "@/lib/cases";
import { rupees } from "@/lib/format";
import { ease, press, spring, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import type { CaseSummary } from "@/lib/types";
import { TONES } from "./marks";

const HEAD = "py-gutter-sm font-label text-label-md uppercase tracking-wider text-ink-muted";

/** The list of loan files. Choosing a row opens its jacket on the right. */
export function Ledger({
  cases,
  selected,
  onSelect,
}: {
  cases: CaseSummary[];
  selected: number;
  onSelect: (id: number) => void;
}) {
  const [filter, setFilter] = useState<Group | "all">("all");
  const [first, done] = useFirstTime("cases-rows");
  const count = totals(cases);
  const tabs = [
    { key: "all" as const, text: `All (${cases.length})` },
    { key: "refer" as const, text: `Refer (${count.refer})` },
    { key: "review" as const, text: `Review (${count.review})` },
    { key: "pass" as const, text: `Pass (${count.pass})` },
  ];
  const shown = cases.filter((item) => filter === "all" || margin(item).group === filter);

  return (
    <article className="lg:col-span-8 bg-paper border border-rule paper-sheet p-gutter-xl flex flex-col gap-gutter-lg">
      <div className="border-b-2 border-ink-navy pb-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-lg text-ink-navy">Active loan files</h2>
          <p className="font-body text-body-sm text-ink-muted tabular-nums">
            {count.refer} REFER · {count.review} IN REVIEW · {count.pass} PASSED
          </p>
        </div>
        <div
          className="flex flex-wrap items-center gap-gutter-xs"
          role="tablist"
          aria-label="Filter cases by result"
        >
          {tabs.map((tab) => {
            const current = tab.key === filter;
            return (
              <motion.button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={current}
                onClick={() => setFilter(tab.key)}
                className={`relative px-gutter-sm py-gutter-xs font-label text-label-sm uppercase border rounded-none ${current ? "border-ink-navy text-paper" : "border-rule bg-paper text-ink-navy hover:border-ink-navy"}`}
                {...press}
              >
                {current && (
                  <motion.span
                    layoutId="case-filter"
                    className="absolute inset-0 bg-ink-navy"
                    transition={spring}
                  />
                )}
                <span className="relative">{tab.text}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-ink-navy">
              <th scope="col" className={`${HEAD} pr-gutter-sm`}>
                File ID
              </th>
              <th scope="col" className={`${HEAD} px-gutter-sm`}>
                Borrower &amp; Facility
              </th>
              <th scope="col" className={`${HEAD} px-gutter-sm text-right`}>
                Requested
              </th>
              <th scope="col" className={`${HEAD} px-gutter-sm`}>
                Note
              </th>
              <th scope="col" className={`${HEAD} pl-gutter-sm text-right`}>
                Margin
              </th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={first}>
              {shown.map((item, index) => {
                const chosen = item.id === selected;
                const { mark, tone } = margin(item);
                const quiet = chosen ? "text-ink-navy" : "text-ink-muted";
                return (
                  <motion.tr
                    key={item.id}
                    tabIndex={0}
                    aria-selected={chosen}
                    className={`border-b border-rule cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink-navy ${chosen ? "" : "hover:bg-rule-soft"}`}
                    // The highlighter sweeps across the chosen file.
                    style={{
                      backgroundImage: "linear-gradient(#FFE45C, #FFE45C)",
                      backgroundRepeat: "no-repeat",
                    }}
                    initial={{ opacity: 0, x: -12, backgroundSize: "0% 100%" }}
                    animate={{ opacity: 1, x: 0, backgroundSize: chosen ? "100% 100%" : "0% 100%" }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: timing.reveal,
                      ease,
                      delay: first ? Math.min(index, 10) * timing.stagger : 0,
                      backgroundSize: { duration: timing.highlight, ease },
                    }}
                    whileTap={{ scale: 0.995 }}
                    onAnimationComplete={done}
                    onClick={() => onSelect(item.id)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      onSelect(item.id);
                    }}
                  >
                    <td
                      className={`py-gutter-md pr-gutter-sm font-body text-body-sm tabular-nums whitespace-nowrap ${quiet}`}
                    >
                      #{item.id}
                    </td>
                    <td className="py-gutter-md px-gutter-sm">
                      <span className="block font-title text-title-md text-ink-navy">
                        {item.name}
                      </span>
                      <span className={`block font-body text-body-sm ${quiet}`}>
                        Working capital limit
                      </span>
                    </td>
                    <td className="py-gutter-md px-gutter-sm text-right font-title text-title-md text-ink-navy tabular-nums whitespace-nowrap">
                      {rupees(item.amount_requested)}
                    </td>
                    <td
                      className={`py-gutter-md px-gutter-sm font-body text-body-sm tabular-nums ${!chosen && tone === "red" ? "text-red-pencil" : quiet}`}
                    >
                      {note(item)}
                    </td>
                    <td className="py-gutter-md pl-gutter-sm text-right whitespace-nowrap">
                      <motion.span
                        key={mark}
                        className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 border font-label text-label-sm uppercase ${TONES[tone].mark} ${chosen ? "!bg-paper" : ""}`}
                        initial={{ scale: 1.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                      >
                        {mark}
                      </motion.span>
                    </td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="py-gutter-md font-body text-body-sm text-ink-muted">
            No file in this group.
          </p>
        )}
      </div>
    </article>
  );
}
