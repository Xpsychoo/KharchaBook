import { isValidISO, today, type ISODate } from "./dates";
import { MAX_AMOUNT } from "./money";
import type { Method } from "./model";

/**
 * Reads the payment alerts Indian banks and UPI apps send, e.g.
 *   "Rs.450.00 debited from A/c XX1234 on 03-12-26 to VPA swiggy@icici (UPI Ref 6123)"
 *   "INR 1,250.00 spent on HDFC Bank Card XX1234 at AMAZON on 2026-12-03"
 * and turns them into an expense: amount, date, merchant, payment method and a category guess.
 */

export interface SmsExpense {
  amount: number;
  date: ISODate | null;
  merchant: string;
  method: Method;
  category: string | null;
}

export type SmsResult = { ok: true; expense: SmsExpense } | { ok: false; reason: string };

const AMOUNT = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi;
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function findAmount(text: string): number | null {
  for (const m of text.matchAll(AMOUNT)) {
    // Skip "Avl Bal Rs 5,000" and similar balance figures.
    const before = text.slice(Math.max(0, m.index - 20), m.index).toLowerCase();
    if (/(bal|balance|limit|avl|available)[^a-z]*$/.test(before)) continue;
    const paise = Math.round(Number(m[1]!.replace(/,/g, "")) * 100);
    if (paise > 0 && paise <= MAX_AMOUNT) return paise;
  }
  return null;
}

function year(y: string): number {
  const n = Number(y);
  return y.length === 2 ? 2000 + n : n;
}

function iso(y: number, m: number, d: number): ISODate | null {
  const v = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isValidISO(v) ? v : null;
}

export function findDate(text: string, todayIso = today()): ISODate | null {
  const candidates: (ISODate | null)[] = [];
  // 2026-12-03
  for (const m of text.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) candidates.push(iso(Number(m[1]), Number(m[2]), Number(m[3])));
  // 03-12-26, 03/12/2026, 03.12.26 (Indian order: day first)
  for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/g)) candidates.push(iso(year(m[3]!), Number(m[2]), Number(m[1])));
  // 03-Dec-26, 3 Dec 2026, 03Dec26
  for (const m of text.matchAll(/\b(\d{1,2})[-\s]?([A-Za-z]{3})[a-z]*[-\s,]*(\d{2}|\d{4})\b/g)) {
    const mo = MONTHS[m[2]!.toLowerCase()];
    if (mo) candidates.push(iso(year(m[3]!), mo, Number(m[1])));
  }
  // A payment alert is never from the future; a far-future match is a misread.
  return candidates.find((d): d is ISODate => !!d && d <= todayIso) ?? null;
}

function findMerchant(text: string): string {
  const patterns = [
    /\b(?:to|at|towards|for)\s+(?:vpa\s+)?([A-Za-z0-9@._&' -]{2,60}?)(?=\s+(?:on|via|using|ref|upi|txn|avl|from|is|has|for|thru|through|dated)\b|[.,(]|\s*$|\s+\d)/gi,
    /\bvpa\s+([A-Za-z0-9@._-]{2,60})/gi,
    /\bpaid\s+(?:to\s+)?([A-Za-z0-9 &'.-]{2,40}?)(?=\s+(?:rs|inr|₹|on|via)\b)/gi,
  ];
  // Try every match: "debited for Rs 1,999 ... to NETFLIX" must skip "for Rs" and keep "to NETFLIX".
  for (const m of patterns.flatMap((re) => [...text.matchAll(re)])) {
    let name = m[1]!.trim();
    if (/^(your|a\/c|ac|account|card|bank|rs|inr)\b/i.test(name) || /^x+\d+$/i.test(name)) continue;
    // swiggy@icici -> Swiggy; paytm-12345@ptys -> Paytm
    if (name.includes("@")) name = name.split("@")[0]!.replace(/[._-]?\d{3,}$/, "").replace(/[._-]+/g, " ");
    name = name.replace(/\s{2,}/g, " ").trim();
    if (name.length < 2) continue;
    return titleCase(name).slice(0, 40);
  }
  return "";
}

function titleCase(s: string): string {
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s;
  return s.toLowerCase().replace(/(^|[\s&-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

function findMethod(text: string): Method {
  const t = text.toLowerCase();
  if (/\bupi\b|\bvpa\b|@[a-z]+/.test(t)) return "upi";
  if (/\bcard\b/.test(t)) return "card";
  if (/\batm\b|withdraw/.test(t)) return "cash";
  if (/neft|imps|rtgs|a\/c|account|debited/.test(t)) return "bank";
  return "other";
}

const CATEGORY_HINTS: [string, RegExp][] = [
  ["food", /swiggy|zomato|restaurant|cafe|caf[eé]|domino|pizza|mcdonald|kfc|burger|starbucks|chai|bakery|biryani|dhaba|eatery|food/i],
  ["groceries", /bigbasket|blinkit|zepto|dmart|d-mart|grocer|instamart|jiomart|grofers|more retail|reliance fresh|kirana|milk|dairy/i],
  ["transport", /uber|ola\b|olacabs|rapido|metro|petrol|fuel|hpcl|iocl|bpcl|indian ?oil|bharat petroleum|fastag|parking|auto/i],
  ["shopping", /amazon|flipkart|myntra|ajio|meesho|nykaa|tata cliq|croma|reliance digital|decathlon|lifestyle|westside|ikea/i],
  ["bills", /airtel|jio|vodafone|\bvi\b|bsnl|electric|bescom|tata power|adani|msedcl|gas|broadband|recharge|bill ?pay|dth|tatasky|tata play|water/i],
  ["entertainment", /netflix|hotstar|spotify|prime video|bookmyshow|pvr|inox|youtube|zee5|sonyliv|jiocinema|gaana|steam|playstation/i],
  ["health", /apollo|pharm|1mg|pharmeasy|netmeds|hospital|clinic|medplus|diagnostic|lab|dental|doctor|practo/i],
  ["travel", /makemytrip|goibibo|indigo|air ?india|vistara|akasa|irctc|oyo|airbnb|cleartrip|yatra|redbus|ixigo|hotel/i],
  ["education", /udemy|coursera|school|college|university|fees|byju|unacademy|book/i],
  ["home", /\brent\b|nobroker|nestaway|maintenance|society|urban ?company|furniture|pepperfry/i],
];

export function guessCategory(text: string): string | null {
  for (const [id, re] of CATEGORY_HINTS) if (re.test(text)) return id;
  return null;
}

export function parseSms(text: string, todayIso = today()): SmsResult {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return { ok: false, reason: "Paste a payment SMS first." };
  const lower = t.toLowerCase();
  const debit = /debit|debited|spent|paid|sent|withdrawn|purchase|txn of|payment of|charged|dr\b/.test(lower);
  const credit = /credited|received|refund|cashback|deposited|cr\b/.test(lower);
  if (credit && !debit) return { ok: false, reason: "This looks like money you received, not an expense." };
  if (/\botp\b|one time password/.test(lower)) return { ok: false, reason: "That's an OTP message, not a payment." };
  const amount = findAmount(t);
  if (!amount) return { ok: false, reason: "Couldn't find an amount like Rs.450 or INR 1,250 in this message." };
  const merchant = findMerchant(t);
  return {
    ok: true,
    expense: { amount, date: findDate(t, todayIso), merchant, method: findMethod(t), category: guessCategory(`${merchant} ${t}`) },
  };
}
