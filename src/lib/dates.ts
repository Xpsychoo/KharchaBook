/**
 * Dates are plain local calendar days as "YYYY-MM-DD" strings. They sort and
 * compare as strings, and never shift by a day across time zones the way
 * Date objects at midnight UTC do.
 */

export type ISODate = string;
export type PeriodKind = "week" | "month" | "year";

export interface Period {
  kind: PeriodKind;
  /** First day, inclusive. */
  start: ISODate;
  /** Last day, inclusive. */
  end: ISODate;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local noon, so adding days never lands on the wrong date around DST changes. */
export function fromISO(iso: ISODate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12);
}

export function isValidISO(v: unknown): v is ISODate {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = fromISO(v);
  return toISO(d) === v && d.getFullYear() >= 1900 && d.getFullYear() <= 2200;
}

export function today(): ISODate {
  return toISO(new Date());
}

export function addDays(iso: ISODate, n: number): ISODate {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(year, month1, 0).getDate();
}

/** Weeks start on Monday. */
export function startOfWeek(iso: ISODate): ISODate {
  const day = (fromISO(iso).getDay() + 6) % 7;
  return addDays(iso, -day);
}

export function periodOf(kind: PeriodKind, iso: ISODate): Period {
  const [y, m] = iso.split("-").map(Number) as [number, number];
  if (kind === "week") {
    const start = startOfWeek(iso);
    return { kind, start, end: addDays(start, 6) };
  }
  if (kind === "month") return { kind, start: `${y}-${pad(m)}-01`, end: `${y}-${pad(m)}-${pad(daysInMonth(y, m))}` };
  return { kind, start: `${y}-01-01`, end: `${y}-12-31` };
}

export function shiftPeriod(p: Period, n: number): Period {
  if (p.kind === "week") return periodOf("week", addDays(p.start, 7 * n));
  const [y, m] = p.start.split("-").map(Number) as [number, number];
  if (p.kind === "year") return periodOf("year", `${y + n}-01-01`);
  const d = new Date(y, m - 1 + n, 1, 12);
  return periodOf("month", toISO(d));
}

export function inPeriod(iso: ISODate, p: Period): boolean {
  return iso >= p.start && iso <= p.end;
}

export function periodDays(p: Period): ISODate[] {
  const out: ISODate[] = [];
  for (let d = p.start; d <= p.end; d = addDays(d, 1)) out.push(d);
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function monthName(month1: number, long = false): string {
  return (long ? MONTHS_LONG : MONTHS)[month1 - 1]!;
}

export function weekday(iso: ISODate): string {
  return WEEKDAYS[fromISO(iso).getDay()]!;
}

/** "3 Dec", or "3 Dec 2025" when not in `currentYear`. */
export function shortDate(iso: ISODate, currentYear?: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return `${d} ${monthName(m)}${currentYear !== undefined && y !== currentYear ? ` ${y}` : ""}`;
}

/** "Today", "Yesterday", "Wed, 3 Dec", "Wed, 3 Dec 2025" */
export function friendlyDate(iso: ISODate, todayIso: ISODate): string {
  if (iso === todayIso) return "Today";
  if (iso === addDays(todayIso, -1)) return "Yesterday";
  return `${weekday(iso)}, ${shortDate(iso, Number(todayIso.slice(0, 4)))}`;
}

export function periodLabel(p: Period, todayIso: ISODate): string {
  const current = periodOf(p.kind, todayIso);
  const [y, m] = p.start.split("-").map(Number) as [number, number];
  if (p.kind === "year") return p.start === current.start ? `This year · ${y}` : String(y);
  if (p.kind === "month") {
    if (p.start === current.start) return `This month · ${monthName(m)}`;
    return `${monthName(m, true)}${y !== Number(todayIso.slice(0, 4)) ? ` ${y}` : ""}`;
  }
  if (p.start === current.start) return "This week";
  if (p.start === shiftPeriod(current, -1).start) return "Last week";
  const thisYear = Number(todayIso.slice(0, 4));
  const [, em, ed] = p.end.split("-").map(Number) as [number, number, number];
  const [, , sd] = p.start.split("-").map(Number) as [number, number, number];
  return m === em ? `${sd}–${ed} ${monthName(m)}${y !== thisYear ? ` ${y}` : ""}` : `${shortDate(p.start, thisYear)} – ${shortDate(p.end, thisYear)}`;
}

/** "last week", "last month", "last year" — or the previous period's name. */
export function previousLabel(kind: PeriodKind): string {
  return kind === "week" ? "the week before" : kind === "month" ? "the month before" : "the year before";
}
