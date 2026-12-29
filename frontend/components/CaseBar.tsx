"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { api } from "@/lib/api";
import { lift, spring } from "@/lib/motion";
import { rupees } from "@/lib/format";
import { Skeleton } from "./States";

const MotionLink = motion.create(Link);

const TABS = ["Documents", "Verify", "Findings", "Memo"];

const STATUS = {
  draft: "Draft",
  queued: "Waiting for the worker",
  running: "Being processed",
  review: "Ready for review",
  error: "Processing failed",
  closed: "Closed",
};

/** The case name and tabs. */
export function CaseBar({ id }: { id: string }) {
  const path = usePathname();
  const { data, error } = useSWR(["case", id], () => api.case(Number(id)), {
    // Keep looking while the worker is busy.
    refreshInterval: (latest) =>
      latest && ["queued", "running"].includes(latest.status) ? 1500 : 0,
  });
  const name = data?.name ?? (error ? "Case not loaded" : null);
  return (
    <div className="border-t border-rule bg-rule-soft">
      <div className="max-w-[1360px] mx-auto px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-baseline gap-gutter-md">
          <h1 className="font-headline text-headline-md text-ink-navy">
            {name ?? <Skeleton width={180} />}
          </h1>
          <span className="font-body text-body-sm text-ink-muted tabular-nums" role="status">
            {data ? (
              <>
                {data.amount_requested && (
                  <>
                    Requested{" "}
                    <strong className="font-semibold text-ink-navy">
                      {rupees(data.amount_requested)}
                    </strong>{" "}
                    · Working capital limit
                  </>
                )}
                {/* A case that is ready says nothing more, as in the design. */}
                {(!data.amount_requested || data.status !== "review") &&
                  `${data.amount_requested ? " · " : ""}${STATUS[data.status]}`}
              </>
            ) : error ? (
              error.message
            ) : (
              <Skeleton width={140} />
            )}
          </span>
        </div>

        <nav aria-label="Case navigation" className="flex flex-wrap items-center gap-gutter-xs">
          {TABS.map((tab) => {
            const href = `/cases/${id}/${tab.toLowerCase()}`;
            const current = path === href;
            return (
              <MotionLink
                key={tab}
                href={href}
                aria-current={current ? "page" : undefined}
                className={`relative px-gutter-md py-gutter-xs font-label text-label-sm uppercase tracking-wider border border-transparent ${current ? "text-ink-navy font-semibold" : "text-ink-muted hover:text-ink-navy"}`}
                {...lift}
              >
                {/* The white tab slides to the page you open. */}
                {current && (
                  <motion.span
                    layoutId="case-tab"
                    className="absolute -inset-px border border-ink-navy bg-paper"
                    transition={spring}
                  />
                )}
                <span className="relative">{tab}</span>
              </MotionLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
