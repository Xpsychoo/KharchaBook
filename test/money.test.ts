import { formatCompact, formatINR, parseRupees } from "@/lib/money";

it("formats and parses rupees", () => {
  expect(formatINR(32000000)).toBe("₹3,20,000");
  expect(formatCompact(32000000)).toBe("₹3.2L");
  expect(formatCompact(1250000)).toBe("₹13K");
  expect(formatCompact(950000)).toBe("₹9.5K");
  expect(formatCompact(95000)).toBe("₹950");
  expect(formatCompact(25_00_00_000_00)).toBe("₹25Cr");
  expect(parseRupees("1,50,000")).toBe(15000000);
  expect(parseRupees("abc")).toBeNull();
});
