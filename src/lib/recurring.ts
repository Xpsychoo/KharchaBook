import { daysInMonth, type ISODate } from "./dates";
import { uid, type Data, type Expense, type Recurring } from "./model";

function nextMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

function dueDate(r: Recurring, ym: string): ISODate {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  return `${ym}-${String(Math.min(r.day, daysInMonth(y, m))).padStart(2, "0")}`;
}

/**
 * Adds every monthly expense that has come due since the app was last opened,
 * including months missed while it was closed. Returns the same object when nothing changed.
 */
export function applyRecurring(data: Data, todayIso: ISODate): { data: Data; added: number } {
  const added: Expense[] = [];
  const currentMonth = todayIso.slice(0, 7);
  const recurring = data.recurring.map((r) => {
    if (!r.active) return r;
    let ym = r.lastMonth ? nextMonth(r.lastMonth) : r.start.slice(0, 7);
    let last = r.lastMonth;
    // At most 10 years of catch-up, so a bad date can't add thousands of expenses.
    for (let i = 0; i < 120 && ym <= currentMonth; i++, ym = nextMonth(ym)) {
      const date = dueDate(r, ym);
      if (date > todayIso) break;
      if (date >= r.start) {
        added.push({ id: uid(), amount: r.amount, date, category: r.category, tags: [...r.tags], note: r.note, method: r.method, recurringId: r.id, createdAt: Date.now() + i });
      }
      last = ym;
    }
    return last === r.lastMonth ? r : { ...r, lastMonth: last };
  });
  if (!added.length && recurring.every((r, i) => r === data.recurring[i])) return { data, added: 0 };
  return { data: { ...data, recurring, expenses: [...data.expenses, ...added] }, added: added.length };
}
