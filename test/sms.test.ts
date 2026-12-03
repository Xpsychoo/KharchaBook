import { parseSms } from "@/lib/sms";

const T = "2026-12-03";
const ok = (text: string) => {
  const r = parseSms(text, T);
  if (!r.ok) throw new Error(r.reason);
  return r.expense;
};

describe("parseSms", () => {
  it("reads a UPI debit alert", () => {
    expect(ok("Rs.450.00 debited from A/c XX1234 on 03-12-26 to VPA swiggy@icici (UPI Ref No 612345678901). Not you? Call 1800")).toEqual({
      amount: 45000,
      date: "2026-12-03",
      merchant: "Swiggy",
      method: "upi",
      category: "food",
    });
  });

  it("reads a card purchase and ignores the available balance", () => {
    expect(ok("INR 1,250.00 spent on HDFC Bank Card XX1234 at AMAZON on 2026-12-01:10:12:43. Avl Lmt: INR 45,000.00")).toEqual({
      amount: 125000,
      date: "2026-12-01",
      merchant: "Amazon",
      method: "card",
      category: "shopping",
    });
  });

  it("reads a sent-money alert", () => {
    const e = ok("Sent Rs.200.00 From HDFC Bank A/C *1234 To RAHUL KUMAR On 02/12/26 Ref 612345678901 Not You? Call");
    expect(e).toMatchObject({ amount: 20000, date: "2026-12-02", merchant: "Rahul Kumar", category: null });
  });

  it("reads month names and balance-first messages", () => {
    const e = ok("Your A/c XX5678 is debited for Rs 1,999 on 28-Nov-26 by UPI-ref 1234 to NETFLIX. Avl Bal Rs 12,345.67");
    expect(e).toMatchObject({ amount: 199900, date: "2026-11-28", merchant: "Netflix", method: "upi", category: "entertainment" });
    expect(ok("Avl Bal Rs 5,000.00. Rs 300 paid to Chai Point via UPI").amount).toBe(30000);
  });

  it("ignores future and impossible dates", () => {
    expect(ok("Rs 100 debited on 31-12-26 to X Store").date).toBeNull();
    expect(ok("Rs 100 debited on 31-02-26 to X Store").date).toBeNull();
  });

  it("rejects credits, OTPs and messages without amounts", () => {
    expect(parseSms("Rs.5,000.00 credited to your A/c XX1234 by NEFT", T)).toMatchObject({ ok: false });
    expect(parseSms("123456 is your OTP for a transaction of Rs 500", T)).toMatchObject({ ok: false });
    expect(parseSms("Hello, how are you?", T)).toMatchObject({ ok: false });
    expect(parseSms("   ", T)).toMatchObject({ ok: false });
  });
});
