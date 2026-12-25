import type { ReactNode } from "react";
import styles from "./Tag.module.css";

const MARKS = { pass: "✓", refer: "!", review: "○" };

/** A margin mark. The symbol says the same as the colour. */
export function Tag({ tone, children }: { tone: keyof typeof MARKS; children: ReactNode }) {
  return (
    <span className={`${styles.tag} ${styles[tone]}`}>
      <span aria-hidden="true">{MARKS[tone]}</span> {children}
    </span>
  );
}
