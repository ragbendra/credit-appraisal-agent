"use client";

import { motion, useInView } from "motion/react";
import { useRef, useState } from "react";
import { CountUp } from "@/components/CountUp";
import { share, waterfall } from "@/lib/chart";
import { rupees } from "@/lib/format";
import { ease, press, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import type { FindingsView } from "@/lib/findings";
import type { Link } from "./links";

const INK = "#16233A";
const RED = "#C8312B";
const MUTED = "#525F78";
const FONT = "IBM Plex Sans, sans-serif";

type Trail = NonNullable<FindingsView["trail"]>;

export function MoneyTrail({ trail, onLink }: { trail: Trail; onLink: Link }) {
  const { total, removed, adjusted } = trail;
  const bars = waterfall(total, removed, adjusted);
  const [first, done] = useFirstTime("findings-trail");
  const [over, setOver] = useState<string | null>(null);
  const chart = useRef<SVGSVGElement>(null);
  const inView = useInView(chart, { once: true, amount: 0.4 });
  const spoken = `Money trail waterfall chart: Total bank credits ${rupees(String(total))} minus ${removed
    .map((r) => `${r.label} ${rupees(String(r.amount))}`)
    .join(", ")} equals Adjusted credits ${rupees(String(adjusted))}`;

  return (
    <section
      aria-labelledby="money-trail-heading"
      className="flex flex-col gap-gutter-md pb-gutter-lg border-b border-rule"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm">
        <div>
          <h2 id="money-trail-heading" className="font-headline text-headline-lg text-ink-navy">
            Money trail
          </h2>
          <p className="font-body text-body-sm text-ink-muted tabular-nums">{trail.subtitle}</p>
        </div>
        <motion.div
          className="flex items-baseline gap-gutter-sm bg-highlighter px-gutter-sm py-gutter-xs border border-ink-navy"
          {...press}
        >
          <span className="font-label text-label-sm uppercase text-ink-navy">ADJUSTED CREDITS</span>
          <span className="font-figure text-headline-md text-ink-navy tabular-nums">
            <CountUp id="findings-adjusted" amount={adjusted} />
          </span>
          <span className="font-label text-label-sm text-ink-navy tabular-nums">
            ({share(adjusted, total)})
          </span>
        </motion.div>
      </div>

      <div className="w-full border border-rule bg-paper p-gutter-md">
        <motion.svg
          ref={chart}
          viewBox="0 0 700 225"
          className="w-full h-auto block"
          role="group"
          aria-label={spoken}
          initial={first ? "hidden" : false}
          animate={inView ? "shown" : "hidden"}
        >
          {[35, 75, 115, 155].map((y) => (
            <line key={y} x1="20" y1={y} x2="680" y2={y} stroke="#ECF1F7" strokeWidth="1" />
          ))}
          <line x1="20" y1="180" x2="680" y2="180" stroke={INK} strokeWidth="1.5" />

          {bars.map((bar, index) => {
            const step = removed.find((r) => r.label === bar.label);
            const isRemoved = bar.kind === "removed";
            const middle = bar.x + 46;
            const delay = index * timing.moneyTrailBar;
            const appear = {
              hidden: { opacity: 0 },
              shown: { opacity: 1, transition: { delay } },
            };
            const weight = bar.kind === "adjusted" ? 700 : 600;
            const percent = share(bar.amount, total);
            const link = (from: Element) => step && onLink(from, step.evidence);
            return (
              <motion.g
                key={bar.label}
                role={step ? "button" : undefined}
                tabIndex={step ? 0 : undefined}
                aria-label={step ? `${bar.label}: show the rows` : undefined}
                style={{ cursor: step ? "pointer" : "default" }}
                animate={{ opacity: over && over !== bar.label ? 0.45 : 1 }}
                onHoverStart={() => setOver(bar.label)}
                onHoverEnd={() => setOver(null)}
                onClick={(e) => link(e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    link(e.currentTarget);
                  }
                }}
              >
                <motion.rect
                  x={bar.x}
                  y={bar.y}
                  width="92"
                  height={bar.height}
                  fill={isRemoved ? RED : INK}
                  // Removed amounts hang from the top, the others grow from the baseline.
                  style={{ originY: isRemoved ? 0 : 1 }}
                  variants={{
                    hidden: { scaleY: 0 },
                    shown: {
                      scaleY: 1,
                      transition: { delay, duration: timing.moneyTrailBar, ease },
                    },
                  }}
                  onAnimationComplete={(state) => {
                    if (state === "shown" && bar.kind === "adjusted") done();
                  }}
                />
                <motion.g variants={appear}>
                  {bar.kind === "adjusted" && (
                    <rect x={bar.x} y={bar.y} width="92" height="5" fill="#FFE45C" />
                  )}
                  <text
                    x={middle}
                    y={bar.kind === "total" ? 25 : Math.round(bar.y - 9)}
                    textAnchor="middle"
                    fill={isRemoved ? RED : INK}
                    fontFamily={FONT}
                    fontSize="12"
                    fontWeight={weight}
                  >
                    {isRemoved && bar.amount > 0 ? "−" : ""}
                    {rupees(String(bar.amount))}
                  </text>
                  <text
                    x={middle}
                    y="198"
                    textAnchor="middle"
                    fill={INK}
                    fontFamily={FONT}
                    fontSize="11"
                    fontWeight={weight}
                  >
                    {bar.label}
                  </text>
                  <text
                    x={middle}
                    y="213"
                    textAnchor="middle"
                    fill={isRemoved ? RED : bar.kind === "adjusted" ? INK : MUTED}
                    fontFamily={FONT}
                    fontSize="10"
                    fontWeight={bar.kind === "adjusted" ? 600 : undefined}
                  >
                    {isRemoved
                      ? `${bar.amount > 0 ? "−" : ""}${percent}`
                      : bar.kind === "adjusted"
                        ? `${percent} net`
                        : percent}
                  </text>
                </motion.g>
                {index < bars.length - 1 && (
                  <motion.line
                    x1={bar.x + 92}
                    y1={bar.end}
                    x2={bars[index + 1].x}
                    y2={bar.end}
                    stroke={MUTED}
                    strokeWidth="1"
                    strokeDasharray="3,3"
                    variants={appear}
                  />
                )}
              </motion.g>
            );
          })}
        </motion.svg>
      </div>
    </section>
  );
}
