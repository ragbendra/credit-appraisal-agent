import type { ReactNode } from "react";

/** The ruled heading of each sheet beside the memo. */
export function SheetHead({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-b-2 border-ink-navy pb-gutter-sm flex items-center justify-between gap-gutter-sm">
      <div>
        <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted block">
          {eyebrow}
        </span>
        <h2 id={id} className="font-headline text-headline-md text-ink-navy">
          {title}
        </h2>
      </div>
      {children}
    </div>
  );
}
