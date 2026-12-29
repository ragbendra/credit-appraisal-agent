// The money trail waterfall, in the coordinates of the design (viewBox 700 x 225).

const TOP = 35;
const BASE = 180;
const MIN_HEIGHT = 5; // so a small amount can still be seen

export interface Bar {
  label: string;
  amount: number;
  x: number;
  y: number;
  height: number;
  /** Where the dashed line leaves this bar for the next one. */
  end: number;
  kind: "total" | "removed" | "adjusted";
}

export function waterfall(
  total: number,
  removed: { label: string; amount: number }[],
  adjusted: number,
): Bar[] {
  const scale = (amount: number) => (amount / total) * (BASE - TOP);
  const round = (n: number) => Math.round(n * 10) / 10;
  const bars: Bar[] = [
    {
      label: "Total credits",
      amount: total,
      x: 42,
      y: TOP,
      height: BASE - TOP,
      end: TOP,
      kind: "total",
    },
  ];
  let y = TOP;
  removed.forEach((step, index) => {
    const next = y + scale(step.amount); // not rounded, so steps do not drift
    bars.push({
      ...step,
      x: 174 + index * 132,
      y: round(y),
      height: Math.max(MIN_HEIGHT, round(scale(step.amount))),
      end: round(next),
      kind: "removed",
    });
    y = next;
  });
  bars.push({
    label: "Adjusted credits",
    amount: adjusted,
    x: 570,
    y: round(y),
    height: round(BASE - y),
    end: round(y),
    kind: "adjusted",
  });
  return bars;
}

export function share(amount: number, total: number): string {
  return `${((amount / total) * 100).toFixed(1)}%`;
}
