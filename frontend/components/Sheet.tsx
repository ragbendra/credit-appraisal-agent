import type { ReactNode } from "react";

/** A sheet of paper on the desk. */
export function Sheet({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section
      className="max-w-[1360px] mx-auto bg-paper border border-rule paper-sheet p-gutter-xl"
      aria-label={label}
    >
      {children}
    </section>
  );
}
