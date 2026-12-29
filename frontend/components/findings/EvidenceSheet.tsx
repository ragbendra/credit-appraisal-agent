"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/Button";
import type { FindingsView, StatementRow } from "@/lib/findings";
import { ease, press, spring, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";

const HIGHLIGHT = "linear-gradient(#FFE45C, #FFE45C)";
const CELL = "py-gutter-sm font-body text-body-sm tabular-nums";
const PAGE = 25;

export function EvidenceSheet({
  statement,
  linked,
  onFilter,
}: {
  statement: FindingsView["statement"];
  linked: string[];
  onFilter: () => void;
}) {
  const [onlyEvidence, setOnlyEvidence] = useState(false);
  const [most, setMost] = useState(PAGE);
  const marked = statement.rows.filter((r) => r.mark);
  const chosen = onlyEvidence ? marked : statement.rows;
  // A traced row is shown even if it is further down than the list goes.
  const visible = chosen.filter((row, index) => index < most || linked.includes(row.id));
  const tabs = [
    { only: false, text: `All (${statement.rows.length})` },
    { only: true, text: `Evidence (${marked.length})` },
  ];

  return (
    <aside className="lg:col-span-5 bg-paper border border-rule paper-sheet p-gutter-lg flex flex-col gap-gutter-md">
      <div className="border-b-2 border-ink-navy pb-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted block">
            EVIDENCE SHEET · BANK STATEMENT
          </span>
          <h2 className="font-headline text-headline-md text-ink-navy">{statement.period}</h2>
        </div>
        <div
          className="flex items-center gap-gutter-xs"
          role="tablist"
          aria-label="Filter statement rows"
        >
          {tabs.map((tab) => {
            const selected = tab.only === onlyEvidence;
            return (
              <motion.button
                key={tab.text}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setOnlyEvidence(tab.only);
                  setMost(PAGE);
                  onFilter();
                }}
                className={`relative px-gutter-sm py-gutter-xs font-label text-label-sm uppercase border rounded-none ${selected ? "border-ink-navy text-paper" : "border-rule bg-paper text-ink-navy hover:border-ink-navy"}`}
                {...press}
              >
                {/* The dark fill slides from one tab to the other. */}
                {selected && (
                  <motion.span
                    layoutId="statement-tab"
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

      {statement.note && (
        <motion.div
          className="border-l-4 border-red-pencil bg-red-pencil-tint p-gutter-md flex flex-col gap-gutter-xs"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: timing.reveal, ease, delay: timing.stamp }}
          whileHover={{ x: 3 }}
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-sm uppercase tracking-wider text-red-pencil">
              ! RED-PENCIL MARGIN NOTE
            </span>
            <span className="font-label text-label-sm text-red-pencil tabular-nums">
              {statement.note.ref}
            </span>
          </div>
          <p className="font-body text-body-sm text-ink-navy tabular-nums text-pretty">
            {statement.note.text}
          </p>
        </motion.div>
      )}

      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-ink-navy">
              <th
                scope="col"
                className="py-gutter-xs pr-gutter-sm font-label text-label-sm uppercase text-ink-muted"
              >
                Date
              </th>
              <th
                scope="col"
                className="py-gutter-xs px-gutter-sm font-label text-label-sm uppercase text-ink-muted"
              >
                Particulars
              </th>
              <th
                scope="col"
                className="py-gutter-xs pl-gutter-sm text-right font-label text-label-sm uppercase text-ink-muted"
              >
                Amount (₹)
              </th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {visible.map((row, index) => (
                <Row key={row.id} row={row} index={index} linked={linked.includes(row.id)} />
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>

      {visible.length === 0 && (
        <p className="font-body text-body-sm text-ink-muted">No rows to show.</p>
      )}
      {chosen.length > most && (
        <Button onClick={() => setMost((n) => n + PAGE * 4)}>Show more rows</Button>
      )}

      <div className="pt-gutter-xs flex items-center justify-between border-t border-rule">
        <span className="font-label text-label-sm text-ink-muted tabular-nums">
          SHOWING {visible.length} OF {statement.rows.length} ENTRIES
        </span>
        <span className="font-label text-label-sm text-ink-navy uppercase">
          HIGHLIGHTER = AUDIT EVIDENCE
        </span>
      </div>
    </aside>
  );
}

function Row({ row, index, linked }: { row: StatementRow; index: number; linked: boolean }) {
  const [first, done] = useFirstTime(`findings-row-${row.id}`);
  const evidence = Boolean(row.mark);
  const still = useReducedMotion();
  const delay = first && !still ? timing.stamp + Math.min(index, 12) * timing.stagger : 0;
  const sweep = first && !still;
  const strong = evidence ? "text-ink-navy font-semibold" : "";
  return (
    <motion.tr
      data-row={row.id}
      className={`border-b ${evidence ? "border-rule" : "border-rule-soft"}`}
      // The highlighter sweeps across evidence rows from left to right.
      style={{
        backgroundImage: evidence || linked ? HIGHLIGHT : undefined,
        backgroundRepeat: "no-repeat",
      }}
      initial={{ opacity: 0, backgroundSize: sweep ? "0% 100%" : "100% 100%" }}
      animate={{ opacity: 1, backgroundSize: "100% 100%" }}
      exit={{ opacity: 0 }}
      transition={{
        opacity: { duration: timing.dialog, delay },
        backgroundSize: {
          duration: sweep ? timing.highlight : 0,
          ease,
          delay: sweep ? delay + timing.highlight : 0,
        },
      }}
      whileHover={{ filter: "brightness(0.96)" }}
      onAnimationComplete={done}
    >
      <td className={`${CELL} pr-gutter-sm whitespace-nowrap ${strong || "text-ink-muted"}`}>
        {row.date}
      </td>
      <td
        className={`py-gutter-sm px-gutter-sm font-body text-body-sm text-ink-navy ${evidence ? "font-semibold" : ""}`}
      >
        {linked ? (
          <motion.span
            className="box-decoration-clone"
            style={{
              backgroundImage: "linear-gradient(#C8312B, #C8312B)",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "left bottom",
            }}
            initial={{ backgroundSize: "0% 3px" }}
            animate={{ backgroundSize: "100% 3px" }}
            transition={{ duration: still ? 0 : timing.highlight, ease }}
          >
            {row.text}
          </motion.span>
        ) : (
          row.text
        )}
        {row.mark &&
          (row.mark.boxed ? (
            <>
              <br />
              <span className="inline-block mt-gutter-xs px-gutter-xs bg-paper text-red-pencil border border-red-pencil font-label text-label-sm uppercase">
                {row.mark.text}
              </span>
            </>
          ) : (
            <span className="block font-label text-label-sm text-ink-navy uppercase">
              {row.mark.text}
            </span>
          ))}
      </td>
      <td className={`${CELL} pl-gutter-sm text-right text-ink-navy whitespace-nowrap ${strong}`}>
        {row.amount}
      </td>
    </motion.tr>
  );
}
