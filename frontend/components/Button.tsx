"use client";

import { type HTMLMotionProps, motion } from "motion/react";
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { press } from "@/lib/motion";

// Class names as in the Stitch buttons.
const BASE =
  "relative px-gutter-sm py-gutter-xs border border-ink-navy font-label text-label-sm uppercase rounded-none";
const VARIANTS = {
  primary: "bg-ink-navy text-paper hover:bg-ink-muted",
  secondary: "bg-paper text-ink-navy hover:bg-rule-soft",
};

type Props = Omit<HTMLMotionProps<"button">, "onClick" | "children"> & {
  children?: ReactNode;
  variant?: keyof typeof VARIANTS;
  /** Return a promise to show progress and ignore clicks until it settles. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
};

export function Button({
  variant = "secondary",
  onClick,
  disabled,
  className = "",
  children,
  ...rest
}: Props) {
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

  const off = disabled || pending;
  return (
    <motion.button
      type="button"
      {...rest}
      {...(off ? {} : press)}
      className={`${BASE} ${VARIANTS[variant]} ${disabled ? "opacity-50" : ""} ${className}`}
      disabled={off}
      aria-busy={pending}
      onClick={click}
    >
      {/* The label stays in place so the button does not change width. */}
      <span className={pending ? "invisible" : undefined}>{children}</span>
      {pending && (
        <span
          className="absolute inset-0 m-auto h-3 w-3 animate-spin rounded-full border-2 border-current border-r-transparent"
          role="status"
          aria-label="Working"
        />
      )}
    </motion.button>
  );
}
