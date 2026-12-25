"use client";

// Temporary: shows the design system so it can be checked. Removed with stage 11e.

import { useState } from "react";
import { Button } from "@/components/Button";
import { Sheet } from "@/components/Sheet";
import { Stamp } from "@/components/Stamp";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import { Tag } from "@/components/Tag";
import { rupees } from "@/lib/format";
import { RESULTS } from "@/lib/results";
import type { Result } from "@/lib/types";

const wait = () => new Promise((resolve) => setTimeout(resolve, 1500));

export default function PreviewPage() {
  const [clicks, setClicks] = useState(0);
  return (
    <div style={{ display: "grid", gap: 24, gridTemplateColumns: "62fr 38fr" }}>
      <Sheet label="Results and table">
        <div style={{ display: "grid", gap: 32 }}>
          <h2 className="headline-lg">Design system preview</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 32 }}>
            {(Object.keys(RESULTS) as Result[]).map((result) => (
              <Stamp key={result} id={`preview-${result}`} result={result} />
            ))}
          </div>
          <table className="ledger">
            <thead>
              <tr>
                <th>Example row</th>
                <th className="amount">Amount</th>
                <th className="amount">Margin</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Passing</td>
                <td className="amount">{rupees("13150000")}</td>
                <td className="amount">
                  <Tag tone="pass">Pass</Tag>
                </td>
              </tr>
              <tr data-highlight>
                <td>Highlighted</td>
                <td className="amount">{rupees("-42500")}</td>
                <td className="amount">
                  <Tag tone="refer">Refer</Tag>
                </td>
              </tr>
              <tr>
                <td>Missing value</td>
                <td className="amount">{rupees(null)}</td>
                <td className="amount">
                  <Tag tone="review">Review</Tag>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Sheet>
      <Sheet label="Buttons and states">
        <div style={{ display: "grid", gap: 24, justifyItems: "start" }}>
          <Button
            variant="primary"
            onClick={async () => {
              setClicks((n) => n + 1);
              await wait();
            }}
          >
            Save slowly
          </Button>
          <span className="small muted">Times it ran: {clicks}</span>
          <Button onClick={() => setClicks(0)}>Reset</Button>
          <Button disabled>Disabled</Button>
          <Skeleton width={240} />
          <EmptyState title="Nothing here yet">An empty list looks like this.</EmptyState>
          <ErrorState message="An error looks like this." onRetry={wait} />
        </div>
      </Sheet>
    </div>
  );
}
