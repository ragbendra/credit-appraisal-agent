"use client";

import { useMemo } from "react";
import useSWR, { useSWRConfig } from "swr";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Sheet } from "@/components/Sheet";
import { api, ApiError } from "@/lib/api";
import { DEMO, DEMO_NOTE } from "@/lib/demo";
import { viewFindings } from "@/lib/findings";
import { OnceScope } from "@/lib/once";
import type { CaseDetail } from "@/lib/types";
import { Desk } from "./Desk";

const STEPS: Record<string, string> = {
  queued: "Waiting for the worker",
  reading: "Reading the documents",
  sorting: "Sorting the bank transactions",
  documents: "Waiting for documents",
  memo: "Writing the draft memo",
};

/** Two sheets in the shape of the real ones, so nothing jumps. */
function Loading() {
  const sheet = "bg-paper border border-rule paper-sheet p-gutter-xl flex flex-col gap-gutter-lg";
  return (
    <div
      className="max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start"
      aria-busy="true"
      aria-label="Loading findings"
    >
      <div className={`lg:col-span-7 ${sheet}`}>
        <Skeleton width="45%" height={110} />
        <Skeleton width="100%" height={220} />
        <Skeleton width="100%" height={140} />
      </div>
      <div className={`lg:col-span-5 ${sheet}`}>
        <Skeleton width="60%" height={28} />
        <Skeleton width="100%" height={360} />
      </div>
    </div>
  );
}

function Waiting({ data }: { data: CaseDetail }) {
  return (
    <Sheet>
      <div role="status">
        <EmptyState
          title={
            data.status === "draft" ? "Not processed yet" : (STEPS[data.step ?? ""] ?? "Working")
          }
        >
          {data.status === "draft"
            ? "Findings appear after the documents are uploaded and processed."
            : "This page updates by itself."}
        </EmptyState>
      </div>
    </Sheet>
  );
}

export function Findings({ caseId }: { caseId: number }) {
  const { mutate } = useSWRConfig();
  const shown = useSWR(["case", String(caseId)], () => api.case(caseId), {
    refreshInterval: (latest) =>
      latest && ["queued", "running"].includes(latest.status) ? 1500 : 0,
  });
  const ready = shown.data && ["review", "closed"].includes(shown.data.status);
  const version = ready ? shown.data!.version : null;
  const findings = useSWR(
    version === null ? null : ["findings", caseId, version],
    () => api.findings(caseId),
    { keepPreviousData: true },
  );
  const transactions = useSWR(
    version === null ? null : ["transactions", caseId, version],
    () => api.transactions(caseId),
    { keepPreviousData: true },
  );
  const view = useMemo(
    () => findings.data && transactions.data && viewFindings(findings.data, transactions.data),
    [findings.data, transactions.data],
  );

  const error = shown.error ?? findings.error ?? transactions.error;
  if (error && !view) {
    const retry = () => Promise.all([shown.mutate(), findings.mutate(), transactions.mutate()]);
    return (
      <Sheet>
        <ErrorState message={error.message} onRetry={retry} />
      </Sheet>
    );
  }
  if (!shown.data) return <Loading />;
  if (shown.data.status === "error") {
    return (
      <Sheet>
        <ErrorState message={shown.data.error ?? "Processing failed."} />
      </Sheet>
    );
  }
  if (!ready) return <Waiting data={shown.data} />;
  if (!view) return <Loading />;

  async function dismiss(flagKey: string, reason: string) {
    try {
      await api.dismissFlag(caseId, flagKey, { version: shown.data!.version, reason });
    } catch (failure) {
      // Someone else changed the case: show what it is now.
      if (failure instanceof ApiError && failure.conflict) await shown.mutate();
      throw failure;
    }
    await mutate(["case", String(caseId)]);
  }

  return (
    <OnceScope value={String(caseId)}>
      <Desk
        view={view}
        onDismiss={dismiss}
        locked={DEMO ? DEMO_NOTE : shown.data.status === "review" ? null : "The case is closed."}
      />
    </OnceScope>
  );
}
