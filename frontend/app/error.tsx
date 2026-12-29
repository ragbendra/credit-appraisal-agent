"use client";

import { ErrorState } from "@/components/States";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex-1 px-gutter-lg py-gutter-lg">
      <ErrorState message={error.message} onRetry={reset} />
    </main>
  );
}
