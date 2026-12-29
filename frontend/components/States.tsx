import type { ReactNode } from "react";
import { Button } from "./Button";

/** A grey bar the size of the text that will replace it. */
export function Skeleton({ width, height = 20 }: { width: number | string; height?: number }) {
  return (
    <span
      className="inline-block align-middle animate-pulse bg-rule"
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-gutter-sm">
      <h2 className="headline">{title}</h2>
      {children && <div className="small muted">{children}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => unknown }) {
  return (
    <div
      className="flex flex-col items-start gap-gutter-sm border-l-4 border-red-pencil bg-red-pencil-tint p-gutter-md"
      role="alert"
    >
      <h2 className="headline">! Something went wrong</h2>
      <p className="small">{message}</p>
      {onRetry && <Button onClick={async () => void (await onRetry())}>Try again</Button>}
    </div>
  );
}
