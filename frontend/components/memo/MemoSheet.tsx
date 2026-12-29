"use client";

import { motion } from "motion/react";
import { Reveal } from "@/components/Reveal";
import { rupees } from "@/lib/format";
import { lift, timing } from "@/lib/motion";
import { type Citation, rowId, sentenceId } from "@/lib/memo";
import { RESULTS } from "@/lib/results";
import type { Memo, MemoSection } from "@/lib/types";

const BADGES = {
  pass: ["✓", "bg-stamp-green-tint text-stamp-green border-stamp-green"],
  refer: ["!", "bg-red-pencil-tint text-red-pencil border-red-pencil"],
  review: ["○", "bg-paper text-ink-navy border-ink-navy"],
};

/** The highlighter sweeps across what was chosen. */
const sweep = (on: boolean) => ({
  backgroundImage: "linear-gradient(#FFE45C, #FFE45C)",
  backgroundRepeat: "no-repeat",
  backgroundSize: on ? "100% 100%" : "0% 100%",
  transition: `background-size ${timing.highlight}s, border-color ${timing.press}s`,
});

interface Choice {
  chosen: string | null;
  onChoose: (id: string) => void;
}

function Sentences({ section, chosen, onChoose }: Choice & { section: MemoSection }) {
  return (
    <p className="font-body text-body-md text-ink-navy leading-relaxed text-pretty">
      {section.sentences.map((sentence, index) => {
        const id = sentenceId(section.id, index);
        const on = chosen === id;
        if (!sentence.sources.length) return <span key={id}>{sentence.text} </span>;
        return (
          <span key={id}>
            <motion.button
              type="button"
              aria-pressed={on}
              onClick={() => onChoose(id)}
              className={`text-left inline text-ink-navy px-gutter-xs border-b cursor-pointer ${on ? "font-semibold border-ink-navy" : "border-rule hover:bg-rule-soft"}`}
              style={sweep(on)}
              {...lift}
            >
              {sentence.text}
            </motion.button>{" "}
          </span>
        );
      })}
    </p>
  );
}

function Table({ section, chosen, onChoose }: Choice & { section: MemoSection }) {
  if (!section.rows.length) {
    // A section with sentences has already said why there is nothing to list.
    return section.sentences.length ? null : (
      <p className="font-body text-body-sm text-ink-muted">○ Nothing to list.</p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse border-t border-rule">
        <thead>
          <tr className="border-b border-rule">
            {section.columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="py-gutter-xs px-gutter-xs text-left font-label text-label-sm uppercase text-ink-muted"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.rows.map((row, index) => {
            const id = rowId(section.id, index);
            const on = chosen === id;
            const linked = row.sources.length > 0;
            return (
              <tr
                key={id}
                className={`border-b border-rule-soft ${linked ? "cursor-pointer hover:bg-rule-soft" : ""}`}
                style={sweep(on)}
                onClick={linked ? () => onChoose(id) : undefined}
              >
                {row.cells.map((cell, at) => (
                  <td
                    key={at}
                    className="py-gutter-sm px-gutter-xs font-body text-body-sm text-ink-navy tabular-nums align-top"
                  >
                    {/* The first cell is the button, so the row works from the keyboard. */}
                    {at === 0 && linked ? (
                      <button
                        type="button"
                        aria-pressed={on}
                        className="text-left border-b border-rule"
                      >
                        {cell}
                      </button>
                    ) : (
                      cell
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Questions({ section, chosen, onChoose }: Choice & { section: MemoSection }) {
  if (!section.sentences.length) {
    return <p className="font-body text-body-sm text-ink-muted">○ No open questions.</p>;
  }
  return (
    <ol className="flex flex-col border-t border-rule">
      {section.sentences.map((question, index) => {
        const id = sentenceId(section.id, index);
        const on = chosen === id;
        return (
          <li key={id} className="border-b border-rule-soft">
            <motion.button
              type="button"
              aria-pressed={on}
              onClick={() => onChoose(id)}
              className="w-full py-gutter-sm flex items-baseline gap-gutter-sm text-left hover:bg-rule-soft"
              style={sweep(on)}
              {...lift}
            >
              <span className="font-label text-label-sm text-red-pencil tabular-nums shrink-0">
                Q{index + 1}
              </span>
              <span className="font-body text-body-sm text-ink-navy text-pretty">
                {question.text}
              </span>
            </motion.button>
          </li>
        );
      })}
    </ol>
  );
}

export function MemoSheet({
  memo,
  amount,
  period,
  caseId,
  cited,
  chosen,
  onChoose,
}: Choice & {
  memo: Memo;
  amount: string | null;
  period: string;
  caseId: number;
  cited: Citation[];
}) {
  const result = RESULTS[memo.result];
  const [mark, colours] = BADGES[result.tone];
  const facts = [
    ["Facility", "Working capital limit"],
    ["Requested", rupees(amount)],
    ["Case", `#${caseId}`],
    ["Audit period", period],
  ];
  return (
    <article className="lg:col-span-7 bg-paper border border-rule paper-sheet p-gutter-xl flex flex-col gap-gutter-lg">
      <div className="border-b-2 border-ink-navy pb-gutter-md flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm uppercase tracking-wider text-ink-muted">
            CREDIT APPRAISAL MEMORANDUM · DRAFT
          </span>
          <h2 className="font-headline text-headline-lg text-ink-navy">
            {memo.name}
            {amount && ` — ${rupees(amount)}`}
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 border font-label text-label-sm uppercase ${colours}`}
        >
          {mark} {result.text}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-gutter-lg gap-y-gutter-xs border-b border-rule pb-gutter-md">
        {facts.map(([term, detail]) => (
          <div
            key={term}
            className="flex flex-wrap items-baseline justify-between border-b border-rule-soft py-gutter-xs"
          >
            <dt className="font-label text-label-sm uppercase text-ink-muted">{term}</dt>
            <dd className="font-body text-body-sm text-ink-navy tabular-nums">{detail}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-gutter-lg">
        {memo.sections.map((section, index) => {
          const questions = section.id === "questions";
          return (
            <Reveal key={section.id} id={`memo-${section.id}`}>
              <section
                className={`flex flex-col gap-gutter-sm ${index ? "border-t border-rule pt-gutter-md" : ""}`}
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h3 className="font-headline text-headline-md text-ink-navy">
                    {questions ? section.title : `${index + 1}. ${section.title}`}
                  </h3>
                  {questions && (
                    <span className="font-label text-label-sm uppercase text-red-pencil tabular-nums">
                      {section.sentences.length} open
                    </span>
                  )}
                </div>
                {questions ? (
                  <Questions section={section} chosen={chosen} onChoose={onChoose} />
                ) : (
                  <>
                    {section.sentences.length > 0 && (
                      <Sentences section={section} chosen={chosen} onChoose={onChoose} />
                    )}
                    {section.columns.length > 0 && (
                      <Table section={section} chosen={chosen} onChoose={onChoose} />
                    )}
                  </>
                )}
              </section>
            </Reveal>
          );
        })}
      </div>

      <div className="border-t border-rule pt-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
        <span className="font-label text-label-sm text-ink-muted uppercase">
          CLICK ANY UNDERLINED SENTENCE TO INSPECT SOURCES
        </span>
        <span className="font-label text-label-sm text-ink-navy tabular-nums uppercase">
          {cited.length} citations linked
        </span>
      </div>
    </article>
  );
}
