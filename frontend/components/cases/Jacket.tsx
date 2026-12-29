"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import useSWR from "swr";
import { Skeleton } from "@/components/States";
import { api } from "@/lib/api";
import { margin, note } from "@/lib/cases";
import { viewFindings } from "@/lib/findings";
import { percent, rupees, times } from "@/lib/format";
import { ease, press, timing } from "@/lib/motion";
import type { CaseSummary, Findings } from "@/lib/types";
import { TONES } from "./marks";

const MotionLink = motion.create(Link);
const ROW =
  "py-gutter-sm border-b border-rule-soft flex items-baseline justify-between gap-gutter-sm";
const TERM = "font-label text-label-sm uppercase text-ink-muted";
const LINK =
  "flex-1 text-center border border-ink-navy px-gutter-md py-gutter-sm font-label text-label-md uppercase tracking-wider";

function adjusted(findings: Findings): string {
  const bank = findings.bank as Record<string, string> | null;
  if (!bank) return "—";
  const of = Number(bank.all_credits);
  const part = of > 0 ? ` (${percent(String(Number(bank.adjusted_credits) / of))})` : "";
  return `${rupees(bank.adjusted_credits)}${part}`;
}

/** The chosen case at a glance. */
export function Jacket({ item }: { item: CaseSummary }) {
  const ready = item.status === "review" || item.status === "closed";
  // The same keys as the Findings screen, so opening it is instant.
  const findings = useSWR(ready ? ["findings", item.id, item.version] : null, () =>
    api.findings(item.id),
  );
  const rows = useSWR(ready ? ["transactions", item.id, item.version] : null, () =>
    api.transactions(item.id),
  );
  const data = findings.data;
  const loading = ready && !data && !findings.error;
  const first =
    data && rows.data
      ? viewFindings(data, rows.data).reasons.find((r) => r.dismissal === null)
      : undefined;
  const { stamp, tone } = margin(item);
  const ratio = data?.metrics.current_ratio?.value ?? null;
  const least = data?.policy.find((rule) => rule.metric === "current_ratio")?.pass.value;
  const missing = item.missing_documents.length;
  const figure = (value: string) => (loading ? <Skeleton width={90} height={16} /> : value);

  return (
    <aside className="lg:col-span-4 bg-paper border border-rule paper-sheet p-gutter-lg">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={item.id}
          className="flex flex-col gap-gutter-md"
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={{ duration: timing.dialog, ease }}
        >
          <div className="border-b-2 border-ink-navy pb-gutter-sm flex items-center justify-between gap-gutter-sm">
            <div>
              <span className={`${TERM} tracking-wider block`}>ACTIVE FILE JACKET</span>
              <h2 className="font-headline text-headline-md text-ink-navy">{item.name}</h2>
            </div>
            <motion.div
              key={stamp}
              className={`refer-stamp inline-flex items-center justify-center border-2 px-gutter-sm py-gutter-xs ${TONES[tone].stamp}`}
              initial={{ scale: 1.6, rotate: -12, opacity: 0 }}
              animate={{ scale: [1.6, 0.94, 1], rotate: -4, opacity: 1 }}
              whileHover={{ rotate: -1, scale: 1.05 }}
              transition={{ duration: timing.stamp, ease }}
            >
              <span className="font-display text-headline-md tracking-wider leading-none">
                {stamp}
              </span>
            </motion.div>
          </div>

          <dl className="flex flex-col border-t border-rule">
            <div className={ROW}>
              <dt className={TERM}>File ID</dt>
              <dd className="font-body text-body-sm text-ink-navy tabular-nums">#{item.id}</dd>
            </div>
            <div className={ROW}>
              <dt className={TERM}>Requested Amount</dt>
              <dd className="font-title text-title-md text-ink-navy tabular-nums">
                {rupees(item.amount_requested)}
              </dd>
            </div>
            <div className={ROW}>
              <dt className={TERM}>Adjusted Credits</dt>
              <dd className="font-body text-body-sm text-ink-navy tabular-nums">
                {figure(data ? adjusted(data) : "—")}
              </dd>
            </div>
            <div className={ROW}>
              <dt className={TERM}>Current Ratio</dt>
              <dd
                className={`font-title text-title-md tabular-nums ${data && data.rules.P2 !== "PASS" ? "text-red-pencil" : "text-ink-navy"}`}
              >
                {figure(ratio === null ? "—" : `${times(ratio)} (min ${times(least ?? null)})`)}
              </dd>
            </div>
            <div className={ROW}>
              <dt className={TERM}>Missing Documents</dt>
              <dd
                className={`font-body text-body-sm tabular-nums ${missing ? "text-red-pencil" : "text-ink-navy"}`}
              >
                {missing ? `${missing} item${missing === 1 ? "" : "s"} pending` : "None"}
              </dd>
            </div>
          </dl>

          {(first || !ready || findings.error) && (
            <div className="border-l-4 border-red-pencil bg-red-pencil-tint p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm uppercase tracking-wider text-red-pencil">
                ! MARGIN NOTE
              </span>
              <p className="font-body text-body-sm text-ink-navy text-pretty">
                {first
                  ? `${first.title}: ${first.detail} ${first.question ?? ""}`
                  : (findings.error?.message ?? `${note(item)}.`)}
              </p>
            </div>
          )}

          <div className="pt-gutter-xs flex items-center justify-between gap-gutter-sm">
            <MotionLink
              href={`/cases/${item.id}/findings`}
              className={`${LINK} bg-ink-navy text-paper hover:bg-ink-muted`}
              {...press}
            >
              Open Findings
            </MotionLink>
            <MotionLink
              href={`/cases/${item.id}/documents`}
              className={`${LINK} bg-paper text-ink-navy hover:bg-rule-soft`}
              {...press}
            >
              Documents
            </MotionLink>
          </div>
        </motion.div>
      </AnimatePresence>
    </aside>
  );
}
