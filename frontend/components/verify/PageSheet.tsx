"use client";

import { motion, useReducedMotion } from "motion/react";
import { type Ref, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { ease, timing } from "@/lib/motion";
import type { Source } from "@/lib/verify";

/** The real page, with the value marked where it was read. The page itself never changes. */
export function PageSheet({
  caseId,
  source,
  highlight,
  onMove,
}: {
  caseId: number;
  source: Source | null;
  /** The highlighted band, which the connector line starts from. */
  highlight: Ref<HTMLDivElement>;
  /** Called whenever the highlight may have moved. */
  onMove: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const url = source ? api.pageImage(caseId, source.document.id, source.page) : "";
  const [loaded, setLoaded] = useState("");
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  const ready = loaded === url;
  const box = source?.box;
  const top = box?.top;
  const still = useReducedMotion();

  // Bring the value into view inside the sheet. The window itself is not scrolled.
  useEffect(() => {
    const view = frame.current;
    if (!view || !ready || top === undefined) return;
    const y = (top / 100) * view.scrollHeight - view.clientHeight / 3;
    view.scrollTo({ top: y, behavior: still ? "auto" : "smooth" });
    onMove();
  }, [ready, url, top, still, onMove]);

  return (
    <article className="lg:col-span-7 lg:sticky lg:top-[128px] bg-paper border border-rule paper-sheet p-gutter-xl flex flex-col gap-gutter-md">
      <div className="border-b-2 border-ink-navy pb-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted block">
            SOURCE DOCUMENT
            {source && ` · PAGE ${source.page} OF ${source.pages}`}
          </span>
          <h2 className="font-headline text-headline-lg text-ink-navy">
            {source?.title ?? "No document"}
          </h2>
        </div>
        {source && (
          <span className="font-label text-label-sm uppercase text-ink-muted tabular-nums">
            {source.period || source.document.name}
          </span>
        )}
      </div>

      {!source && <p className="small muted">There is no page to show for this value.</p>}
      {source && !box && (
        <p className="small text-red-pencil" role="status">
          ! This value was not found on the page, so nothing is highlighted.
        </p>
      )}

      {source && failed === url && (
        <div className="flex flex-col items-start gap-gutter-sm" role="alert">
          <p className="small text-red-pencil">! The page image could not be loaded.</p>
          <Button
            onClick={() => {
              setFailed("");
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {source && failed !== url && (
        <div
          ref={frame}
          onScroll={onMove}
          className="w-full overflow-y-auto overflow-x-hidden lg:max-h-[calc(100vh-290px)] lg:min-h-[320px]"
          tabIndex={0}
          aria-label={`Page ${source.page} of ${source.document.name}`}
        >
          {/* The page's shape is reserved first, so nothing jumps when the image arrives. */}
          <div
            className="relative w-full"
            style={{ aspectRatio: `${source.size[0]} / ${source.size[1]}` }}
          >
            {!ready && (
              <div className="absolute inset-0 animate-pulse bg-rule-soft" aria-hidden="true" />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element -- the API renders this */}
            <img
              key={`${url}#${attempt}`}
              ref={(image) => {
                if (image?.complete && image.naturalWidth) setLoaded(url);
              }}
              src={url}
              alt={`Page ${source.page} of ${source.document.name}`}
              className={`absolute inset-0 h-full w-full ${ready ? "" : "opacity-0"}`}
              onLoad={() => {
                setLoaded(url);
                onMove();
              }}
              onError={() => setFailed(url)}
            />
            {ready && box && (
              <div key={`${url}${box.top}${box.left}`} aria-hidden="true">
                <motion.div
                  ref={highlight}
                  className="absolute left-0 right-0 origin-left bg-highlighter mix-blend-multiply opacity-50"
                  style={{ top: `${box.top}%`, height: `${box.height}%` }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: timing.highlight, ease }}
                  onAnimationComplete={onMove}
                />
                <motion.div
                  className="absolute border-2 border-ink-navy bg-highlighter mix-blend-multiply"
                  style={{
                    left: `${box.left}%`,
                    top: `${box.top}%`,
                    width: `${box.width}%`,
                    height: `${box.height}%`,
                  }}
                  initial={{ opacity: 0, scale: 1.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: timing.highlight, ease }}
                />
              </div>
            )}
          </div>
        </div>
      )}
      {source && !ready && failed !== url && (
        <span className="sr-only" role="status">
          Loading page
        </span>
      )}
    </article>
  );
}
