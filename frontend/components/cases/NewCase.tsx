"use client";

import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { DEMO, DEMO_NOTE } from "@/lib/demo";
import { ease, press, timing } from "@/lib/motion";

/** The "New Case" button in the header, and its dialog. */
export function NewCase() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-gutter-sm">
      {DEMO && <span className="font-body text-body-sm text-ink-muted">{DEMO_NOTE}</span>}
      <motion.button
        type="button"
        disabled={DEMO}
        onClick={() => setOpen(true)}
        className="disabled:opacity-50 group inline-flex items-center gap-gutter-xs bg-ink-navy text-paper border border-ink-navy px-gutter-md py-gutter-sm rounded-none transition-colors duration-state-change ease-state-change hover:bg-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-navy"
        {...(DEMO ? {} : press)}
      >
        <svg
          viewBox="0 0 16 16"
          className="h-4 w-4 transition-transform duration-200 group-hover:rotate-90"
          aria-hidden="true"
        >
          <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.75" />
        </svg>
        <span className="font-label text-label-md uppercase tracking-wider">New Case</span>
      </motion.button>
      <AnimatePresence>{open && <Dialog onClose={() => setOpen(false)} />}</AnimatePresence>
    </div>
  );
}

function Dialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const { mutate } = useSWRConfig();

  // A modal dialog keeps the keyboard inside it until it closes.
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    input.current?.focus(); // start in the field, not on the close button
    return () => node?.close();
  }, []);

  async function create() {
    if (busy.current) return;
    if (!name.trim()) return setProblem("Enter the business name.");
    busy.current = true;
    setProblem(null);
    try {
      const made = await api.createCase(name.trim());
      await mutate("cases");
      await mutate("selected-case", made.id, { revalidate: false });
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The case could not be created.");
    } finally {
      busy.current = false;
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void create();
  }

  return (
    <motion.dialog
      ref={dialog}
      aria-labelledby="new-case-title"
      className="fixed inset-0 z-50 m-0 border-0 h-full max-h-none w-full max-w-none flex items-center justify-center bg-ink-navy/40 p-gutter-lg backdrop:bg-transparent"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: timing.dialog, ease }}
      onCancel={(event) => {
        event.preventDefault(); // Escape: let it fade out first
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <motion.div
        className="w-full max-w-[540px] bg-paper border-2 border-ink-navy paper-sheet p-gutter-xl flex flex-col gap-gutter-md text-ink-navy text-left"
        initial={{ y: 24, scale: 0.97 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 12, scale: 0.98 }}
        transition={{ duration: timing.dialog, ease }}
      >
        <div className="border-b-2 border-ink-navy pb-gutter-sm flex items-start justify-between gap-gutter-md">
          <div>
            <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted block">
              NEW LOAN FILE
            </span>
            <h2 id="new-case-title" className="font-headline text-headline-md text-ink-navy">
              New case
            </h2>
          </div>
          <motion.button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="px-gutter-sm py-gutter-xs border border-rule bg-paper text-ink-navy font-label text-label-md hover:border-ink-navy rounded-none"
            {...press}
          >
            ×
          </motion.button>
        </div>

        <form className="flex flex-col gap-gutter-md" noValidate onSubmit={submit}>
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="nc-business-name"
              className="font-label text-label-sm uppercase text-ink-muted"
            >
              Business name <span className="text-red-pencil">*</span>
            </label>
            <input
              id="nc-business-name"
              type="text"
              required
              ref={input}
              maxLength={500}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setProblem(null);
              }}
              placeholder="e.g. Patel Hardware & Mill Stores"
              aria-invalid={problem !== null}
              className="w-full border border-ink-navy bg-paper px-gutter-sm py-gutter-sm font-body text-body-sm text-ink-navy rounded-none focus:outline-none focus:ring-1 focus:ring-ink-navy"
            />
          </div>

          <p className="border-l-2 border-ink-navy bg-rule-soft px-gutter-sm py-gutter-xs font-body text-body-sm text-ink-muted">
            The amount requested, PAN, years in business and expected yearly sales are read from the
            uploaded application form.
          </p>

          {problem && (
            <motion.p
              role="alert"
              className="font-label text-label-sm text-red-pencil"
              initial={{ x: 0 }}
              animate={{ x: [0, -6, 6, -3, 0] }}
            >
              ! {problem}
            </motion.p>
          )}

          <div className="border-t border-rule pt-gutter-md flex items-center justify-end gap-gutter-sm">
            <Button size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button size="md" variant="primary" onClick={create}>
              Create case
            </Button>
          </div>
        </form>
      </motion.div>
    </motion.dialog>
  );
}
