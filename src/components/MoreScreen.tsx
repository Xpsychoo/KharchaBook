"use client";

import { useRef, useState } from "react";
import { formatINR } from "@/lib/money";
import { emptyData, normalizeData, OTHER, uid, type Data } from "@/lib/model";
import { backupFile, download, toCsv } from "@/lib/storage";
import { useApp } from "./AppContext";
import { AmountInput, Button, Card, cn, Empty, Icon, IconButton } from "./ui";

export function MoreScreen() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-slate-900">More</h1>
      <Budgets />
      <Repeats />
      <Categories />
      <Backup />
      <p className="px-2 pb-4 text-center text-xs text-slate-400">
        Kharcha keeps everything in this browser. Nothing is uploaded, so export a backup now and then, and before clearing your browser data. Built by Ajay Kumar.
      </p>
      <p className="pb-6 text-center">
        <a href="https://buymeachai.in/kumarajay27" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-br from-amber-400 to-orange-500 px-3.5 py-1.5 text-sm font-bold text-amber-950 shadow-sm shadow-orange-500/30 transition hover:-translate-y-px hover:shadow-md hover:shadow-orange-500/40">
            <span aria-hidden="true">☕</span> Buy me a chai
          </a>
      </p>
    </div>
  );
}

function Budgets() {
  const { data, update } = useApp();
  const set = (id: string, v: number) =>
    update((d) => {
      const categories = { ...d.budgets.categories };
      if (v > 0) categories[id] = v;
      else delete categories[id];
      return { ...d, budgets: { ...d.budgets, categories } };
    });
  const total = Object.values(data.budgets.categories).reduce((a, b) => a + b, 0);
  return (
    <Card>
      <details>
        <summary className="flex cursor-pointer list-none items-center justify-between">
          <span>
            <span className="block font-bold text-slate-900">Monthly budgets</span>
            <span className="block text-xs text-slate-500">{total ? `${formatINR(total)} a month across categories` : "Get a warning at 80% of a category's limit"}</span>
          </span>
          <Icon.Chevron className="text-slate-400 transition-transform" />
        </summary>
        <ul className="mt-3 space-y-2">
          {data.categories.map((c) => (
            <li key={c.id} className="flex items-center gap-2">
              <span aria-hidden="true">{c.emoji}</span>
              <label htmlFor={`b-${c.id}`} className="min-w-0 flex-1 truncate text-sm text-slate-700">
                {c.name}
              </label>
              <AmountInput id={`b-${c.id}`} className="w-32" value={data.budgets.categories[c.id] ?? 0} onChange={(v) => set(c.id, v)} />
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

function Repeats() {
  const { data, update, category, toast } = useApp();
  return (
    <Card>
      <h2 className="font-bold text-slate-900">Monthly repeats</h2>
      <p className="text-xs text-slate-500">To add one, tick &quot;Repeat every month&quot; when adding an expense.</p>
      {data.recurring.length ? (
        <ul className="mt-3 divide-y divide-slate-100">
          {data.recurring.map((r) => {
            const c = category(r.category);
            return (
              <li key={r.id} className={cn("flex items-center gap-3 py-2.5", !r.active && "opacity-60")}>
                <span className="text-xl" aria-hidden="true">
                  {c.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900">{r.note || c.name}</span>
                  <span className="block text-xs text-slate-500">
                    {formatINR(r.amount)} on day {r.day} · {r.active ? "active" : "paused"}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  className="min-h-9 px-3 text-xs"
                  onClick={() => update((d) => ({ ...d, recurring: d.recurring.map((x) => (x.id === r.id ? { ...x, active: !x.active, lastMonth: x.active ? x.lastMonth : latest(x.lastMonth) } : x)) }))}
                >
                  {r.active ? "Pause" : "Resume"}
                </Button>
                <IconButton
                  label={`Delete repeat ${r.note || c.name}`}
                  onClick={() => {
                    update((d) => ({ ...d, recurring: d.recurring.filter((x) => x.id !== r.id) }));
                    toast("Repeat stopped. Past expenses are kept.", () => update((d) => ({ ...d, recurring: [...d.recurring, r] })));
                  }}
                >
                  <Icon.Trash />
                </IconButton>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-3">
          <Empty>No monthly repeats yet.</Empty>
        </div>
      )}
    </Card>
  );
}

/** Resuming a paused repeat starts from this month, rather than back-filling the paused months. */
function latest(lastMonth: string | null): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  const prev = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return lastMonth && lastMonth > prev ? lastMonth : prev;
}

function Categories() {
  const { data, update, toast } = useApp();
  const [emoji, setEmoji] = useState("");
  const [name, setName] = useState("");
  const counts = new Map<string, number>();
  for (const e of data.expenses) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);

  const add = () => {
    const n = name.trim();
    if (!n) return;
    update((d) => ({ ...d, categories: [...d.categories.filter((c) => c.id !== OTHER), { id: uid(), name: n.slice(0, 40), emoji: emoji.trim() || "🏷️" }, ...d.categories.filter((c) => c.id === OTHER)] }));
    setName("");
    setEmoji("");
  };

  const remove = (id: string, label: string) => {
    const n = counts.get(id) ?? 0;
    if (n && !confirm(`Delete "${label}"? Its ${n} expense${n === 1 ? "" : "s"} will move to Other.`)) return;
    update((d) => {
      const categories = { ...d.budgets.categories };
      delete categories[id];
      return {
        ...d,
        categories: d.categories.filter((c) => c.id !== id),
        expenses: d.expenses.map((e) => (e.category === id ? { ...e, category: OTHER } : e)),
        recurring: d.recurring.map((r) => (r.category === id ? { ...r, category: OTHER } : r)),
        budgets: { ...d.budgets, categories },
      };
    });
    toast(`Deleted ${label}`);
  };

  return (
    <Card>
      <details>
        <summary className="flex cursor-pointer list-none items-center justify-between">
          <span>
            <span className="block font-bold text-slate-900">Categories</span>
            <span className="block text-xs text-slate-500">{data.categories.length} categories · rename or add your own</span>
          </span>
          <Icon.Chevron className="text-slate-400 transition-transform" />
        </summary>
        <ul className="mt-3 space-y-1.5">
          {data.categories.map((c) => (
            <li key={c.id} className="flex items-center gap-2">
              <input
                aria-label={`Emoji for ${c.name}`}
                value={c.emoji}
                maxLength={8}
                onChange={(e) => update((d) => ({ ...d, categories: d.categories.map((x) => (x.id === c.id ? { ...x, emoji: e.target.value } : x)) }))}
                className="h-10 w-12 rounded-xl border border-slate-200 text-center text-lg"
              />
              <input
                aria-label="Category name"
                value={c.name}
                maxLength={40}
                onChange={(e) => update((d) => ({ ...d, categories: d.categories.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)) }))}
                className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
              />
              <span className="w-10 text-right text-xs text-slate-400 tabular-nums">{counts.get(c.id) ?? 0}</span>
              {c.id !== OTHER ? (
                <IconButton label={`Delete ${c.name}`} onClick={() => remove(c.id, c.name)}>
                  <Icon.Trash />
                </IconButton>
              ) : (
                <span className="w-10" />
              )}
            </li>
          ))}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input aria-label="New category emoji" placeholder="🐶" value={emoji} maxLength={8} onChange={(e) => setEmoji(e.target.value)} className="h-10 w-12 rounded-xl border border-slate-200 text-center text-lg" />
          <input
            aria-label="New category name"
            placeholder="New category, e.g. Pets"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
          />
          <Button type="submit" disabled={!name.trim()}>
            <Icon.Plus /> Add
          </Button>
        </form>
      </details>
    </Card>
  );
}

function Backup() {
  const { data, update, today, category, toast } = useApp();
  const file = useRef<HTMLInputElement>(null);
  const size = new Blob([JSON.stringify(data)]).size;

  const importFile = async (f: File) => {
    let incoming: Data;
    try {
      if (f.size > 20 * 1024 * 1024) throw new Error("too big");
      incoming = normalizeData(JSON.parse(await f.text()));
    } catch {
      toast("That file isn't a Kharcha backup.");
      return;
    }
    const replace = data.expenses.length === 0 || confirm(`Replace your ${data.expenses.length} expenses with the ${incoming.expenses.length} in this backup?\n\nCancel to merge them instead.`);
    if (replace) {
      update(() => incoming);
      toast(`Restored ${incoming.expenses.length} expenses`);
    } else {
      update((d) => {
        const ids = new Set(d.expenses.map((e) => e.id));
        const catIds = new Set(d.categories.map((c) => c.id));
        const recIds = new Set(d.recurring.map((r) => r.id));
        const added = incoming.expenses.filter((e) => !ids.has(e.id));
        return {
          ...d,
          expenses: [...d.expenses, ...added],
          categories: [...d.categories, ...incoming.categories.filter((c) => !catIds.has(c.id))],
          recurring: [...d.recurring, ...incoming.recurring.filter((r) => !recIds.has(r.id))],
          budgets: { categories: { ...incoming.budgets.categories, ...d.budgets.categories }, tags: { ...incoming.budgets.tags, ...d.budgets.tags } },
        };
      });
      toast("Backup merged");
    }
  };

  return (
    <Card>
      <h2 className="font-bold text-slate-900">Your data</h2>
      <p className="text-xs text-slate-500">
        {data.expenses.length} expenses · {size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`} stored on this device
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button onClick={() => download(backupFile(data), `kharcha-backup-${today}.json`)}>
          <Icon.Download width={18} height={18} /> Backup
        </Button>
        <Button onClick={() => file.current?.click()}>
          <Icon.Upload width={18} height={18} /> Restore
        </Button>
        <Button
          className="col-span-2"
          disabled={!data.expenses.length}
          onClick={() => download(new Blob([toCsv(data.expenses, (id) => category(id).name)], { type: "text/csv" }), `kharcha-${today}.csv`)}
        >
          <Icon.Download width={18} height={18} /> Export all to CSV (Excel, Sheets)
        </Button>
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) importFile(f);
        }}
      />
      <Button
        variant="danger"
        className="mt-4 w-full"
        disabled={!data.expenses.length && !data.recurring.length}
        onClick={() => {
          if (!confirm("Delete all expenses, tags, budgets and repeats from this device? This can't be undone. Export a backup first if you might need it.")) return;
          update(() => emptyData());
          toast("All data deleted");
        }}
      >
        <Icon.Trash width={18} height={18} /> Delete all data
      </Button>
    </Card>
  );
}
