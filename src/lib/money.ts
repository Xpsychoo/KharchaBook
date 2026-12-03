/**
 * All amounts are whole paise (1 rupee = 100 paise), so totals never drift
 * the way floating-point rupees do (0.1 + 0.2 !== 0.3).
 */

export const MAX_AMOUNT = 10_00_00_000_00; // ₹10 crore per expense

const formatters = new Map<number, Intl.NumberFormat>();

function formatter(fraction: number) {
  let f = formatters.get(fraction);
  if (!f) {
    f = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: fraction,
      maximumFractionDigits: fraction,
    });
    formatters.set(fraction, f);
  }
  return f;
}

/** ₹1,250 or ₹1,250.50 — decimals only when there are paise. */
export function formatINR(paise: number): string {
  return formatter(paise % 100 === 0 ? 0 : 2).format(paise / 100);
}

/** Parses user input such as "1,250.5" or "₹ 80" into paise. Returns null when it isn't a number. */
export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]|rs\.?/gi, "");
  if (!/^-?\d*\.?\d*$/.test(cleaned) || !/\d/.test(cleaned)) return null;
  const value = Math.round(Number(cleaned) * 100);
  if (!Number.isFinite(value) || Math.abs(value) > MAX_AMOUNT) return null;
  return value;
}

/** Plain rupee string for inputs and UPI links: 1250.50, 80 */
export function toRupeeInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

/** Short form for chart axes and tight spaces: ₹950, ₹12.5K, ₹3.2L, ₹1.4Cr */
export function formatCompact(paise: number): string {
  const r = Math.abs(paise) / 100;
  const sign = paise < 0 ? "-" : "";
  const fmt = (n: number, unit: string) => `${sign}₹${Number(n.toFixed(n < 10 ? 1 : 0))}${unit}`;
  if (r >= 1_00_00_000) return fmt(r / 1_00_00_000, "Cr");
  if (r >= 1_00_000) return fmt(r / 1_00_000, "L");
  if (r >= 1_000) return fmt(r / 1_000, "K");
  return `${sign}₹${Math.round(r)}`;
}
