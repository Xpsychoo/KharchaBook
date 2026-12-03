import {
  addDays,
  daysBetween,
  fromISO,
  inPeriod,
  monthName,
  periodDays,
  periodOf,
  shiftPeriod,
  shortDate,
  weekday,
  type ISODate,
  type Period,
} from "./dates";
import { formatINR } from "./money";
import type { Data, Expense, Method } from "./model";

export function sum(list: Expense[]): number {
  return list.reduce((a, e) => a + e.amount, 0);
}

export interface Filter {
  period?: Period;
  from?: ISODate;
  to?: ISODate;
  category?: string;
  tag?: string;
  /** Only expenses with no tags. */
  untagged?: boolean;
  method?: Method;
  query?: string;
}

export function filterExpenses(list: Expense[], f: Filter): Expense[] {
  const q = f.query?.trim().toLowerCase();
  return list.filter(
    (e) =>
      (!f.period || inPeriod(e.date, f.period)) &&
      (!f.from || e.date >= f.from) &&
      (!f.to || e.date <= f.to) &&
      (!f.category || e.category === f.category) &&
      (!f.tag || e.tags.includes(f.tag)) &&
      (!f.untagged || e.tags.length === 0) &&
      (!f.method || e.method === f.method) &&
      (!q || e.note.toLowerCase().includes(q) || e.tags.some((t) => t.includes(q)) || String(e.amount / 100).includes(q)),
  );
}

export interface Group {
  key: string;
  total: number;
  count: number;
}

export function byCategory(list: Expense[]): Group[] {
  return groupBy(list, (e) => [e.category]);
}

/** Totals per tag. An expense with two tags counts toward both; untagged expenses are left out. */
export function byTag(list: Expense[]): Group[] {
  return groupBy(list, (e) => e.tags);
}

function groupBy(list: Expense[], keys: (e: Expense) => string[]): Group[] {
  const m = new Map<string, Group>();
  for (const e of list) {
    for (const k of keys(e)) {
      const g = m.get(k) ?? { key: k, total: 0, count: 0 };
      g.total += e.amount;
      g.count++;
      m.set(k, g);
    }
  }
  return [...m.values()].sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
}

export interface Point {
  key: string;
  /** Full label for tooltips: "Wed, 3 Dec", "March 2026" */
  label: string;
  /** Axis label: "3", "Wed", "Mar" */
  short: string;
  total: number;
}

/** Spending per day (week and month views) or per month (year view). */
export function series(list: Expense[], p: Period): Point[] {
  if (p.kind === "year") {
    const year = p.start.slice(0, 4);
    const totals = new Array<number>(12).fill(0);
    for (const e of list) if (inPeriod(e.date, p)) totals[Number(e.date.slice(5, 7)) - 1]! += e.amount;
    return totals.map((total, i) => ({ key: `${year}-${String(i + 1).padStart(2, "0")}`, label: `${monthName(i + 1, true)} ${year}`, short: monthName(i + 1), total }));
  }
  const totals = dailyTotals(list, p);
  return periodDays(p).map((d) => {
    const wd = weekday(d);
    return { key: d, label: `${wd}, ${shortDate(d)}`, short: p.kind === "week" ? wd : String(Number(d.slice(8))), total: totals.get(d) ?? 0 };
  });
}

export function dailyTotals(list: Expense[], p?: Period): Map<ISODate, number> {
  const m = new Map<ISODate, number>();
  for (const e of list) if (!p || inPeriod(e.date, p)) m.set(e.date, (m.get(e.date) ?? 0) + e.amount);
  return m;
}

/** Totals for each month a tag (or any filtered list) spans, oldest first, filling empty months. */
export function monthlySeries(list: Expense[], maxMonths = 24): Point[] {
  if (!list.length) return [];
  const dates = list.map((e) => e.date).sort();
  let p = periodOf("month", dates[0]!);
  const last = periodOf("month", dates[dates.length - 1]!);
  const months: Period[] = [];
  while (p.start <= last.start) {
    months.push(p);
    p = shiftPeriod(p, 1);
  }
  return months.slice(-maxMonths).map((m) => {
    const [y, mo] = m.start.split("-").map(Number) as [number, number];
    const total = sum(list.filter((e) => inPeriod(e.date, m)));
    return { key: m.start.slice(0, 7), label: `${monthName(mo, true)} ${y}`, short: `${monthName(mo)}${months.length > 12 ? ` ${String(y).slice(2)}` : ""}`, total };
  });
}

/** Days of the period that have passed (all of them for a past period, none for a future one). */
export function elapsedDays(p: Period, todayIso: ISODate): number {
  if (todayIso < p.start) return 0;
  if (todayIso > p.end) return daysBetween(p.start, p.end) + 1;
  return daysBetween(p.start, todayIso) + 1;
}

export interface Summary {
  total: number;
  count: number;
  /**
   * Spending in the previous period, for comparison. For a period still in progress, only the same
   * number of days (1–3 Nov when today is 3 Dec). Null when tracking didn't cover the previous period.
   */
  previous: number | null;
  /** True when `previous` covers only part of the previous period. */
  partial: boolean;
  /** The whole previous period's spending, or null when not comparable. */
  previousFull: number | null;
  /** Average per elapsed day, in whole rupees. */
  perDay: number;
  /** Projected total for a period still in progress. */
  projected: number | null;
}

/**
 * A comparison is only fair if expenses were being tracked for the whole previous period:
 * two New Year expenses last year shouldn't make this year look "3000% higher".
 */
export function comparable(list: Expense[], previous: Period): boolean {
  let first: ISODate | null = null;
  for (const e of list) if (first === null || e.date < first) first = e.date;
  return first !== null && first <= previous.start;
}

/** The previous period's expenses, cut to the same number of days when `p` is still running. */
function previousSlice(list: Expense[], p: Period, todayIso: ISODate): { expenses: Expense[]; partial: boolean; all: Expense[] } {
  const prev = shiftPeriod(p, -1);
  const all = list.filter((e) => inPeriod(e.date, prev));
  const running = todayIso >= p.start && todayIso < p.end;
  if (!running) return { expenses: all, partial: false, all };
  const cutoff = addDays(prev.start, elapsedDays(p, todayIso) - 1);
  return { expenses: all.filter((e) => e.date <= cutoff), partial: cutoff < prev.end, all };
}

export function summarize(list: Expense[], p: Period, todayIso: ISODate): Summary {
  const cur = list.filter((e) => inPeriod(e.date, p));
  const total = sum(cur);
  const days = elapsedDays(p, todayIso);
  const length = daysBetween(p.start, p.end) + 1;
  const running = todayIso >= p.start && todayIso < p.end;
  const ok = comparable(list, shiftPeriod(p, -1));
  const prev = previousSlice(list, p, todayIso);
  return {
    total,
    count: cur.length,
    previous: ok ? sum(prev.expenses) : null,
    partial: prev.partial,
    previousFull: ok ? sum(prev.all) : null,
    perDay: days ? Math.round(total / days / 100) * 100 : 0,
    projected: running && days >= Math.min(5, length / 2) && total > 0 ? Math.round((total / days) * length) : null,
  };
}

export type InsightTone = "good" | "warn" | "info";

export interface Insight {
  tone: InsightTone;
  text: string;
}

const pct = (a: number, b: number) => Math.round((Math.abs(a - b) / b) * 100);

/** Plain-language observations about a period, worked out on the device. */
export function insights(data: Data, p: Period, todayIso: ISODate): Insight[] {
  const names = new Map(data.categories.map((c) => [c.id, c.name]));
  const name = (id: string) => names.get(id) ?? "Other";
  const cur = data.expenses.filter((e) => inPeriod(e.date, p));
  if (!cur.length) return [];
  const prevSlice = previousSlice(data.expenses, p, todayIso);
  const canCompare = comparable(data.expenses, shiftPeriod(p, -1));
  const prev = prevSlice.expenses;
  const total = sum(cur);
  const sameTime = prevSlice.partial ? `this time last ${p.kind}` : `last ${p.kind}`;
  const unit = p.kind;
  const out: Insight[] = [];

  // Budgets (month view): anything over or close to its limit comes first.
  if (p.kind === "month") {
    for (const g of byCategory(cur)) {
      const budget = data.budgets.categories[g.key];
      if (!budget) continue;
      if (g.total > budget) out.push({ tone: "warn", text: `${name(g.key)} is over budget by ${formatINR(g.total - budget)}.` });
      else if (g.total >= budget * 0.8) out.push({ tone: "warn", text: `${name(g.key)} has used ${Math.round((g.total / budget) * 100)}% of its ${formatINR(budget)} budget.` });
    }
  }

  // The biggest change in a category compared with the previous period.
  const prevByCat = new Map(byCategory(prev).map((g) => [g.key, g.total]));
  let jump: { key: string; up: number; was: number } | null = null;
  for (const g of canCompare ? byCategory(cur) : []) {
    const was = prevByCat.get(g.key) ?? 0;
    if (was >= 50000 && g.total - was >= 50000 && g.total > was * 1.2 && (!jump || g.total - was > jump.up)) jump = { key: g.key, up: g.total - was, was };
  }
  if (jump) out.push({ tone: "warn", text: `You spent ${pct(jump.was + jump.up, jump.was)}% more on ${name(jump.key)} than ${sameTime}.` });

  // Share of the top category.
  const top = byCategory(cur)[0];
  if (top && total > 0 && top.total / total >= 0.3 && cur.length >= 3) {
    out.push({ tone: "info", text: `${name(top.key)} is ${Math.round((top.total / total) * 100)}% of your spending this ${unit}.` });
  }

  // Weekend versus weekday spending (needs a few weeks of days to mean anything).
  if (p.kind !== "week") {
    const days = periodDays(p).filter((d) => d <= todayIso);
    const daily = dailyTotals(cur);
    let we = 0;
    let wd = 0;
    let weDays = 0;
    let wdDays = 0;
    for (const d of days) {
      const dow = fromISO(d).getDay();
      const t = daily.get(d) ?? 0;
      if (dow === 0 || dow === 6) {
        we += t;
        weDays++;
      } else {
        wd += t;
        wdDays++;
      }
    }
    if (weDays >= 4 && wdDays >= 10 && wd > 0) {
      const ratio = we / weDays / (wd / wdDays);
      if (ratio >= 1.5) out.push({ tone: "info", text: `You spend ${ratio.toFixed(1)}× more per day on weekends than on weekdays.` });
    }
  }

  // Overall change versus the previous period, for a finished period or a projection for this one.
  const s = summarize(data.expenses, p, todayIso);
  if (s.projected !== null && s.previousFull) {
    const more = s.projected > s.previousFull;
    out.push({
      tone: more ? "warn" : "good",
      text: `At this pace you'll spend about ${formatINR(roundTo(s.projected))} this ${unit}, ${more ? "more" : "less"} than ${formatINR(s.previousFull)} last ${unit}.`,
    });
  } else if (s.projected === null && todayIso > p.end && s.previous && total !== s.previous) {
    const more = total > s.previous;
    out.push({ tone: more ? "warn" : "good", text: `${pct(total, s.previous)}% ${more ? "more" : "less"} than the ${unit} before.` });
  }

  // No-spend days.
  if (p.kind !== "year") {
    const days = periodDays(p).filter((d) => d <= todayIso);
    const daily = dailyTotals(cur);
    const free = days.filter((d) => !daily.has(d)).length;
    if (free >= 3) out.push({ tone: "good", text: `${free} no-spend days this ${unit}.` });
  }

  return out.slice(0, 4);
}

function roundTo(paise: number): number {
  const step = paise >= 10_00_000 ? 10_000 : 1_000; // nearest ₹100 above ₹10K, else ₹10
  return Math.round(paise / step) * step;
}

export interface YearHighlights {
  total: number;
  count: number;
  topCategory: Group | null;
  topTag: Group | null;
  biggestMonth: Point | null;
  biggestDay: { date: ISODate; total: number } | null;
  biggestExpense: Expense | null;
  /** Longest run of consecutive days with no expenses, within the part of the year that has passed. */
  longestNoSpend: number;
  activeDays: number;
}

export function yearHighlights(list: Expense[], year: number, todayIso: ISODate): YearHighlights {
  const p = periodOf("year", `${year}-01-01`);
  const cur = list.filter((e) => inPeriod(e.date, p));
  const months = series(cur, p);
  const daily = dailyTotals(cur);
  let biggestDay: { date: ISODate; total: number } | null = null;
  for (const [date, total] of daily) if (!biggestDay || total > biggestDay.total) biggestDay = { date, total };

  // Count the no-spend streak only from the first expense of the year, so an empty January before
  // someone started using the app isn't a "streak".
  let longest = 0;
  const first = cur.map((e) => e.date).sort()[0];
  if (first) {
    const last = todayIso < p.end ? todayIso : p.end;
    let run = 0;
    for (let d = first; d <= last; d = addDays(d, 1)) {
      run = daily.has(d) ? 0 : run + 1;
      longest = Math.max(longest, run);
    }
  }

  const topMonth = months.reduce<Point | null>((best, m) => (m.total > 0 && (!best || m.total > best.total) ? m : best), null);
  return {
    total: sum(cur),
    count: cur.length,
    topCategory: byCategory(cur)[0] ?? null,
    topTag: byTag(cur)[0] ?? null,
    biggestMonth: topMonth,
    biggestDay,
    biggestExpense: cur.reduce<Expense | null>((b, e) => (!b || e.amount > b.amount ? e : b), null),
    longestNoSpend: longest,
    activeDays: daily.size,
  };
}

/** Distinct tags ordered by how often they're used, for suggestions. */
export function tagUsage(list: Expense[]): string[] {
  const n = new Map<string, number>();
  for (const e of list) for (const t of e.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}
