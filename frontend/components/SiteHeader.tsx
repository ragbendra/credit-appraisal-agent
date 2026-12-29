"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { lift } from "@/lib/motion";
import { sampleCase } from "@/lib/sample/findings";
import { CaseBar } from "./CaseBar";

const MotionLink = motion.create(Link);

const LINKS = [
  { href: "/", text: "Cases" },
  { href: "/test-results", text: "Test results" },
];

/** The whole header, with the case row. It stays put while the page content changes. */
export function SiteHeader() {
  const path = usePathname();
  const caseId = path.match(/^\/cases\/(\d+|sample)\//)?.[1];
  const number = caseId === "sample" ? sampleCase.number : caseId;
  return (
    <header className="bg-paper border-b border-ink-navy">
      <div className="max-w-[1360px] mx-auto px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-lg">
          <MotionLink
            href="/"
            className="font-display text-headline-md text-ink-navy tracking-tight"
            {...lift}
          >
            CREDIT DESK
          </MotionLink>
          <div className="h-4 w-px bg-rule" aria-hidden="true" />
          <nav aria-label="Primary navigation" className="flex items-center gap-gutter-lg">
            {LINKS.map((link) => {
              const current = path === link.href;
              return (
                <MotionLink
                  key={link.href}
                  href={link.href}
                  aria-current={current ? "page" : undefined}
                  className={`group relative font-label text-label-md uppercase tracking-wider hover:text-ink-navy pb-gutter-xs border-b-2 border-transparent ${current ? "text-ink-navy font-semibold" : "text-ink-muted"}`}
                  {...lift}
                >
                  {link.text}
                  {/* The underline draws itself on hover and stays on the current page. */}
                  <span
                    className={`absolute inset-x-0 -bottom-0.5 h-0.5 origin-left bg-ink-navy transition-transform duration-200 group-hover:scale-x-100 ${current ? "scale-x-100" : "scale-x-0"}`}
                    aria-hidden="true"
                  />
                </MotionLink>
              );
            })}
          </nav>
        </div>

        {caseId && (
          <div className="flex items-center gap-gutter-sm">
            <span className="font-label text-label-sm uppercase text-ink-muted tabular-nums">
              CASE #{number}
            </span>
          </div>
        )}
      </div>
      {caseId && <CaseBar id={caseId} />}
    </header>
  );
}
