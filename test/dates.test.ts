import { addDays, friendlyDate, isValidISO, periodLabel, periodOf, shiftPeriod, startOfWeek } from "@/lib/dates";

describe("dates", () => {
  it("validates calendar dates", () => {
    expect(isValidISO("2026-02-28")).toBe(true);
    expect(isValidISO("2026-02-30")).toBe(false);
    expect(isValidISO("2026-2-3")).toBe(false);
    expect(isValidISO(5)).toBe(false);
  });

  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });

  it("starts weeks on Monday", () => {
    expect(startOfWeek("2026-12-03")).toBe("2026-11-30"); // Thursday -> Monday
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30"); // Sunday
    expect(startOfWeek("2026-11-30")).toBe("2026-11-30");
  });

  it("builds and moves periods", () => {
    expect(periodOf("month", "2024-02-10")).toEqual({ kind: "month", start: "2024-02-01", end: "2024-02-29" });
    expect(periodOf("year", "2026-06-01")).toEqual({ kind: "year", start: "2026-01-01", end: "2026-12-31" });
    expect(shiftPeriod(periodOf("month", "2026-01-15"), -1).start).toBe("2025-12-01");
    expect(shiftPeriod(periodOf("week", "2026-12-03"), 1)).toEqual({ kind: "week", start: "2026-12-07", end: "2026-12-13" });
  });

  it("labels periods and dates", () => {
    const t = "2026-12-03";
    expect(periodLabel(periodOf("month", t), t)).toBe("This month · Dec");
    expect(periodLabel(periodOf("month", "2026-10-01"), t)).toBe("October");
    expect(periodLabel(periodOf("month", "2025-10-01"), t)).toBe("October 2025");
    expect(periodLabel(periodOf("week", "2026-11-25"), t)).toBe("Last week");
    expect(periodLabel(periodOf("week", "2026-11-12"), t)).toBe("9–15 Nov");
    expect(periodLabel(periodOf("week", "2026-10-28"), t)).toBe("26 Oct – 1 Nov");
    expect(friendlyDate("2026-12-02", t)).toBe("Yesterday");
    expect(friendlyDate("2025-12-02", t)).toBe("Tue, 2 Dec 2025");
  });
});
