"use client";

import { friendlyDate, type ISODate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { METHODS, type Expense } from "@/lib/model";
import { sum } from "@/lib/stats";
import { useApp } from "./AppContext";
import { Icon } from "./ui";

export function ExpenseRow({ expense, showDate = false }: { expense: Expense; showDate?: boolean }) {
  const { category, openEdit, today } = useApp();
  const c = category(expense.category);
  const method = METHODS.find((m) => m.id === expense.method)?.label;
  return (
    <li>
      <button type="button" onClick={() => openEdit(expense.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-slate-50">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xl" aria-hidden="true">
          {c.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-900">{expense.note || c.name}</span>
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
            {showDate && <span>{friendlyDate(expense.date, today)} ·</span>}
            <span>{expense.note ? c.name : method}</span>
            {expense.recurringId && <Icon.Repeat width={12} height={12} aria-label="Monthly" />}
            {expense.tags.map((t) => (
              <span key={t} className="rounded bg-brand-50 px-1 font-semibold text-brand-700">
                #{t}
              </span>
            ))}
          </span>
        </span>
        <span className="shrink-0 text-sm font-bold text-slate-900 tabular-nums">{formatINR(expense.amount)}</span>
      </button>
    </li>
  );
}

/** Expenses grouped under a heading per day, newest first, with each day's total. */
export function GroupedExpenses({ expenses, limit }: { expenses: Expense[]; limit?: number }) {
  const { today } = useApp();
  const shown = limit ? expenses.slice(0, limit) : expenses;
  const groups = new Map<ISODate, Expense[]>();
  for (const e of shown) groups.set(e.date, [...(groups.get(e.date) ?? []), e]);
  return (
    <div className="space-y-3">
      {[...groups.entries()].map(([date, list]) => (
        <section key={date}>
          <h3 className="flex justify-between px-2 text-xs font-semibold text-slate-500">
            <span>{friendlyDate(date, today)}</span>
            <span className="tabular-nums">{formatINR(sum(list))}</span>
          </h3>
          <ul className="mt-1">
            {list.map((e) => (
              <ExpenseRow key={e.id} expense={e} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
