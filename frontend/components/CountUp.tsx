"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { rupees } from "@/lib/format";
import { ease, timing } from "@/lib/motion";
import { useFirstTime } from "@/lib/once";

/** A rupee figure that counts up the first time it is seen. */
export function CountUp({ id, amount }: { id: string; amount: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const still = useReducedMotion();
  const [first, done] = useFirstTime(id);
  const final = rupees(String(amount));

  useEffect(() => {
    const node = ref.current;
    if (!node || !inView || !first || still) return;
    const controls = animate(0, amount, {
      duration: timing.count,
      ease,
      onUpdate: (n) => (node.textContent = rupees(String(Math.round(n)))),
      onComplete: done,
    });
    return () => {
      controls.stop();
      node.textContent = final;
    };
  }, [inView, first, still, amount, final, done]);

  // Screen readers get the real figure, not the numbers passing by.
  return (
    <>
      <span key={final} ref={ref} aria-hidden="true">
        {final}
      </span>
      <span className="sr-only">{final}</span>
    </>
  );
}
