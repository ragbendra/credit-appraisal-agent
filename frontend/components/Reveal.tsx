"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { ease, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";

/** A block that rises into place when it is first scrolled into view. */
export function Reveal({
  id,
  children,
  className,
  delay = 0,
}: {
  id: string;
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const [first, done] = useFirstTime(id);
  return (
    <motion.div
      className={className}
      initial={first ? { opacity: 0, y: 14 } : false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: timing.reveal, ease, delay }}
      onAnimationComplete={done}
    >
      {children}
    </motion.div>
  );
}
