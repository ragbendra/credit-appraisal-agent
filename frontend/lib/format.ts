// Amounts arrive as exact decimal text. Grouping is Indian: 1,00,000.

function groups(digits: string): string {
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  return head ? `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${tail}` : tail;
}

/** "-4250000.5" becomes "−₹42,50,001". Missing is shown as missing, never as zero. */
export function rupees(value: string | null | undefined, paise = false): string {
  const match = value?.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!match) return "—";
  const [, minus, whole, fraction = ""] = match;
  const scale = paise ? 100n : 1n;
  const places = paise ? 2 : 0;
  // Whole-number arithmetic, rounding half up, so no amount passes through a float.
  const kept = BigInt(whole + fraction.padEnd(places, "0").slice(0, places));
  const units = kept + (Number(fraction[places] ?? "0") >= 5 ? 1n : 0n);
  const integer = groups((units / scale).toString());
  const decimals = paise ? `.${(units % scale).toString().padStart(2, "0")}` : "";
  return `${minus && units > 0n ? "−" : ""}₹${integer}${decimals}`;
}

/** A ratio such as "1.0833" as "1.08x". */
export function times(value: string | null): string {
  return value === null ? "—" : `${Number(value).toFixed(2)}x`;
}

/** A share such as "0.286" as "28.6%". */
export function percent(value: string | null): string {
  return value === null ? "—" : `${(Number(value) * 100).toFixed(1)}%`;
}

/** Exact amounts in paise, for adding and subtracting without floats. */
export function paise(value: string): bigint {
  const [, minus, whole, fraction = ""] = value.match(/^(-?)(\d+)(?:\.(\d+))?$/) ?? [];
  const size = BigInt((whole ?? "0") + fraction.padEnd(2, "0").slice(0, 2));
  return minus ? -size : size;
}

export function fromPaise(value: bigint): string {
  const size = value < 0n ? -value : value;
  const fraction = (size % 100n).toString().padStart(2, "0");
  return `${value < 0n ? "-" : ""}${size / 100n}.${fraction}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
MONTHS.push("Jul", "Aug", "Sep", "Oct", "Nov", "Dec");

/** "2026-03-05" as "05 Mar". */
export function dayMonth(day: string): string {
  return `${day.slice(8, 10)} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
}

export function monthName(month: number): string {
  return MONTHS[month - 1];
}
