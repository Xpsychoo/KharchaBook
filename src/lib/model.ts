import { isValidISO, today, type ISODate } from "./dates";
import { MAX_AMOUNT } from "./money";

export type Method = "upi" | "card" | "cash" | "bank" | "other";

export const METHODS: { id: Method; label: string }[] = [
  { id: "upi", label: "UPI" },
  { id: "card", label: "Card" },
  { id: "cash", label: "Cash" },
  { id: "bank", label: "Bank" },
  { id: "other", label: "Other" },
];

export interface Expense {
  id: string;
  /** Paise, always positive. */
  amount: number;
  date: ISODate;
  /** Category id. Every expense has exactly one; "other" when not chosen. */
  category: string;
  /** Optional free-form tags such as "marriage" or "new-year". */
  tags: string[];
  note: string;
  method: Method;
  /** Set when the expense was added by a monthly repeat. */
  recurringId?: string;
  createdAt: number;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
}

/** A monthly expense (rent, subscriptions, EMI) that adds itself on `day` each month. */
export interface Recurring {
  id: string;
  amount: number;
  category: string;
  tags: string[];
  note: string;
  method: Method;
  /** Day of the month, 1–28 so it exists in every month. */
  day: number;
  /** First date it applies from. */
  start: ISODate;
  /** Last month ("YYYY-MM") an expense was added for. */
  lastMonth: string | null;
  active: boolean;
}

export interface Budgets {
  /** Monthly budget per category id, in paise. */
  categories: Record<string, number>;
  /** Total budget per tag (for events and trips), in paise. */
  tags: Record<string, number>;
}

export interface Data {
  v: 1;
  expenses: Expense[];
  categories: Category[];
  recurring: Recurring[];
  budgets: Budgets;
}

export const OTHER = "other";

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "food", name: "Food & dining", emoji: "🍔" },
  { id: "groceries", name: "Groceries", emoji: "🛒" },
  { id: "transport", name: "Transport & fuel", emoji: "🛵" },
  { id: "shopping", name: "Shopping", emoji: "🛍️" },
  { id: "bills", name: "Bills & recharges", emoji: "💡" },
  { id: "home", name: "Rent & home", emoji: "🏠" },
  { id: "health", name: "Health", emoji: "💊" },
  { id: "entertainment", name: "Entertainment", emoji: "🎬" },
  { id: "travel", name: "Travel", emoji: "✈️" },
  { id: "education", name: "Education", emoji: "📚" },
  { id: "gifts", name: "Gifts & family", emoji: "🎁" },
  { id: OTHER, name: "Other", emoji: "📦" },
];

export function emptyData(): Data {
  return { v: 1, expenses: [], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), recurring: [], budgets: { categories: {}, tags: {} } };
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  return Math.random().toString(36).slice(2, 14);
}

/** "New Year 2026" -> "new-year-2026". Tags are lowercase words joined by dashes. */
export function normalizeTag(input: string): string {
  return input
    .toLowerCase()
    .replace(/^#+/, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

export function sortExpenses(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
}

// ---------------------------------------------------------------------------
// Validation for data from localStorage or an imported backup file.

const LIMITS = { expenses: 50_000, categories: 60, recurring: 100, tags: 10, note: 200, name: 40 };
const METHOD_IDS = new Set<string>(METHODS.map((m) => m.id));

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

function amount(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(MAX_AMOUNT, Math.round(v))) : 0;
}

function id(v: unknown): string {
  return typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : uid();
}

function tags(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((t): t is string => typeof t === "string").map(normalizeTag).filter(Boolean))].slice(0, LIMITS.tags);
}

function method(v: unknown): Method {
  return typeof v === "string" && METHOD_IDS.has(v) ? (v as Method) : "upi";
}

function objects(v: unknown, max: number): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object").slice(0, max) : [];
}

function budgetMap(v: unknown, keyOk: (k: string) => boolean): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    const a = amount(n);
    if (a > 0 && keyOk(k)) out[k] = a;
  }
  return out;
}

/** Turns any parsed JSON into well-formed Data, dropping anything unexpected. Throws if it isn't Kharcha data at all. */
export function normalizeData(raw: unknown): Data {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as Record<string, unknown>).expenses)) {
    throw new Error("This isn't a Kharcha backup.");
  }
  const r = raw as Record<string, unknown>;

  const categories: Category[] = [];
  const catIds = new Set<string>();
  for (const c of objects(r.categories, LIMITS.categories)) {
    const cid = id(c.id);
    if (catIds.has(cid)) continue;
    catIds.add(cid);
    categories.push({ id: cid, name: str(c.name, LIMITS.name) || "Category", emoji: str(c.emoji, 8) || "📦" });
  }
  // Built-in categories always exist, so old backups and new versions stay compatible.
  for (const c of DEFAULT_CATEGORIES) {
    if (!catIds.has(c.id)) {
      categories.push({ ...c });
      catIds.add(c.id);
    }
  }
  const cat = (v: unknown) => (typeof v === "string" && catIds.has(v) ? v : OTHER);

  const seen = new Set<string>();
  const expenses: Expense[] = objects(r.expenses, LIMITS.expenses).flatMap((e) => {
    const a = amount(e.amount);
    if (!a || !isValidISO(e.date)) return [];
    let eid = id(e.id);
    if (seen.has(eid)) eid = uid();
    seen.add(eid);
    const out: Expense = {
      id: eid,
      amount: a,
      date: e.date,
      category: cat(e.category),
      tags: tags(e.tags),
      note: str(e.note, LIMITS.note),
      method: method(e.method),
      createdAt: typeof e.createdAt === "number" && Number.isFinite(e.createdAt) ? e.createdAt : 0,
    };
    if (typeof e.recurringId === "string") out.recurringId = id(e.recurringId);
    return [out];
  });

  const recurring: Recurring[] = objects(r.recurring, LIMITS.recurring).flatMap((x) => {
    const a = amount(x.amount);
    if (!a) return [];
    const day = typeof x.day === "number" ? Math.max(1, Math.min(28, Math.round(x.day))) : 1;
    return [
      {
        id: id(x.id),
        amount: a,
        category: cat(x.category),
        tags: tags(x.tags),
        note: str(x.note, LIMITS.note),
        method: method(x.method),
        day,
        start: isValidISO(x.start) ? x.start : today(),
        lastMonth: typeof x.lastMonth === "string" && /^\d{4}-\d{2}$/.test(x.lastMonth) ? x.lastMonth : null,
        active: x.active !== false,
      },
    ];
  });

  const b = (r.budgets ?? {}) as Record<string, unknown>;
  const budgets: Budgets = {
    categories: budgetMap(b.categories, (k) => catIds.has(k)),
    tags: budgetMap(b.tags, (k) => normalizeTag(k) === k && k.length > 0),
  };

  return { v: 1, expenses, categories, recurring, budgets };
}

export function newExpense(fields: Omit<Expense, "id" | "createdAt" | "recurringId">): Expense {
  return { id: uid(), ...fields, createdAt: Date.now() };
}
