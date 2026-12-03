"use client";

import { useMemo, useState } from "react";
import { friendlyDate, inPeriod, periodLabel, periodOf, shiftPeriod, shortDate, type ISODate, type PeriodKind } from "@/lib/dates";
import { formatCompact, formatINR } from "@/lib/money";
import { sortExpenses } from "@/lib/model";
import { byCategory, byTag, dailyTotals, insights, series, sum, summarize, yearHighlights } from "@/lib/stats";
import { useApp } from "./AppContext";
import { BarChart, BarList, CalendarHeat } from "./Charts";
import { GroupedExpenses } from "./ExpenseRow";
import { Button, Card, cn, Empty, Icon, IconButton, Segmented } from "./ui";

const KINDS: { id: PeriodKind; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

export function Overview() {
  const { data, today, period, setPeriod, category, openAdd, showExpenses, showTag } = useApp();
  const [picked, setPicked] = useState<{ period: string; key: string | null }>({ period: "", key: null });
  const selected = picked.period === period.start + period.kind ? picked.key : null;
  const select = (key: string | null) => setPicked({ period: period.start + period.kind, key });

  const inP = useMemo(() => sortExpenses(data.expenses.filter((e) => inPeriod(e.date, period))), [data.expenses, period]);
  const s = useMemo(() => summarize(data.expenses, period, today), [data.expenses, period, today]);
  const points = useMemo(() => series(inP, period), [inP, period]);
  const cats = byCategory(inP);
  const tags = byTag(inP);
  const untagged = sum(inP.filter((e) => e.tags.length === 0));
  const tips = useMemo(() => insights(data, period, today), [data, period, today]);
  const current = periodOf(period.kind, today);
  const atLatest = period.start >= current.start;


  if (!data.expenses.length) return <Welcome />;

  const change = s.previous ? Math.round(((s.total - s.previous) / s.previous) * 100) : null;
  const prevName = s.partial ? `this time last ${period.kind}` : `last ${period.kind}`;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <Brand />
        <span className="text-xs font-medium text-slate-500">{friendlyDate(today, today)} · {shortDate(today)}</span>
      </header>

      <Segmented label="Period" value={period.kind} options={KINDS} onChange={(k) => setPeriod(periodOf(k, inPeriod(today, period) ? today : period.start))} />

      <section className="hero relative overflow-hidden rounded-3xl p-5 text-white shadow-lg" aria-label="Total spent">
        <div className="flex items-center justify-between">
          <IconButton label="Previous period" className="text-white/80 hover:bg-white/15 hover:text-white" onClick={() => setPeriod(shiftPeriod(period, -1))}>
            <Icon.Back />
          </IconButton>
          <p className="text-sm font-semibold text-white/85">{periodLabel(period, today)}</p>
          <IconButton label="Next period" className="text-white/80 hover:bg-white/15 hover:text-white disabled:opacity-30" disabled={atLatest} onClick={() => setPeriod(shiftPeriod(period, 1))}>
            <Icon.Chevron />
          </IconButton>
        </div>
        <p className="mt-2 text-center text-4xl font-extrabold tracking-tight tabular-nums">{formatINR(s.total)}</p>
        <p className="mt-1 text-center text-sm text-white/75">
          {s.count} expense{s.count === 1 ? "" : "s"}
          {s.perDay > 0 && period.kind !== "week" && ` · ${formatINR(s.perDay)}/day`}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-semibold">
          {change !== null && (
            <span className="rounded-full bg-white/15 px-2.5 py-1">
              {change === 0 ? "Same as" : `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}% ${change > 0 ? "more than" : "less than"}`} {prevName}
            </span>
          )}
          {s.projected !== null && <span className="rounded-full bg-white/15 px-2.5 py-1">On track for {formatCompact(s.projected)}</span>}
        </div>
      </section>

      <Card>
        <h2 className="font-bold text-slate-900">{period.kind === "year" ? "By month" : "By day"}</h2>
        <BarChart
          label={`Spending ${period.kind === "year" ? "per month" : "per day"}`}
          points={points}
          selected={selected}
          onSelect={select}
          highlight={period.kind === "year" ? today.slice(0, 7) : today}
          action={
            period.kind === "year"
              ? (p) => (
                  <button type="button" className="text-xs font-bold text-brand-700" onClick={() => setPeriod(periodOf("month", `${p.key}-01`))}>
                    Open month →
                  </button>
                )
              : (p) => (
                  <button type="button" className="text-xs font-bold text-brand-700" onClick={() => openAdd({ date: p.key })}>
                    + Add
                  </button>
                )
          }
        />
      </Card>

      {period.kind === "month" && <MonthCalendar period={period} />}

      {tips.length > 0 && (
        <Card>
          <h2 className="flex items-center gap-1.5 font-bold text-slate-900">
            <Icon.Sparkle width={18} height={18} className="text-brand-600" /> Insights
          </h2>
          <ul className="mt-2 space-y-2">
            {tips.map((t) => (
              <li key={t.text} className="flex gap-2 text-sm text-slate-700">
                <span
                  aria-hidden="true"
                  className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", t.tone === "warn" ? "bg-amber-500" : t.tone === "good" ? "bg-emerald-500" : "bg-brand-400")}
                />
                {t.text}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {period.kind === "year" && <Highlights year={Number(period.start.slice(0, 4))} />}

      <Card>
        <h2 className="font-bold text-slate-900">Categories</h2>
        {cats.length ? (
          <div className="mt-1 -mx-2">
            <BarList
              total={s.total}
              rows={cats.map((g) => {
                const c = category(g.key);
                return {
                  key: g.key,
                  label: c.name,
                  icon: <span aria-hidden="true">{c.emoji}</span>,
                  value: g.total,
                  budget: period.kind === "month" ? data.budgets.categories[g.key] : undefined,
                  onClick: () => showExpenses({ period, category: g.key }),
                };
              })}
            />
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Nothing spent in this {period.kind}.</p>
        )}
      </Card>

      {tags.length > 0 && (
        <Card>
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold text-slate-900">Tags</h2>
            <button type="button" className="text-xs font-bold text-brand-700" onClick={() => showTag(null)}>
              All tags →
            </button>
          </div>
          <div className="mt-1 -mx-2">
            <BarList
              total={s.total}
              rows={[
                ...tags.slice(0, 6).map((g) => ({
                  key: g.key,
                  label: `#${g.key}`,
                  value: g.total,
                  sub: `${g.count} expense${g.count === 1 ? "" : "s"}`,
                  onClick: () => showTag(g.key),
                })),
                ...(untagged > 0 ? [{ key: "_untagged", label: "No tag", value: untagged, sub: "everyday", onClick: () => showExpenses({ period, untagged: true }) }] : []),
              ]}
            />
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold text-slate-900">Latest</h2>
          {inP.length > 6 && (
            <button type="button" className="text-xs font-bold text-brand-700" onClick={() => showExpenses({ period })}>
              See all {inP.length} →
            </button>
          )}
        </div>
        <div className="mt-2 -mx-2">{inP.length ? <GroupedExpenses expenses={inP} limit={6} /> : <p className="px-2 text-sm text-slate-500">No expenses in this {period.kind}.</p>}</div>
      </Card>
    </div>
  );
}

function MonthCalendar({ period }: { period: ReturnType<typeof periodOf> }) {
  const { data, today, openAdd } = useApp();
  const [day, setDay] = useState<ISODate | null>(null);
  const totals = useMemo(() => dailyTotals(data.expenses, period), [data.expenses, period]);
  const selected = day && inPeriod(day, period) ? day : null;
  const list = selected ? sortExpenses(data.expenses.filter((e) => e.date === selected)) : [];

  return (
    <Card>
      <h2 className="font-bold text-slate-900">Calendar</h2>
      <p className="text-xs text-slate-500">Tap a day to see it or add a past expense.</p>
      <div className="mt-3">
        <CalendarHeat period={period} totals={totals} selected={selected} onSelect={(d) => setDay(d === selected ? null : d)} today={today} />
      </div>
      {selected && (
        <div className="mt-3 rounded-2xl bg-slate-50 p-2">
          <div className="flex items-center justify-between px-2 py-1">
            <p className="text-sm font-semibold text-slate-800">
              {friendlyDate(selected, today)} · <span className="tabular-nums">{formatINR(totals.get(selected) ?? 0)}</span>
            </p>
            <Button variant="primary" className="min-h-8 px-3 text-xs" onClick={() => openAdd({ date: selected })}>
              <Icon.Plus width={16} height={16} /> Add
            </Button>
          </div>
          {list.length ? <GroupedExpenses expenses={list} /> : <p className="px-2 pb-2 text-xs text-slate-500">No expenses on this day.</p>}
        </div>
      )}
    </Card>
  );
}

function Highlights({ year }: { year: number }) {
  const { data, today, category, openEdit } = useApp();
  const h = useMemo(() => yearHighlights(data.expenses, year, today), [data.expenses, year, today]);
  if (!h.count) return null;
  const top = h.topCategory ? category(h.topCategory.key) : null;
  const tiles: { label: string; value: string; sub?: string; onClick?: () => void }[] = [
    top && h.topCategory ? { label: "Top category", value: `${top.emoji} ${top.name}`, sub: `${formatINR(h.topCategory.total)} · ${Math.round((h.topCategory.total / h.total) * 100)}%` } : null,
    h.biggestMonth ? { label: "Biggest month", value: h.biggestMonth.label.split(" ")[0]!, sub: formatINR(h.biggestMonth.total) } : null,
    h.biggestExpense
      ? {
          label: "Biggest expense",
          value: formatINR(h.biggestExpense.amount),
          sub: `${h.biggestExpense.note || category(h.biggestExpense.category).name} · ${shortDate(h.biggestExpense.date)}`,
          onClick: () => openEdit(h.biggestExpense!.id),
        }
      : null,
    h.biggestDay ? { label: "Most expensive day", value: shortDate(h.biggestDay.date), sub: formatINR(h.biggestDay.total) } : null,
    { label: "Longest no-spend streak", value: `${h.longestNoSpend} day${h.longestNoSpend === 1 ? "" : "s"}` },
    h.topTag ? { label: "Top tag", value: `#${h.topTag.key}`, sub: formatINR(h.topTag.total) } : { label: "Days with spending", value: String(h.activeDays) },
  ].filter((t): t is NonNullable<typeof t> => t !== null);

  return (
    <Card>
      <h2 className="flex items-center gap-1.5 font-bold text-slate-900">
        <Icon.Sparkle width={18} height={18} className="text-brand-600" /> {year} highlights
      </h2>
      <ul className="mt-3 grid grid-cols-2 gap-2">
        {tiles.map((t) => (
          <li key={t.label}>
            <button
              type="button"
              disabled={!t.onClick}
              onClick={t.onClick}
              className="h-full w-full rounded-2xl bg-slate-50 p-3 text-left enabled:hover:bg-slate-100"
            >
              <span className="block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{t.label}</span>
              <span className="mt-0.5 block truncate text-base font-bold text-slate-900">{t.value}</span>
              {t.sub && <span className="block truncate text-xs text-slate-500">{t.sub}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Brand() {
  return (
    <span className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
        <Icon.Wallet />
      </span>
      Kharcha
    </span>
  );
}

function Welcome() {
  const { openAdd, today } = useApp();
  return (
    <div className="space-y-4">
      <Brand />
      <section className="hero rounded-3xl p-6 text-white shadow-lg">
        <h1 className="text-3xl leading-tight font-extrabold">
          Know where
          <br />
          your money goes.
        </h1>
        <p className="mt-2 text-sm text-white/80">
          Add expenses in seconds, tag events like a wedding or New Year, and see what you spend each week, month and year. Everything stays on this phone.
        </p>
        <Button className="mt-5 min-h-12 w-full border-0 bg-white text-base text-brand-800 hover:bg-brand-50" onClick={() => openAdd()}>
          <Icon.Plus /> Add your first expense
        </Button>
      </section>
      <ul className="grid gap-2 text-sm">
        {[
          [<Icon.Calendar key="i" />, "Add past expenses", "Pick any date: yesterday, last month or last year.", () => openAdd({ date: today })],
          [<Icon.Tag key="i" />, "Tag events and projects", "#marriage, #new-year, #household. Optional, and you can tag later."],
          [<Icon.Message key="i" />, "Paste a bank SMS", "Paste a debit alert and the amount, date and shop fill themselves in.", () => openAdd()],
          [<Icon.Repeat key="i" />, "Monthly repeats", "Rent, EMIs and subscriptions add themselves each month."],
        ].map(([icon, title, text, onClick]) => (
          <li key={title as string}>
            <button
              type="button"
              disabled={!onClick}
              onClick={onClick as (() => void) | undefined}
              className="flex w-full gap-3 rounded-2xl bg-white p-4 text-left shadow-sm enabled:hover:bg-slate-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">{icon as React.ReactNode}</span>
              <span>
                <span className="block font-semibold text-slate-900">{title as string}</span>
                <span className="block text-slate-600">{text as string}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Empty>No expenses yet. Tap + to add one.</Empty>
    </div>
  );
}
