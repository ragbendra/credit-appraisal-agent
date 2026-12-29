"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Sheet } from "@/components/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { api, ApiError } from "@/lib/api";
import { DEMO, DEMO_NOTE } from "@/lib/demo";
import { citations, evidence, period } from "@/lib/memo";
import { OnceScope } from "@/lib/once";
import type { CaseDetail, DecisionKind, Memo as MemoData } from "@/lib/types";
import { DecisionBox } from "./DecisionBox";
import { History } from "./History";
import { MemoSheet } from "./MemoSheet";
import { Sources } from "./Sources";

const GRID = "max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start";
const PAPER = "bg-paper border border-rule paper-sheet p-gutter-lg flex flex-col gap-gutter-lg";

function Loading() {
  return (
    <div className={GRID} aria-busy="true" aria-label="Loading the memo">
      <div className={`lg:col-span-7 ${PAPER}`}>
        <Skeleton width="60%" height={48} />
        <Skeleton width="100%" height={70} />
        <Skeleton width="100%" height={420} />
      </div>
      <div className={`lg:col-span-5 ${PAPER}`}>
        <Skeleton width="70%" height={28} />
        <Skeleton width="100%" height={240} />
      </div>
    </div>
  );
}

/** Why there is no memo yet. */
function NotReady({ data }: { data: CaseDetail }) {
  const href = `/cases/${data.id}`;
  const [title, note, link] =
    data.status === "draft"
      ? ["Not processed yet", "The memo is written after the documents are processed.", "documents"]
      : data.unverified > 0
        ? ["Waiting on doubtful values", "Settle them first, then the memo is written.", "verify"]
        : DEMO
          ? ["No memo for this case", "None was saved in this demo.", null]
          : ["Writing the draft memo", "This page updates by itself.", null];
  return (
    <Sheet>
      <div role="status">
        <EmptyState title={title as string}>
          {note}{" "}
          {link && (
            <Link href={`${href}/${link}`} className="text-ink-navy underline">
              Open {link === "verify" ? "Verify" : "Documents"}
            </Link>
          )}
        </EmptyState>
      </div>
    </Sheet>
  );
}

export function Memo({ caseId }: { caseId: number }) {
  const { mutate } = useSWRConfig();
  const [picked, setPicked] = useState<string | null>(null);
  const shown = useSWR(["case", String(caseId)], () => api.case(caseId), {
    refreshInterval: (latest) =>
      latest && ["queued", "running"].includes(latest.status) ? 1500 : 0,
  });
  const ready = shown.data && ["review", "closed"].includes(shown.data.status);
  const version = ready ? shown.data!.version : null;
  const key = (name: string) => (version === null ? null : [name, caseId, version]);
  // "Not written yet" is an answer, not an error: SWR stops polling after an error.
  const written = () =>
    api.memo(caseId).catch((failure) => {
      if (failure instanceof ApiError && failure.status === 404) return null;
      throw failure;
    });
  const memo = useSWR(key("memo"), written, {
    keepPreviousData: true,
    // It can arrive a little after the case is ready.
    refreshInterval: (latest) => (latest || DEMO || shown.data?.unverified ? 0 : 1500),
  });
  const values = useSWR(key("values"), () => api.values(caseId), { keepPreviousData: true });
  const transactions = useSWR(key("transactions"), () => api.transactions(caseId), {
    keepPreviousData: true,
  });
  // The log grows without the version moving, when the memo is written.
  const audit = useSWR(
    memo.data ? ["audit", caseId, version, memo.data.sections.length] : null,
    () => api.audit(caseId),
  );

  const cited = useMemo(() => (memo.data ? citations(memo.data) : []), [memo.data]);
  const chosen = cited.find((c) => c.id === picked) ?? cited[0] ?? null;
  const items = useMemo(
    () => (chosen ? evidence(chosen.sources, values.data ?? [], transactions.data ?? []) : []),
    [chosen, values.data, transactions.data],
  );

  const error = shown.error ?? memo.error ?? values.error ?? transactions.error;
  if (error && !(memo.data && values.data && transactions.data)) {
    const retry = () =>
      Promise.all([shown.mutate(), memo.mutate(), values.mutate(), transactions.mutate()]);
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
  if (!ready || memo.data === null) return <NotReady data={shown.data} />;
  if (!memo.data || !values.data || !transactions.data) return <Loading />;
  const data: MemoData = memo.data;

  async function decide(decision: DecisionKind, reason: string) {
    try {
      await api.decide(caseId, { version: data.version, decision, reason });
    } catch (failure) {
      // Someone else changed the case: show what it is now.
      if (failure instanceof ApiError && failure.conflict) await shown.mutate();
      throw failure;
    }
    await mutate(["case", String(caseId)]);
  }

  return (
    <OnceScope value={String(caseId)}>
      <div className={GRID}>
        <MemoSheet
          memo={data}
          amount={shown.data.amount_requested}
          period={period(transactions.data)}
          caseId={caseId}
          cited={cited}
          chosen={chosen?.id ?? null}
          onChoose={setPicked}
        />
        <aside className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <Sources chosen={chosen} items={items} />
          <DecisionBox
            recorded={data.decision}
            locked={DEMO ? DEMO_NOTE : null}
            onDecide={decide}
          />
          <History events={audit.data} problem={audit.error?.message} onRetry={audit.mutate} />
        </aside>
      </div>
    </OnceScope>
  );
}
