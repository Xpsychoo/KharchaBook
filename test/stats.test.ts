import { periodOf } from "@/lib/dates";
import { emptyData, normalizeData, normalizeTag, type Data, type Expense } from "@/lib/model";
import { applyRecurring } from "@/lib/recurring";
import { byCategory, byTag, filterExpenses, insights, monthlySeries, series, summarize, tagUsage, yearHighlights } from "@/lib/stats";
import { toCsv } from "@/lib/storage";

let n = 0;
const ex = (date: string, rupees: number, category = "food", tags: string[] = []): Expense => ({
  id: `e${++n}`,
  amount: rupees * 100,
  date,
  category,
  tags,
  note: "",
  method: "upi",
  createdAt: n,
});

const T = "2026-12-03";

function sample(): Data {
  const d = emptyData();
  d.expenses = [
    ex("2026-12-01", 500, "food"),
    ex("2026-12-02", 1500, "shopping", ["marriage"]),
    ex("2026-12-03", 200, "food", ["marriage", "household"]),
    ex("2026-11-10", 300, "food"),
    ex("2026-11-28", 2000, "home", ["household"]),
    ex("2025-12-31", 999, "other", ["new-year"]),
  ];
  return d;
}

describe("stats", () => {
  it("normalises tags", () => {
    expect(normalizeTag("  #New Year 2026! ")).toBe("new-year-2026");
    expect(normalizeTag("Shaadi—Rahul")).toBe("shaadi-rahul");
    expect(normalizeTag("###")).toBe("");
  });

  it("filters by period, tag and category", () => {
    const d = sample();
    const dec = periodOf("month", T);
    expect(filterExpenses(d.expenses, { period: dec })).toHaveLength(3);
    expect(filterExpenses(d.expenses, { tag: "household" })).toHaveLength(2);
    expect(filterExpenses(d.expenses, { untagged: true, period: dec })).toHaveLength(1);
    expect(filterExpenses(d.expenses, { category: "food", from: "2026-11-01", to: "2026-12-01" })).toHaveLength(2);
  });

  it("totals by category and tag", () => {
    const d = sample();
    expect(byCategory(d.expenses)[0]).toEqual({ key: "home", total: 200000, count: 1 });
    expect(byTag(d.expenses).map((g) => [g.key, g.total])).toEqual([
      ["household", 220000],
      ["marriage", 170000],
      ["new-year", 99900],
    ]);
    expect(tagUsage(d.expenses)).toEqual(["household", "marriage", "new-year"]);
  });

  it("builds daily, monthly and yearly series", () => {
    const d = sample();
    const month = series(d.expenses, periodOf("month", T));
    expect(month).toHaveLength(31);
    expect(month[1]).toMatchObject({ key: "2026-12-02", short: "2", total: 150000 });
    const week = series(d.expenses, periodOf("week", T));
    expect(week.map((p) => p.short)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    const year = series(d.expenses, periodOf("year", T));
    expect(year[10]!.total).toBe(230000);
    expect(year[11]!.total).toBe(220000);
    const tagMonths = monthlySeries(filterExpenses(d.expenses, { tag: "household" }));
    expect(tagMonths.map((p) => [p.key, p.total])).toEqual([
      ["2026-11", 200000],
      ["2026-12", 20000],
    ]);
  });

  it("summarises a period with comparison and projection", () => {
    const d = sample();
    const s = summarize(d.expenses, periodOf("month", "2026-12-20"), "2026-12-20");
    // Compared with 1–20 Nov, not all of November.
    expect(s).toMatchObject({ total: 220000, count: 3, previous: 30000, partial: true, previousFull: 230000 });
    expect(s.perDay).toBe(11000);
    expect(s.projected).toBe(341000);
    // Too early in the month to project.
    expect(summarize(d.expenses, periodOf("month", T), T).projected).toBeNull();
    // Tracking started on 31 Dec 2025, so 2026 can't be compared with 2025.
    expect(summarize(d.expenses, periodOf("year", T), T).previous).toBeNull();
    // A finished period compares with the whole previous one.
    expect(summarize(d.expenses, periodOf("month", "2026-11-01"), T)).toMatchObject({ total: 230000, previous: 0, partial: false });
  });

  it("writes insights", () => {
    const d = sample();
    d.budgets.categories.shopping = 160000;
    const list = insights(d, periodOf("month", T), T);
    expect(list[0]).toEqual({ tone: "warn", text: "Shopping has used 94% of its ₹1,600 budget." });
    expect(list.some((i) => i.text.includes("Shopping is 68% of your spending this month"))).toBe(true);
    expect(insights(emptyData(), periodOf("month", T), T)).toEqual([]);
  });

  it("finds year highlights", () => {
    const h = yearHighlights(sample().expenses, 2026, T);
    expect(h.total).toBe(450000);
    expect(h.topCategory?.key).toBe("home");
    expect(h.biggestMonth?.short).toBe("Nov");
    expect(h.biggestDay).toEqual({ date: "2026-11-28", total: 200000 });
    expect(h.longestNoSpend).toBe(17); // 11 Nov – 27 Nov
    expect(h.activeDays).toBe(5);
  });
});

describe("recurring", () => {
  it("adds missed months once and remembers progress", () => {
    const d = emptyData();
    d.recurring = [{ id: "r1", amount: 1500000, category: "home", tags: [], note: "Rent", method: "bank", day: 5, start: "2026-09-05", lastMonth: null, active: true }];
    const first = applyRecurring(d, T);
    expect(first.added).toBe(3); // Sep, Oct, Nov; 5 Dec hasn't come yet
    expect(first.data.expenses.map((e) => e.date)).toEqual(["2026-09-05", "2026-10-05", "2026-11-05"]);
    expect(first.data.recurring[0]!.lastMonth).toBe("2026-11");
    const again = applyRecurring(first.data, T);
    expect(again.added).toBe(0);
    expect(again.data).toBe(first.data);
    expect(applyRecurring(first.data, "2026-12-05").added).toBe(1);
  });

  it("skips paused repeats and clamps the day to short months", () => {
    const d = emptyData();
    d.recurring = [
      { id: "a", amount: 100, category: "bills", tags: [], note: "", method: "upi", day: 28, start: "2026-02-01", lastMonth: "2026-01", active: true },
      { id: "b", amount: 100, category: "bills", tags: [], note: "", method: "upi", day: 1, start: "2026-01-01", lastMonth: null, active: false },
    ];
    expect(applyRecurring(d, "2026-03-01").data.expenses.map((e) => e.date)).toEqual(["2026-02-28"]);
  });
});

describe("backups", () => {
  it("round-trips and cleans imported data", () => {
    const d = sample();
    expect(normalizeData(JSON.parse(JSON.stringify(d)))).toEqual(d);
    const bad = normalizeData({
      expenses: [
        { id: "x", amount: -5, date: "2026-01-01" },
        { id: "y", amount: 100, date: "nope" },
        { id: "z", amount: 100, date: "2026-01-01", category: "ghost", tags: ["#A B", 4], method: "bitcoin" },
      ],
      budgets: { categories: { food: 500, ghost: 9 }, tags: { "Bad Tag": 5, ok: 7 } },
    });
    expect(bad.expenses).toEqual([expect.objectContaining({ id: "z", category: "other", tags: ["a-b"], method: "upi" })]);
    expect(bad.categories.length).toBeGreaterThan(10);
    expect(bad.budgets).toEqual({ categories: { food: 500 }, tags: { ok: 7 } });
    expect(() => normalizeData({ hello: 1 })).toThrow();
  });

  it("exports CSV that spreadsheets can't execute", () => {
    const e = ex("2026-12-01", 10, "food", ["a", "b"]);
    e.note = '=HYPERLINK("x"), "quoted"';
    const csv = toCsv([e], () => "Food & dining");
    expect(csv).toBe('﻿Date,Amount (INR),Category,Tags,Payment,Note\r\n2026-12-01,10.00,Food & dining,a b,UPI,"\'=HYPERLINK(""x""), ""quoted"""');
  });
});
