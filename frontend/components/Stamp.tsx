"use client";

import { motion } from "motion/react";
import { ease, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";
import { RESULTS } from "@/lib/results";
import type { Result } from "@/lib/types";

const TONES = {
  pass: "border-stamp-green text-stamp-green",
  refer: "border-red-pencil text-red-pencil",
  review: "border-ink-navy text-ink-navy",
};

/** The result as an ink stamp. `id` names what is stamped. */
export function Stamp({
  id,
  result,
  heading,
  note,
}: {
  id: string;
  result: Result;
  heading: string;
  note: string;
}) {
  const [first, done] = useFirstTime(id);
  const { text, tone } = RESULTS[result];
  const long = text.length > 8;
  return (
    <>
      <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted mb-gutter-sm">
        {heading}
      </span>
      {/* Comes down, presses past its size, and settles at the design's tilt. */}
      <motion.div
        className={`refer-stamp inline-flex flex-col items-center justify-center border-4 bg-paper px-gutter-xl py-gutter-md select-none ${TONES[tone]}`}
        role="status"
        aria-label={`Result: ${text}, ${note}`}
        initial={first ? { opacity: 0, scale: 1.6, rotate: -12 } : { rotate: -4 }}
        animate={{ opacity: 1, scale: first ? [1.6, 0.94, 1] : 1, rotate: -4 }}
        whileHover={{ rotate: -2, scale: 1.03 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: timing.stamp, ease }}
        onAnimationComplete={done}
      >
        <span
          className={`font-display tracking-wider leading-none text-center uppercase ${long ? "text-headline-lg" : "text-display-lg"}`}
        >
          {text}
        </span>
        <span className="font-label text-label-sm uppercase tracking-wider mt-gutter-xs">
          {note}
        </span>
      </motion.div>
    </>
  );
}
