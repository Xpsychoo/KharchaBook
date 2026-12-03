"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { periodOf, today as todayIso, type Period } from "@/lib/dates";
import { OTHER, type Category, type Data, type Expense } from "@/lib/model";
import { applyRecurring } from "@/lib/recurring";
import type { Filter } from "@/lib/stats";
import { loadData, saveData } from "@/lib/storage";
import { AppContext, type AppApi, type Tab } from "./AppContext";
import { ExpenseForm } from "./ExpenseForm";
import { ExpensesScreen } from "./ExpensesScreen";
import { MoreScreen } from "./MoreScreen";
import { Overview } from "./Overview";
import { TagsScreen } from "./TagsScreen";
import { cn, Icon } from "./ui";

interface Nav {
  tab: Tab;
  tag: string | null;
  sheet: boolean;
}

type SheetState = { mode: "add"; prefill?: Partial<Expense> } | { mode: "edit"; id: string } | null;

function navFrom(state: unknown): Nav {
  const s = (state as { nav?: Nav } | null)?.nav;
  return s && ["overview", "expenses", "tags", "more"].includes(s.tab) ? s : { tab: "overview", tag: null, sheet: false };
}

/** Loads saved data and adds any monthly expenses that came due while the app was closed. */
function initialState(): { data: Data; added: number } {
  return applyRecurring(loadData(), todayIso());
}

export default function App() {
  const [boot] = useState(initialState);
  const [data, setData] = useState<Data>(boot.data);
  const [nav, setNav] = useState<Nav>(() => ({ ...navFrom(history.state), sheet: false }));
  const [sheet, setSheet] = useState<SheetState>(null);
  const [filter, setFilter] = useState<Filter>({});
  const [period, setPeriod] = useState<Period>(() => periodOf("month", todayIso()));
  const [toastState, setToastState] = useState<{ id: number; message: string; undo?: () => void } | null>(
    boot.added ? { id: 0, message: `Added ${boot.added} monthly expense${boot.added === 1 ? "" : "s"} that came due` } : null,
  );
  const [saveFailed, setSaveFailed] = useState(false);
  const [today, setToday] = useState(todayIso);
  const navRef = useRef(nav);
  useEffect(() => {
    navRef.current = nav;
  }, [nav]);

  // Persist every change. The warning state only changes when saving starts or stops failing.
  const savedOk = useRef(true);
  useEffect(() => {
    const ok = saveData(data);
    if (ok === savedOk.current) return;
    savedOk.current = ok;
    queueMicrotask(() => setSaveFailed(!ok));
  }, [data]);

  // Keep "today" right if the app stays open past midnight, and add repeats that come due.
  useEffect(() => {
    const tick = () => {
      const t = todayIso();
      setToday((prev) => (prev === t ? prev : t));
      setData((d) => applyRecurring(d, t).data);
    };
    const id = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  // Back button / swipe-back closes the sheet, then walks back through tabs.
  useEffect(() => {
    history.replaceState({ nav: { ...navRef.current, sheet: false } }, "");
    const onPop = (e: PopStateEvent) => {
      const next = navFrom(e.state);
      setNav(next);
      if (!next.sheet) setSheet(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!toastState) return;
    const id = setTimeout(() => setToastState((t) => (t?.id === toastState.id ? null : t)), toastState.undo ? 6000 : 3500);
    return () => clearTimeout(id);
  }, [toastState]);

  const go = useCallback((next: Partial<Nav>) => {
    const n = { ...navRef.current, ...next, sheet: false };
    navRef.current = n;
    history.pushState({ nav: n }, "");
    setNav(n);
    window.scrollTo(0, 0);
  }, []);

  const openSheet = useCallback((s: Exclude<SheetState, null>) => {
    setSheet(s);
    const n = { ...navRef.current, sheet: true };
    navRef.current = n;
    history.pushState({ nav: n }, "");
    setNav(n);
  }, []);

  const closeSheet = useCallback(() => {
    if (navRef.current.sheet) history.back();
    else setSheet(null);
  }, []);

  const categories = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const api: AppApi = useMemo(
    () => ({
      data,
      update: (fn) => setData((d) => fn(d)),
      today,
      category: (id: string): Category => categories.get(id) ?? categories.get(OTHER) ?? { id: OTHER, name: "Other", emoji: "📦" },
      openAdd: (prefill) => openSheet({ mode: "add", prefill }),
      openEdit: (id) => openSheet({ mode: "edit", id }),
      showExpenses: (f) => {
        setFilter(f);
        go({ tab: "expenses" });
      },
      showTag: (tag) => go({ tab: "tags", tag }),
      toast: (message, undo) => setToastState({ id: Date.now(), message, undo }),
      period,
      setPeriod,
    }),
    [data, today, categories, openSheet, go, period],
  );

  const editing = sheet?.mode === "edit" ? data.expenses.find((e) => e.id === sheet.id) : undefined;

  return (
    <AppContext.Provider value={api}>
      <div className="mx-auto max-w-2xl px-4 pt-4 pb-28">
        {saveFailed && (
          <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            Your browser didn&apos;t let Kharcha save. Export a backup from More so you don&apos;t lose anything.
          </p>
        )}
        {nav.tab === "overview" && <Overview />}
        {nav.tab === "expenses" && <ExpensesScreen filter={filter} setFilter={setFilter} />}
        {nav.tab === "tags" && <TagsScreen tag={nav.tag} />}
        {nav.tab === "more" && <MoreScreen />}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]" aria-label="Main">
        <div className="mx-auto grid max-w-2xl grid-cols-5 items-center px-2">
          <NavButton icon={<Icon.Chart />} label="Overview" active={nav.tab === "overview"} onClick={() => go({ tab: "overview", tag: null })} />
          <NavButton
            icon={<Icon.List />}
            label="Expenses"
            active={nav.tab === "expenses"}
            onClick={() => {
              setFilter({});
              go({ tab: "expenses", tag: null });
            }}
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => api.openAdd()}
              aria-label="Add expense"
              className="-mt-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30 transition-transform hover:bg-brand-700 active:scale-95"
            >
              <Icon.Plus width={28} height={28} />
            </button>
          </div>
          <NavButton icon={<Icon.Tag />} label="Tags" active={nav.tab === "tags"} onClick={() => go({ tab: "tags", tag: null })} />
          <NavButton icon={<Icon.More />} label="More" active={nav.tab === "more"} onClick={() => go({ tab: "more", tag: null })} />
        </div>
      </nav>

      {sheet && (sheet.mode === "add" || editing) && (
        <ExpenseForm key={sheet.mode === "edit" ? sheet.id : "add"} expense={editing ?? null} prefill={sheet.mode === "add" ? sheet.prefill : undefined} onClose={closeSheet} />
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
        {toastState && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-slate-900 py-2.5 pr-2 pl-4 text-sm font-medium text-white shadow-xl">
            <span>{toastState.message}</span>
            {toastState.undo && (
              <button
                type="button"
                className="rounded-lg px-2 py-1 font-bold text-brand-300 hover:bg-white/10"
                onClick={() => {
                  toastState.undo?.();
                  setToastState(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}

function NavButton({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn("flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors", active ? "text-brand-700" : "text-slate-500 hover:text-slate-800")}
    >
      {icon}
      {label}
    </button>
  );
}
