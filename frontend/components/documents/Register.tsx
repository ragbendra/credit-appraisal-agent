"use client";

import { motion } from "motion/react";
import type { FileRow } from "@/lib/documents";
import { TONES } from "@/components/cases/marks";
import { ease, timing } from "@/lib/motion";

const HEAD = "py-gutter-sm font-label text-label-md uppercase tracking-wider text-ink-muted";

export function Register({ rows }: { rows: FileRow[] }) {
  return (
    <section
      aria-labelledby="submitted-heading"
      className="flex flex-col gap-gutter-md border-t border-rule pt-gutter-lg"
    >
      <div className="flex items-baseline justify-between gap-gutter-sm">
        <h2 id="submitted-heading" className="font-headline text-headline-md text-ink-navy">
          Submitted file register
        </h2>
        <span className="font-label text-label-sm uppercase text-ink-muted tabular-nums">
          {rows.length} {rows.length === 1 ? "FILE" : "FILES"} ON RECORD
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="font-body text-body-sm text-ink-muted">No file has been uploaded yet.</p>
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-ink-navy">
                <th scope="col" className={`${HEAD} pr-gutter-md`}>
                  Document
                </th>
                <th scope="col" className={`${HEAD} px-gutter-md`}>
                  Coverage
                </th>
                <th scope="col" className={`${HEAD} pl-gutter-md text-right`}>
                  Margin
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <motion.tr
                  key={row.id}
                  className={`border-b border-rule ${row.highlighted ? "bg-highlighter" : "hover:bg-rule-soft"}`}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: timing.reveal,
                    ease,
                    delay: Math.min(index, 10) * timing.stagger,
                  }}
                >
                  <td className="py-gutter-sm pr-gutter-md">
                    <span className="block font-title text-title-md text-ink-navy break-all">
                      {row.name}
                    </span>
                    <span
                      className={`block font-body text-body-sm tabular-nums ${row.highlighted ? "text-ink-navy" : "text-ink-muted"}`}
                    >
                      {row.detail}
                    </span>
                  </td>
                  <td className="py-gutter-sm px-gutter-md font-body text-body-md text-ink-navy tabular-nums">
                    {row.coverage}
                  </td>
                  <td className="py-gutter-sm pl-gutter-md text-right whitespace-nowrap">
                    <motion.span
                      key={row.mark}
                      className={`inline-flex items-center px-gutter-sm py-0.5 border font-label text-label-sm uppercase ${TONES[row.tone].mark} ${row.highlighted ? "!bg-paper" : ""}`}
                      initial={{ scale: 1.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                    >
                      {row.mark}
                    </motion.span>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
