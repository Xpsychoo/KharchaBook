import { emptyData, normalizeData, type Data, type Expense } from "./model";

/** Everything lives in this browser's localStorage under one key. Nothing is sent anywhere. */

const KEY = "kharcha:data";

export function loadData(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalizeData(JSON.parse(raw)) : emptyData();
  } catch {
    return emptyData();
  }
}

/** Returns false when the browser refused to save (storage full or blocked). */
export function saveData(data: Data): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function backupFile(data: Data): Blob {
  return new Blob([JSON.stringify({ app: "kharcha", exportedAt: new Date().toISOString(), ...data })], { type: "application/json" });
}

function csvCell(v: string | number): string {
  const s = String(v);
  // Quote anything with separators, and neutralise leading = + - @ so spreadsheets don't run it as a formula.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(expenses: Expense[], categoryName: (id: string) => string): string {
  const rows = [["Date", "Amount (INR)", "Category", "Tags", "Payment", "Note"]];
  for (const e of [...expenses].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push([e.date, (e.amount / 100).toFixed(2), categoryName(e.category), e.tags.join(" "), e.method.toUpperCase(), e.note]);
  }
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
