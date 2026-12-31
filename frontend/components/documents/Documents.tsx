"use client";

import useSWR, { useSWRConfig } from "swr";
import { Sheet } from "@/components/Sheet";
import { ErrorState, Skeleton } from "@/components/States";
import { api, ApiError } from "@/lib/api";
import { DEMO, DEMO_NOTE } from "@/lib/demo";
import { viewDocuments } from "@/lib/documents";
import { Checklist } from "./Checklist";
import { Dropzone } from "./Dropzone";
import { Process } from "./Process";
import { Register } from "./Register";

const DESK = "max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start";
const SHEET = "bg-paper border border-rule paper-sheet";

/** Two sheets in the shape of the real ones, so nothing jumps. */
function Loading() {
  return (
    <div className={DESK} aria-busy="true" aria-label="Loading documents">
      <div className={`lg:col-span-7 p-gutter-xl flex flex-col gap-gutter-lg ${SHEET}`}>
        <Skeleton width="55%" height={32} />
        <Skeleton width="100%" height={190} />
        <Skeleton width="100%" height={200} />
      </div>
      <div className={`lg:col-span-5 p-gutter-lg flex flex-col gap-gutter-md ${SHEET}`}>
        <Skeleton width="70%" height={28} />
        <Skeleton width="100%" height={320} />
      </div>
    </div>
  );
}

export function Documents({ caseId }: { caseId: number }) {
  const { mutate } = useSWRConfig();
  const shown = useSWR(["case", String(caseId)], () => api.case(caseId), {
    refreshInterval: (latest) =>
      latest && ["queued", "running"].includes(latest.status) ? 1500 : 0,
  });
  const data = shown.data;
  const ready = data?.status === "review" || data?.status === "closed";
  // Only used to mark the files; the screen does not wait for them.
  const values = useSWR(ready ? ["values", caseId, data.version] : null, () => api.values(caseId));
  const findings = useSWR(ready ? ["findings", caseId, data.version] : null, () =>
    api.findings(caseId),
  );

  if (shown.error && !data) {
    return (
      <Sheet>
        <ErrorState message={shown.error.message} onRetry={() => shown.mutate()} />
      </Sheet>
    );
  }
  if (!data) return <Loading />;

  const view = viewDocuments(data, values.data, findings.data);
  const locked = DEMO
    ? DEMO_NOTE
    : data.status === "closed"
      ? "The case is closed, so it takes no more files."
      : data.status === "queued" || data.status === "running"
        ? "The case is being processed. Upload after it finishes."
        : null;
  const refresh = () => mutate(["case", String(caseId)]);

  async function run() {
    try {
      await api.run(caseId, data!.version);
    } catch (failure) {
      if (failure instanceof ApiError && failure.conflict) await refresh();
      throw failure;
    }
    await refresh();
  }

  return (
    <div className={DESK}>
      <article className={`lg:col-span-7 p-gutter-xl flex flex-col gap-section ${SHEET}`}>
        <Dropzone caseId={caseId} locked={locked} onAdded={refresh} />
        <Process data={data} onRun={run} />
        <Register rows={view.rows} />
      </article>
      <Checklist items={view.items} missing={view.missing} note={view.note} />
    </div>
  );
}
