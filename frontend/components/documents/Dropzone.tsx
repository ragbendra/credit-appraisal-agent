"use client";

import { motion } from "motion/react";
import { type DragEvent, useRef, useState } from "react";
import { api } from "@/lib/api";
import { refusal } from "@/lib/documents";
import { press, spring } from "@/lib/motion";

/** Choose or drop PDF files. They are sent one at a time. */
export function Dropzone({
  caseId,
  locked,
  onAdded,
}: {
  caseId: number;
  /** Why nothing can be uploaded now, or null when it can. */
  locked: string | null;
  onAdded: () => Promise<unknown>;
}) {
  const [over, setOver] = useState(false);
  const [sending, setSending] = useState<{ done: number; of: number } | null>(null);
  const [refused, setRefused] = useState<string[]>([]);
  const busy = useRef(false);
  const off = locked !== null || sending !== null;

  async function send(files: File[]) {
    if (busy.current || locked !== null || files.length === 0) return;
    busy.current = true;
    const problems: string[] = [];
    for (const [done, file] of files.entries()) {
      setSending({ done, of: files.length });
      const reason = refusal(file);
      try {
        if (reason) throw new Error(reason);
        await api.upload(caseId, file);
      } catch (error) {
        const message = error instanceof Error ? error.message : "It was not uploaded";
        problems.push(`${file.name}: ${message}`);
      }
    }
    setRefused(problems);
    await onAdded();
    setSending(null);
    busy.current = false;
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    void send([...event.dataTransfer.files]);
  }

  return (
    <section aria-labelledby="upload-heading" className="flex flex-col gap-gutter-md">
      <div className="flex items-center justify-between gap-gutter-sm">
        <h2 id="upload-heading" className="font-headline text-headline-lg text-ink-navy">
          Upload loan documents
        </h2>
        <span className="font-label text-label-sm uppercase text-ink-muted">PDF · MAX 5 MB</span>
      </div>

      <motion.label
        className={`group border-2 border-dashed border-ink-navy p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm transition-colors duration-state-change ease-state-change focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink-navy ${over ? "bg-highlighter" : "bg-rule-soft hover:bg-paper"} ${off ? "cursor-default" : "cursor-pointer"}`}
        animate={{ scale: over ? 1.02 : 1 }}
        whileTap={off ? undefined : { scale: 0.99 }}
        transition={spring}
        onDragOver={(e) => {
          e.preventDefault();
          if (!off) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <input
          type="file"
          className="sr-only"
          multiple
          accept="application/pdf,.pdf"
          aria-label="Select loan documents to upload"
          disabled={off}
          onChange={(e) => {
            void send([...(e.target.files ?? [])]);
            e.target.value = ""; // so the same file can be chosen again
          }}
        />
        <svg
          viewBox="0 0 24 24"
          className="h-8 w-8 text-ink-navy transition-transform duration-200 group-hover:-translate-y-1"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M6 3h8l4 4v14H6zM14 3v4h4M12 17v-6M9.5 13.5 12 11l2.5 2.5" />
        </svg>
        <span className="font-title text-title-md text-ink-navy">
          Drop bank statements, financial statements or GST summaries here
        </span>
        <span className="font-body text-body-sm text-ink-muted" role="status">
          {sending
            ? `Uploading ${sending.done + 1} of ${sending.of}…`
            : (locked ?? "Each file is checked and matched to the document list")}
        </span>
        {sending && (
          <span className="block h-1 w-48 bg-rule">
            <motion.span
              className="block h-full w-full origin-left bg-ink-navy"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: (sending.done + 1) / sending.of }}
            />
          </span>
        )}
        <motion.span
          className={`mt-gutter-xs inline-flex items-center px-gutter-md py-gutter-xs bg-paper border border-ink-navy font-label text-label-md uppercase tracking-wider text-ink-navy ${off ? "opacity-50" : ""}`}
          {...(off ? {} : press)}
        >
          Browse Desk Files
        </motion.span>
      </motion.label>

      {refused.length > 0 && (
        <ul role="alert" className="flex flex-col gap-gutter-xs">
          {refused.map((line) => (
            <motion.li
              key={line}
              className="font-label text-label-sm text-red-pencil"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
            >
              ! {line}
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  );
}
