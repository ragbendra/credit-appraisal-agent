"use client";

import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, useRef, useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/Button";
import { api } from "@/lib/api";
import { DEMO } from "@/lib/demo";
import { ease, timing } from "@/lib/motion";
import type { PolicyAnswer } from "@/lib/types";

/** A question about the lending policy. The answer names the clauses it rests on. */
export function AskPolicy() {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState<{ question: string; reply: PolicyAnswer } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const saved = useSWR(DEMO ? "policy-answers" : null, api.savedAnswers);

  function show(text: string, reply: PolicyAnswer) {
    setAsked({ question: text, reply });
    setOpen(null);
  }

  async function ask() {
    const text = question.trim();
    setProblem(null);
    if (!text) return setProblem("Type a question first.");
    try {
      show(text, await api.askPolicy(text));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "It could not be asked.");
    }
  }

  // Enter presses the button, so it locks and shows progress in the same way.
  function enter(event: FormEvent) {
    event.preventDefault();
    submit.current?.click();
  }

  const clause = asked?.reply.clauses.find((c) => c.id === open);

  return (
    <section aria-labelledby="ask-policy" className="flex flex-col gap-gutter-sm">
      <h2 id="ask-policy" className="font-headline text-headline-md text-ink-navy">
        Ask the policy
      </h2>
      <form className="flex gap-gutter-xs" noValidate onSubmit={enter}>
        <input
          type="text"
          maxLength={500}
          disabled={DEMO}
          value={question}
          onChange={(e) => {
            setQuestion(e.target.value);
            setProblem(null);
          }}
          aria-label="Your question about the lending policy"
          placeholder="e.g. What current ratio is needed?"
          className="min-w-0 flex-1 border border-ink-navy bg-paper px-gutter-sm py-gutter-xs font-body text-body-sm text-ink-navy rounded-none disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-ink-navy"
        />
        <Button ref={submit} size="md" variant="primary" disabled={DEMO} onClick={ask}>
          Ask
        </Button>
      </form>

      {DEMO && (
        <>
          <p className="small muted">
            Read-only demo: typing a question is off. These are saved answers.
          </p>
          {saved.error && <p className="small text-red-pencil">! No saved answers were found.</p>}
          <div className="flex flex-wrap gap-gutter-xs">
            {saved.data?.map((item) => (
              <Button
                key={item.question}
                aria-pressed={asked?.question === item.question}
                onClick={() => show(item.question, item)}
              >
                {item.question}
              </Button>
            ))}
          </div>
        </>
      )}

      {problem && (
        <p role="alert" className="font-label text-label-sm text-red-pencil">
          ! {problem}
        </p>
      )}

      <div aria-live="polite">
        {asked && (
          <motion.div
            key={asked.question}
            className="border-l-2 border-ink-navy bg-rule-soft p-gutter-sm flex flex-col gap-gutter-xs"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: timing.dialog, ease }}
          >
            <p className="font-label text-label-sm uppercase text-ink-muted">{asked.question}</p>
            <p className="font-body text-body-md text-ink-navy text-pretty">{asked.reply.answer}</p>
            <div className="flex flex-wrap gap-gutter-xs">
              {asked.reply.clauses.map((c) => (
                <Button
                  key={c.id}
                  aria-expanded={open === c.id}
                  onClick={() => setOpen(open === c.id ? null : c.id)}
                >
                  Clause {c.id} · {c.title}
                </Button>
              ))}
            </div>
            <AnimatePresence initial={false}>
              {clause && (
                <motion.p
                  key={clause.id}
                  className="whitespace-pre-line font-body text-body-sm text-ink-muted overflow-hidden"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: timing.dialog, ease }}
                >
                  {clause.text}
                </motion.p>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </div>
    </section>
  );
}
