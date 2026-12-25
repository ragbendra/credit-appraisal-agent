"use client";

import { ErrorState } from "@/components/States";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="wrap" style={{ paddingTop: 24 }}>
      <ErrorState message={error.message} onRetry={reset} />
    </main>
  );
}
