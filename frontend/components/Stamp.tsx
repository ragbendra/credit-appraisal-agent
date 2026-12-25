"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { ease, timing } from "@/lib/motion";
import { RESULTS } from "@/lib/results";
import type { Result } from "@/lib/types";
import styles from "./Stamp.module.css";

const landed = new Set<string>(); // the stamp lands once, not on every return to a tab

/** The system result as an ink stamp. `id` names what is stamped, such as "case-4-v7". */
export function Stamp({ id, result, note }: { id: string; result: Result; note?: string }) {
  const [first] = useState(() => !landed.has(id));
  const { text, tone } = RESULTS[result];
  return (
    <div>
      <div className={`label muted ${styles.heading}`}>System result</div>
      <motion.div
        className={`${styles.stamp} ${styles[tone]}`}
        style={{ rotate: -4 }}
        initial={first ? { opacity: 0, scale: 1.25 } : false}
        animate={{ opacity: 1, scale: first ? [1.25, 0.96, 1] : 1 }}
        transition={{ duration: timing.stamp, ease }}
        onAnimationComplete={() => landed.add(id)}
      >
        <span className={text.length > 8 ? styles.long : styles.word}>{text}</span>
        {note && <span className="label">{note}</span>}
      </motion.div>
    </div>
  );
}
