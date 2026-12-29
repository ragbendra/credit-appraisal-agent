"use client";

import useSWR from "swr";
import { Sheet } from "@/components/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { api } from "@/lib/api";
import { Jacket } from "./Jacket";
import { Ledger } from "./Ledger";

const DESK = "max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start";

/** Two sheets in the shape of the real ones, so nothing jumps. */
function Loading() {
  const sheet = "bg-paper border border-rule paper-sheet flex flex-col gap-gutter-lg";
  return (
    <div className={DESK} aria-busy="true" aria-label="Loading cases">
      <div className={`lg:col-span-8 p-gutter-xl ${sheet}`}>
        <Skeleton width="40%" height={32} />
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} width="100%" height={48} />
        ))}
      </div>
      <div className={`lg:col-span-4 p-gutter-lg ${sheet}`}>
        <Skeleton width="60%" height={28} />
        <Skeleton width="100%" height={220} />
      </div>
    </div>
  );
}

export function Cases() {
  const { data, error, mutate } = useSWR("cases", api.cases, {
    refreshInterval: (latest) =>
      latest?.some((c) => c.status === "queued" || c.status === "running") ? 1500 : 0,
  });
  // Kept outside the screen, so the choice survives moving between pages.
  const picked = useSWR<number>("selected-case", null);

  if (error && !data) {
    return (
      <Sheet>
        <ErrorState message={error.message} onRetry={() => mutate()} />
      </Sheet>
    );
  }
  if (!data) return <Loading />;
  if (data.length === 0) {
    return (
      <Sheet>
        <EmptyState title="No loan files yet">Start one with the New Case button.</EmptyState>
      </Sheet>
    );
  }
  const item = data.find((c) => c.id === picked.data) ?? data[0];
  return (
    <div className={DESK}>
      <Ledger
        cases={data}
        selected={item.id}
        onSelect={(id) => void picked.mutate(id, { revalidate: false })}
      />
      <Jacket item={item} />
    </div>
  );
}
