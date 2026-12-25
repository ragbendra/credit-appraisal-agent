"use client";

import { type ButtonHTMLAttributes, type MouseEvent, useRef, useState } from "react";
import styles from "./Button.module.css";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  variant?: "primary" | "secondary";
  /** Return a promise to show progress and ignore clicks until it settles. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
};

export function Button({ variant = "secondary", onClick, disabled, children, ...rest }: Props) {
  const [pending, setPending] = useState(false);
  const busy = useRef(false); // state alone updates too late to stop a double click

  async function click(event: MouseEvent<HTMLButtonElement>) {
    if (busy.current) return;
    const work = onClick?.(event);
    if (!work) return;
    busy.current = true;
    setPending(true);
    try {
      await work;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      {...rest}
      className={`${styles.button} ${styles[variant]}`}
      disabled={disabled || pending}
      aria-busy={pending}
      onClick={click}
    >
      {/* The label stays in place so the button does not change width. */}
      <span className={pending ? styles.hidden : undefined}>{children}</span>
      {pending && <span className={styles.spinner} role="status" aria-label="Working" />}
    </button>
  );
}
