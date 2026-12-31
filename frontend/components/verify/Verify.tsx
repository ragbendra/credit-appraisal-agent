"use client";

import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Button } from "@/components/Button";
import { Reveal } from "@/components/Reveal";
import { Sheet } from "@/components/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { api, ApiError } from "@/lib/api";
import { DEMO, DEMO_NOTE } from "@/lib/demo";
import { timing } from "@/lib/motion";
import { queue, source } from "@/lib/verify";
import { Connector, useLine } from "./Connector";
import { PageSheet } from "./PageSheet";
import { type Change, ValueCard } from "./ValueCard";

const DESK =
  "max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start relative";
const SHEET = "bg-paper border border-rule paper-sheet";
const PAGE = 20;

/** Two sheets in the shape of the real ones, so nothing jumps. */
function Loading() {
  return (
    <div className={DESK} aria-busy="true" aria-label="Loading values">
      <div className={`lg:col-span-7 p-gutter-xl flex flex-col gap-gutter-md ${SHEET}`}>
        <Skeleton width="55%" height={46} />
        <Skeleton width="100%" height={520} />
      </div>
      <div className={`lg:col-span-5 p-gutter-lg flex flex-col gap-gutter-md ${SHEET}`}>
        <Skeleton width="70%" height={40} />
        <Skeleton width="100%" height={190} />
        <Skeleton width="100%" height={190} />
      </div>
    </div>
  );
}

export function Verify({ caseId }: { caseId: number }) {
  const { mutate } = useSWRConfig();
  const shown = useSWR(["case", String(caseId)], () => api.case(caseId), {
    refreshInterval: (latest) =>
      latest && ["queued", "running"].includes(latest.status) ? 1500 : 0,
  });
  const data = shown.data;
  const read = data?.status === "review" || data?.status === "closed";
  const values = useSWR(read ? ["values", caseId, data.version] : null, () => api.values(caseId), {
    keepPreviousData: true,
  });

  if (shown.error && !data) {
    return (
      <Sheet>
        <ErrorState message={shown.error.message} onRetry={() => shown.mutate()} />
      </Sheet>
    );
  }
  if (!data) return <Loading />;
  if (!read) {
    const busy = data.status === "queued" || data.status === "running";
    return (
      <Sheet>
        <EmptyState title={busy ? "The documents are being read" : "Nothing to verify yet"}>
          {busy
            ? "Doubtful values will appear here when reading finishes."
            : "Upload the documents and run the case from the Documents tab."}
        </EmptyState>
      </Sheet>
    );
  }
  if (values.error && !values.data) {
    return (
      <Sheet>
        <ErrorState message={values.error.message} onRetry={() => values.mutate()} />
      </Sheet>
    );
  }
  if (!values.data) return <Loading />;

  const cards = queue(values.data);
  if (!cards.length) {
    return (
      <Sheet>
        <EmptyState title="✓ Nothing to verify">
          Every value passed the checks, so none needs confirming.
        </EmptyState>
      </Sheet>
    );
  }

  return (
    <Desk
      caseId={caseId}
      data={data}
      cards={cards}
      onSave={async (id, change) => {
        try {
          await api.changeValue(caseId, id, {
            ...change,
            version: data.version,
          });
        } catch (failure) {
          if (!(failure instanceof ApiError)) return "The server could not be reached.";
          if (failure.conflict) await mutate(["case", String(caseId)]);
          return failure.message;
        }
        await mutate(["case", String(caseId)]);
        return null;
      }}
    />
  );
}

function Desk({
  caseId,
  data,
  cards,
  onSave,
}: {
  caseId: number;
  data: Awaited<ReturnType<typeof api.case>>;
  cards: ReturnType<typeof queue>;
  onSave: (id: number, change: Change) => Promise<string | null>;
}) {
  // Start on the first value still in doubt.
  const [chosen, setChosen] = useState(() => (cards.find((c) => c.open) ?? cards[0]).id);
  const [most, setMost] = useState(PAGE);
  const [saving, setSaving] = useState(false);
  const selected = cards.find((c) => c.id === chosen) ?? cards[0];
  const open = cards.filter((c) => c.open).length;
  const closed = data.status === "closed";

  const { workspace, highlight, cards: nodes, line, measure } = useLine(selected.id);
  const at = source(selected.value, data.documents);
  const visible = cards.filter((card, index) => index < most || card.id === selected.id);

  return (
    <div ref={workspace} className={DESK}>
      <Connector line={at?.box ? line : null} drawn={selected.id} />
      <PageSheet caseId={caseId} source={at} highlight={highlight} onMove={measure} />
      <aside className={`lg:col-span-5 p-gutter-lg flex flex-col gap-gutter-md ${SHEET}`}>
        <div className="border-b-2 border-ink-navy pb-gutter-sm flex items-center justify-between gap-gutter-sm">
          <div>
            <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted block">
              EXTRACTION REVIEW
            </span>
            <h2 className="font-headline text-headline-md text-ink-navy">Doubtful values queue</h2>
          </div>
          <span
            className={`inline-flex items-center px-gutter-sm py-0.5 border font-label text-label-sm uppercase tabular-nums ${
              open
                ? "bg-red-pencil-tint text-red-pencil border-red-pencil"
                : "bg-stamp-green-tint text-stamp-green border-stamp-green"
            }`}
            role="status"
          >
            {open ? `! ${open} TO VERIFY` : "✓ ALL SETTLED"}
          </span>
        </div>
        {DEMO && <p className="small muted">{DEMO_NOTE}</p>}
        {closed && !DEMO && (
          <p className="small muted">The case is closed, so values can no longer be changed.</p>
        )}

        {visible.map((card, index) => (
          <Reveal
            key={card.id}
            id={`verify-card-${card.id}`}
            delay={Math.min(index, 8) * timing.stagger}
            onShown={measure}
          >
            <ValueCard
              ref={(node) => {
                if (node) nodes.current.set(card.id, node);
                else nodes.current.delete(card.id);
              }}
              card={card}
              selected={card.id === selected.id}
              locked={closed}
              saving={saving}
              onSelect={() => setChosen(card.id)}
              onStep={(by) => {
                const next = visible[visible.indexOf(card) + by];
                if (next) nodes.current.get(next.id)?.focus();
              }}
              onSave={async (change) => {
                setSaving(true);
                try {
                  return await onSave(card.id, change);
                } finally {
                  setSaving(false);
                }
              }}
              onResize={measure}
            />
          </Reveal>
        ))}
        {cards.length > visible.length && (
          <Button size="md" onClick={() => setMost(most + PAGE)}>
            Show more ({cards.length - visible.length})
          </Button>
        )}
      </aside>
    </div>
  );
}
