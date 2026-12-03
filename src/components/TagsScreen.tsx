"use client";

import { useMemo, useState } from "react";
import { inPeriod, periodOf, shortDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { normalizeTag, sortExpenses } from "@/lib/model";
import { byCategory, byTag, filterExpenses, monthlySeries, sum } from "@/lib/stats";
import { useApp } from "./AppContext";
import { BarChart, BarList } from "./Charts";
import { GroupedExpenses } from "./ExpenseRow";
import { AmountInput, Button, Card, Empty, Icon, IconButton, Segmented } from "./ui";

type Scope = "all" | "year" | "month";

export function TagsScreen({ tag }: { tag: string | null }) {
  return tag ? <TagDetail tag={tag} /> : <TagList />;
}

function TagList() {
  const { data, today, showTag, showExpenses } = useApp();
  const [scope, setScope] = useState<Scope>("all");
  const list = useMemo(() => {
    if (scope === "all") return data.expenses;
    const p = periodOf(scope, today);
    return data.expenses.filter((e) => inPeriod(e.date, p));
  }, [data.expenses, scope, today]);
  const groups = byTag(list);
  const untagged = list.filter((e) => e.tags.length === 0);
  const total = sum(list);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Tags</h1>
        <p className="text-sm text-slate-500">Group spending on events and projects, like a wedding, a trip or New Year.</p>
      </div>
      <Segmented
        label="Time range"
        value={scope}
        onChange={setScope}
        options={[
          { id: "all", label: "All time" },
          { id: "year", label: "This year" },
          { id: "month", label: "This month" },
        ]}
      />
      {groups.length ? (
        <Card className="px-2">
          <BarList
            total={total}
            rows={groups.map((g) => {
              const budget = data.budgets.tags[g.key];
              return {
                key: g.key,
                label: `#${g.key}`,
                value: g.total,
                // Tag budgets cover the whole event, so compare them with the all-time total.
                budget: scope === "all" ? budget : undefined,
                sub: `${g.count} expense${g.count === 1 ? "" : "s"}`,
                onClick: () => showTag(g.key),
              };
            })}
          />
          {untagged.length > 0 && (
            <button
              type="button"
              onClick={() => showExpenses({ untagged: true, ...(scope === "all" ? {} : { period: periodOf(scope, today) }) })}
              className="mt-1 flex w-full items-center justify-between rounded-xl px-2 py-2 text-sm text-slate-500 hover:bg-slate-50"
            >
              <span>No tag · {untagged.length} expenses</span>
              <span className="font-semibold tabular-nums">{formatINR(sum(untagged))}</span>
            </button>
          )}
        </Card>
      ) : (
        <Empty>
          No tags {scope === "all" ? "yet" : `this ${scope}`}. When you add an expense, type a tag like <b>marriage</b> or <b>new-year</b>. Tags are optional, and you can add them
          to old expenses too.
        </Empty>
      )}
    </div>
  );
}

function TagDetail({ tag }: { tag: string }) {
  const { data, update, category, toast, today } = useApp();
  const [selected, setSelected] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const list = useMemo(() => sortExpenses(filterExpenses(data.expenses, { tag })), [data.expenses, tag]);
  const months = useMemo(() => monthlySeries(list), [list]);
  const total = sum(list);
  const budget = data.budgets.tags[tag] ?? 0;
  const cats = byCategory(list);
  const first = list[list.length - 1]?.date;
  const last = list[0]?.date;
  const thisYear = Number(today.slice(0, 4));

  const setBudget = (v: number) =>
    update((d) => {
      const tags = { ...d.budgets.tags };
      if (v > 0) tags[tag] = v;
      else delete tags[tag];
      return { ...d, budgets: { ...d.budgets, tags } };
    });

  const rename = () => {
    const to = normalizeTag(renaming ?? "");
    if (!to || to === tag) return setRenaming(null);
    const merging = data.expenses.some((e) => e.tags.includes(to));
    update((d) => ({
      ...d,
      expenses: d.expenses.map((e) => (e.tags.includes(tag) ? { ...e, tags: [...new Set(e.tags.map((t) => (t === tag ? to : t)))] } : e)),
      recurring: d.recurring.map((r) => (r.tags.includes(tag) ? { ...r, tags: [...new Set(r.tags.map((t) => (t === tag ? to : t)))] } : r)),
      budgets: { ...d.budgets, tags: moveKey(d.budgets.tags, tag, to) },
    }));
    toast(merging ? `Merged into #${to}` : `Renamed to #${to}`);
    setRenaming(null);
    // Back to the tag list, where the renamed tag now appears.
    history.back();
  };

  const removeTag = () => {
    if (!confirm(`Remove #${tag} from ${list.length} expense${list.length === 1 ? "" : "s"}? The expenses stay.`)) return;
    update((d) => ({
      ...d,
      expenses: d.expenses.map((e) => (e.tags.includes(tag) ? { ...e, tags: e.tags.filter((t) => t !== tag) } : e)),
      recurring: d.recurring.map((r) => ({ ...r, tags: r.tags.filter((t) => t !== tag) })),
      budgets: { ...d.budgets, tags: moveKey(d.budgets.tags, tag, null) },
    }));
    toast(`Removed #${tag}`);
    history.back();
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-2">
        <IconButton label="All tags" onClick={() => history.back()}>
          <Icon.Back />
        </IconButton>
        {renaming === null ? (
          <h1 className="min-w-0 flex-1 truncate text-xl font-extrabold text-slate-900">#{tag}</h1>
        ) : (
          <form
            className="flex min-w-0 flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              rename();
            }}
          >
            <input
              aria-label="New tag name"
              autoFocus
              value={renaming}
              onChange={(e) => setRenaming(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-xl border border-brand-400 px-3 text-sm"
            />
            <Button type="submit" variant="primary" className="min-h-10">
              Save
            </Button>
          </form>
        )}
        {renaming === null && (
          <IconButton label="Rename or merge tag" onClick={() => setRenaming(tag)}>
            <Icon.Pencil />
          </IconButton>
        )}
      </header>
      {renaming !== null && <p className="-mt-2 text-xs text-slate-500">Type an existing tag&apos;s name to merge the two.</p>}

      <section className="hero rounded-3xl p-5 text-white shadow-lg">
        <p className="text-sm text-white/80">Total spent</p>
        <p className="text-4xl font-extrabold tabular-nums">{formatINR(total)}</p>
        <p className="mt-1 text-sm text-white/75">
          {list.length} expense{list.length === 1 ? "" : "s"}
          {first && last && ` · ${first === last ? shortDate(first, thisYear) : `${shortDate(first, thisYear)} – ${shortDate(last, thisYear)}`}`}
        </p>
        {budget > 0 && (
          <div className="mt-4">
            <div className="h-2 overflow-hidden rounded-full bg-white/20">
              <div className={total > budget ? "h-full bg-rose-300" : "h-full bg-white"} style={{ width: `${Math.min(100, (total / budget) * 100)}%` }} />
            </div>
            <p className="mt-1 text-xs font-semibold text-white/85">
              {total > budget ? `${formatINR(total - budget)} over the ${formatINR(budget)} budget` : `${formatINR(budget - total)} left of ${formatINR(budget)} budget`}
            </p>
          </div>
        )}
      </section>

      {months.length > 0 && (
        <Card>
          <h2 className="font-bold text-slate-900">Each month</h2>
          <BarChart label={`#${tag} spending per month`} points={months} selected={selected} onSelect={setSelected} height={130} />
        </Card>
      )}

      {cats.length > 1 && (
        <Card className="px-2">
          <h2 className="px-2 font-bold text-slate-900">Where it went</h2>
          <BarList total={total} rows={cats.map((g) => ({ key: g.key, label: category(g.key).name, icon: <span aria-hidden="true">{category(g.key).emoji}</span>, value: g.total }))} />
        </Card>
      )}

      <Card>
        <label htmlFor="tag-budget" className="font-bold text-slate-900">
          Budget for #{tag}
        </label>
        <p className="text-xs text-slate-500">A total for the whole event or project, not per month.</p>
        <AmountInput id="tag-budget" className="mt-2 w-40" value={budget} onChange={setBudget} />
      </Card>

      <Card className="px-2">
        <h2 className="px-2 font-bold text-slate-900">Expenses</h2>
        {list.length ? <div className="mt-2"><GroupedExpenses expenses={list} /></div> : <p className="px-2 text-sm text-slate-500">No expenses with this tag.</p>}
      </Card>

      {list.length > 0 && (
        <Button variant="danger" className="w-full" onClick={removeTag}>
          <Icon.Trash /> Remove #{tag} from all expenses
        </Button>
      )}
    </div>
  );
}

function moveKey(map: Record<string, number>, from: string, to: string | null): Record<string, number> {
  const out = { ...map };
  const v = out[from];
  delete out[from];
  if (to && v) out[to] = Math.max(v, out[to] ?? 0);
  return out;
}
