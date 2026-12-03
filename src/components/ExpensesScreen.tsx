"use client";

import { useMemo, useState } from "react";
import { periodLabel, periodOf, shiftPeriod } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { METHODS, sortExpenses, type Method } from "@/lib/model";
import { filterExpenses, sum, tagUsage, type Filter } from "@/lib/stats";
import { download, toCsv } from "@/lib/storage";
import { useApp } from "./AppContext";
import { GroupedExpenses } from "./ExpenseRow";
import { Button, Card, cn, Empty, Icon } from "./ui";

const PAGE = 150;

type Range = "all" | "this-month" | "last-month" | "this-year" | "period" | "custom";

export function ExpensesScreen({ filter, setFilter }: { filter: Filter; setFilter: (f: Filter) => void }) {
  const { data, today, category } = useApp();
  const [shown, setShown] = useState(PAGE);
  const range: Range = filter.period ? rangeOf(filter.period, today) : filter.from || filter.to ? "custom" : "all";

  const list = useMemo(() => sortExpenses(filterExpenses(data.expenses, filter)), [data.expenses, filter]);
  const tags = useMemo(() => tagUsage(data.expenses), [data.expenses]);
  const total = sum(list);
  const active = Object.values(filter).some((v) => v !== undefined && v !== "" && v !== false);

  const setRange = (r: Range) => {
    const { period: _p, from: _f, to: _t, ...rest } = filter;
    const month = periodOf("month", today);
    if (r === "this-month") setFilter({ ...rest, period: month });
    else if (r === "last-month") setFilter({ ...rest, period: shiftPeriod(month, -1) });
    else if (r === "this-year") setFilter({ ...rest, period: periodOf("year", today) });
    else if (r === "custom") setFilter({ ...rest, from: shiftPeriod(month, -1).start, to: today });
    else setFilter(rest);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-slate-900">Expenses</h1>

      <div className="relative">
        <Icon.Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          aria-label="Search notes, tags or amounts"
          placeholder="Search notes, tags or amounts"
          value={filter.query ?? ""}
          onChange={(e) => setFilter({ ...filter, query: e.target.value || undefined })}
          className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-10 text-sm focus:border-brand-500"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Select label="When" value={range} onChange={(v) => setRange(v as Range)}>
          <option value="all">All time</option>
          <option value="this-month">This month</option>
          <option value="last-month">Last month</option>
          <option value="this-year">This year</option>
          {range === "period" && filter.period && <option value="period">{periodLabel(filter.period, today)}</option>}
          <option value="custom">Date range…</option>
        </Select>
        <Select label="Category" value={filter.category ?? ""} onChange={(v) => setFilter({ ...filter, category: v || undefined })}>
          <option value="">All categories</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji} {c.name}
            </option>
          ))}
        </Select>
        <Select
          label="Tag"
          value={filter.untagged ? "_none" : (filter.tag ?? "")}
          onChange={(v) => setFilter({ ...filter, tag: v && v !== "_none" ? v : undefined, untagged: v === "_none" || undefined })}
        >
          <option value="">All tags</option>
          <option value="_none">No tag</option>
          {tags.map((t) => (
            <option key={t} value={t}>
              #{t}
            </option>
          ))}
        </Select>
        <Select label="Paid by" value={filter.method ?? ""} onChange={(v) => setFilter({ ...filter, method: (v || undefined) as Method | undefined })}>
          <option value="">Any payment</option>
          {METHODS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </Select>
      </div>

      {range === "custom" && (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-slate-500">
            From
            <input
              type="date"
              value={filter.from ?? ""}
              max={filter.to}
              onChange={(e) => setFilter({ ...filter, from: e.target.value || undefined })}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-semibold text-slate-500">
            To
            <input
              type="date"
              value={filter.to ?? ""}
              min={filter.from}
              onChange={(e) => setFilter({ ...filter, to: e.target.value || undefined })}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-2 text-sm text-slate-900"
            />
          </label>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-2xl bg-brand-50 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-brand-800">
            {list.length} expense{list.length === 1 ? "" : "s"}
            {active ? " matching" : ""}
          </p>
          <p className="text-xl font-extrabold text-brand-900 tabular-nums">{formatINR(total)}</p>
        </div>
        {active && (
          <Button variant="ghost" className="min-h-9 text-xs" onClick={() => setFilter({})}>
            Clear filters
          </Button>
        )}
        <Button
          className="min-h-9 text-xs"
          disabled={!list.length}
          onClick={() => download(new Blob([toCsv(list, (id) => category(id).name)], { type: "text/csv" }), `kharcha-${today}.csv`)}
        >
          <Icon.Download width={16} height={16} /> CSV
        </Button>
      </div>

      {list.length ? (
        <Card className="px-2">
          <GroupedExpenses expenses={list.slice(0, shown)} />
          {list.length > shown && (
            <Button className="mt-3 w-full" onClick={() => setShown(shown + PAGE)}>
              Show more ({list.length - shown} left)
            </Button>
          )}
        </Card>
      ) : (
        <Empty>{active ? "Nothing matches these filters." : "No expenses yet. Tap + to add one."}</Empty>
      )}
    </div>
  );
}

function rangeOf(p: NonNullable<Filter["period"]>, today: string): Range {
  const month = periodOf("month", today);
  if (p.kind === "month" && p.start === month.start) return "this-month";
  if (p.kind === "month" && p.start === shiftPeriod(month, -1).start) return "last-month";
  if (p.kind === "year" && p.start === periodOf("year", today).start) return "this-year";
  return "period";
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn("h-10 w-full min-w-0 rounded-xl border bg-white px-2 text-sm", value && value !== "all" ? "border-brand-400 font-semibold text-brand-800" : "border-slate-200 text-slate-700")}
    >
      {children}
    </select>
  );
}
