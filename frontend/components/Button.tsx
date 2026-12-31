"use client";

import { type HTMLMotionProps, motion } from "motion/react";
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { press } from "@/lib/motion";

// Class names as in the Stitch buttons.
const BASE = "relative border font-label uppercase rounded-none";
const SIZES = {
  sm: "px-gutter-sm py-gutter-xs text-label-sm",
  md: "px-gutter-md py-gutter-sm text-label-md tracking-wider",
};
const VARIANTS = {
  primary: "border-ink-navy bg-ink-navy text-paper hover:bg-ink-muted",
  secondary: "border-ink-navy bg-paper text-ink-navy hover:bg-rule-soft",
  confirm:
    "border-stamp-green bg-stamp-green-tint text-stamp-green hover:bg-stamp-green hover:text-paper",
  warn: "border-red-pencil bg-red-pencil-tint text-red-pencil hover:bg-red-pencil hover:text-paper",
};

type Props = Omit<HTMLMotionProps<"button">, "onClick" | "children"> & {
  children?: ReactNode;
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** Return a promise to show progress and ignore clicks until it settles. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
};

export function Button({
  variant = "secondary",
  size = "sm",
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
      className={`${BASE} ${SIZES[size]} ${VARIANTS[variant]} ${disabled ? "opacity-50" : ""} ${className}`}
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
