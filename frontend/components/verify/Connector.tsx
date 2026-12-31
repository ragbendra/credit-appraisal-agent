"use client";

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ease, timing } from "@/lib/motion";

type Line = { x1: number; y1: number; x2: number; y2: number };

/** Where the line runs from the highlight to the selected card, or null if either is hidden. */
export function useLine(selected: number) {
  const workspace = useRef<HTMLDivElement>(null);
  const highlight = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<number, HTMLDivElement>());
  const [line, setLine] = useState<Line | null>(null);

  const measure = useCallback(() => {
    requestAnimationFrame(() => {
      const desk = workspace.current?.getBoundingClientRect();
      const mark = highlight.current;
      const to = cards.current.get(selected)?.getBoundingClientRect();
      // The highlight sits inside a scrolling frame. Outside it there is nothing to point at.
      const view = mark?.parentElement?.parentElement?.parentElement?.getBoundingClientRect();
      const from = mark?.getBoundingClientRect();
      const y = from && from.top + from.height / 2;
      if (!desk || !mark || !to || !view || y === undefined || y < view.top || y > view.bottom) {
        setLine(null);
        return;
      }
      const next = {
        x1: view.left + mark.offsetWidth - desk.left,
        y1: y - desk.top,
        x2: to.left - desk.left,
        y2: to.top + 36 - desk.top,
      };
      setLine((was) =>
        was && Object.entries(next).every(([k, v]) => Math.abs(was[k as keyof Line] - v) < 0.5)
          ? was
          : next,
      );
    });
  }, [selected]);

  useEffect(() => {
    const watch = new ResizeObserver(measure);
    if (workspace.current) watch.observe(workspace.current);
    window.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      watch.disconnect();
      window.removeEventListener("scroll", measure);
    };
  }, [measure]);

  return { workspace, highlight, cards, line, measure };
}

/** The thin evidence line with a square dot at each end. Wide screens only. */
export function Connector({ line, drawn }: { line: Line | null; drawn: number }) {
  const still = useReducedMotion();
  if (!line) return null;
  const { x1, y1, x2, y2 } = line;
  const middle = x1 + (x2 - x1) / 2;
  return (
    <svg
      className="pointer-events-none hidden lg:block absolute inset-0 w-full h-full overflow-visible z-10"
      aria-hidden="true"
    >
      {/* Keyed by the card, so the line is drawn again for each selection. */}
      <motion.path
        key={drawn}
        d={`M ${x1} ${y1} L ${middle} ${y1} L ${middle} ${y2} L ${x2} ${y2}`}
        fill="none"
        stroke="#16233A"
        strokeWidth="1.5"
        initial={still ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: timing.highlight, ease }}
      />
      <rect x={x1 - 3} y={y1 - 3} width="6" height="6" fill="#16233A" />
      <rect x={x2 - 3} y={y2 - 3} width="6" height="6" fill="#16233A" />
    </svg>
  );
}
