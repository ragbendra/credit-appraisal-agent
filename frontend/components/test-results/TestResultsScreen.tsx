"use client";

import saved from "@/data/test-results.json";
import { Reveal } from "@/components/Reveal";
import { baselineRows, heading, rows, searchRows, type TestResults } from "@/lib/testResults";
import { Failures } from "./Failures";
import { HEAD, MetricsTable } from "./MetricsTable";

const data = saved as TestResults;

export function TestResultsScreen() {
  const { badge, note } = heading(data);
  const baseline = baselineRows(data);
  return (
    <div className="max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
      <article className="lg:col-span-7 bg-paper border border-rule paper-sheet p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="border-b-2 border-ink-navy pb-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-lg text-ink-navy">
              Audit rule &amp; extraction metrics
            </h2>
            <p className="font-body text-body-sm text-ink-muted tabular-nums">{note}</p>
          </div>
          <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 bg-rule-soft text-ink-navy border border-ink-navy font-label text-label-sm uppercase tabular-nums">
            {badge}
          </span>
        </div>

        {data.warnings.length > 0 && (
          <ul className="border-l-4 border-red-pencil bg-red-pencil-tint p-gutter-md" role="alert">
            {data.warnings.map((warning) => (
              <li key={warning} className="font-body text-body-sm text-ink-navy">
                ! {warning}
              </li>
            ))}
          </ul>
        )}

        <MetricsTable id="test-measures" columns="Measure" rows={rows(data)} />

        <Reveal id="test-search">
          <MetricsTable id="test-search-rows" columns="Policy search" rows={searchRows(data)} />
        </Reveal>

        <Reveal id="test-baseline">
          {baseline.length === 0 ? (
            <p className="font-body text-body-sm text-ink-muted">○ Baseline comparison: not run.</p>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-ink-navy">
                  <th scope="col" className={`pr-gutter-md ${HEAD}`}>
                    Against one large prompt
                  </th>
                  <th scope="col" className={`px-gutter-md text-right ${HEAD}`}>
                    This system
                  </th>
                  <th scope="col" className={`pl-gutter-md text-right ${HEAD}`}>
                    Baseline
                  </th>
                </tr>
              </thead>
              <tbody>
                {baseline.map((row) => (
                  <tr key={row.id} className="border-b border-rule hover:bg-rule-soft">
                    <td className="py-gutter-md pr-gutter-md font-body text-body-md text-ink-navy">
                      {row.label}
                    </td>
                    <td className="py-gutter-md px-gutter-md text-right font-title text-title-md text-ink-navy tabular-nums">
                      {row.product}
                    </td>
                    <td className="py-gutter-md pl-gutter-md text-right font-body text-body-md text-ink-muted tabular-nums">
                      {row.baseline}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Reveal>
      </article>
      <Failures data={data} />
    </div>
  );
}
