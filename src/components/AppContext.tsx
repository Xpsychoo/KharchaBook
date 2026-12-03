"use client";

import { createContext, useContext } from "react";
import type { ISODate, Period } from "@/lib/dates";
import type { Category, Data, Expense } from "@/lib/model";
import type { Filter } from "@/lib/stats";

export type Tab = "overview" | "expenses" | "tags" | "more";

export interface AppApi {
  data: Data;
  update: (fn: (d: Data) => Data) => void;
  today: ISODate;
  category: (id: string) => Category;
  /** Open the add sheet, optionally pre-filled (e.g. a date picked on the calendar). */
  openAdd: (prefill?: Partial<Expense>) => void;
  openEdit: (id: string) => void;
  /** Jump to the expense list with a filter applied. */
  showExpenses: (filter: Filter) => void;
  showTag: (tag: string | null) => void;
  toast: (message: string, undo?: () => void) => void;
  /** The period the overview is showing, shared so drill-downs keep context. */
  period: Period;
  setPeriod: (p: Period) => void;
}

export const AppContext = createContext<AppApi | null>(null);

export function useApp(): AppApi {
  const api = useContext(AppContext);
  if (!api) throw new Error("useApp outside AppContext");
  return api;
}
