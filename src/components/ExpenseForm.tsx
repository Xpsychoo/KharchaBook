"use client";

import { useMemo, useRef, useState } from "react";
import { addDays, friendlyDate } from "@/lib/dates";
import { formatINR, parseRupees, toRupeeInput } from "@/lib/money";
import { METHODS, newExpense, normalizeTag, OTHER, uid, type Expense, type Method, type Recurring } from "@/lib/model";
import { applyRecurring } from "@/lib/recurring";
import { parseSms } from "@/lib/sms";
import { tagUsage } from "@/lib/stats";
import { useApp } from "./AppContext";
import { Button, cn, Icon, Sheet } from "./ui";

export function ExpenseForm({ expense, prefill, onClose }: { expense: Expense | null; prefill?: Partial<Expense>; onClose: () => void }) {
  const { data, update, today, toast } = useApp();
  const start = expense ?? prefill ?? {};
  const [amountText, setAmountText] = useState(start.amount ? toRupeeInput(start.amount) : "");
  const [category, setCategory] = useState(start.category ?? OTHER);
  const [date, setDate] = useState(start.date ?? today);
  const [tags, setTags] = useState<string[]>(start.tags ?? []);
  const [tagDraft, setTagDraft] = useState("");
  const [note, setNote] = useState(start.note ?? "");
  const [method, setMethod] = useState<Method>(start.method ?? "upi");
  const [repeat, setRepeat] = useState(false);
  const [sms, setSms] = useState<{ open: boolean; text: string; error: string | null }>({ open: false, text: "", error: null });
  const amountRef = useRef<HTMLInputElement>(null);

  // A tap on the (invisible) date input opens the calendar by itself on phones. Desktop Chrome only
  // opens it from its hidden calendar icon, so for mouse clicks ask for the picker explicitly.
  const openDatePicker = (e: React.MouseEvent<HTMLInputElement>) => {
    const pointer = (e.nativeEvent as PointerEvent).pointerType;
    if (pointer !== "mouse") return;
    try {
      e.currentTarget.showPicker();
    } catch {
      // Not supported or already open: the browser's own click behaviour still applies.
    }
  };

  const amount = parseRupees(amountText);
  const valid = amount !== null && amount > 0;
  const recurringSource = expense?.recurringId ? data.recurring.find((r) => r.id === expense.recurringId) : undefined;

  const allTags = useMemo(() => tagUsage(data.expenses), [data.expenses]);
  const draft = normalizeTag(tagDraft);
  const suggestions = allTags.filter((t) => !tags.includes(t) && (!draft || t.startsWith(draft))).slice(0, 8);

  const addTag = (raw: string) => {
    const t = normalizeTag(raw);
    if (t && !tags.includes(t) && tags.length < 10) setTags([...tags, t]);
    setTagDraft("");
  };

  const readSms = () => {
    const r = parseSms(sms.text, today);
    if (!r.ok) return setSms({ ...sms, error: r.reason });
    const e = r.expense;
    setAmountText(toRupeeInput(e.amount));
    if (e.date) setDate(e.date);
    if (e.category) setCategory(e.category);
    setMethod(e.method);
    if (e.merchant && !note) setNote(e.merchant);
    setSms({ open: false, text: "", error: null });
  };

  const save = () => {
    if (!valid) {
      amountRef.current?.focus();
      return;
    }
    const finalTags = draft && !tags.includes(draft) ? [...tags, draft] : tags;
    const fields = { amount: amount!, category, date, tags: finalTags, note: note.trim(), method };
    if (expense) {
      update((d) => ({ ...d, expenses: d.expenses.map((e) => (e.id === expense.id ? { ...e, ...fields } : e)) }));
      toast("Expense updated");
    } else {
      const e = newExpense(fields);
      if (repeat) {
        const r: Recurring = { id: uid(), ...fields, day: Math.min(28, Number(date.slice(8))), start: date, lastMonth: date.slice(0, 7), active: true };
        e.recurringId = r.id;
        // A repeat that starts in the past fills in the months since, straight away.
        update((d) => applyRecurring({ ...d, expenses: [...d.expenses, e], recurring: [...d.recurring, r] }, today).data);
      } else {
        update((d) => ({ ...d, expenses: [...d.expenses, e] }));
      }
      toast(`Added ${formatINR(e.amount)}${date !== today ? ` on ${friendlyDate(date, today)}` : ""}`);
    }
    onClose();
  };

  const remove = () => {
    if (!expense) return;
    const snapshot = expense;
    update((d) => ({ ...d, expenses: d.expenses.filter((e) => e.id !== snapshot.id) }));
    toast("Expense deleted", () => update((d) => ({ ...d, expenses: [...d.expenses, snapshot] })));
    onClose();
  };

  return (
    <Sheet
      title={expense ? "Edit expense" : "Add expense"}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          {expense && (
            <Button variant="danger" onClick={remove} aria-label="Delete expense">
              <Icon.Trash />
            </Button>
          )}
          <Button variant="primary" className="min-h-12 flex-1 text-base" onClick={save} disabled={!valid}>
            <Icon.Check /> {expense ? "Save changes" : valid ? `Add ${formatINR(amount!)}` : "Add expense"}
          </Button>
        </div>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-5"
      >
        {/* Amount */}
        <div className="text-center">
          <label htmlFor="amount" className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Amount
          </label>
          <div className="mt-1 flex items-center justify-center gap-1">
            <span className="text-3xl font-bold text-slate-400">₹</span>
            <input
              id="amount"
              ref={amountRef}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              autoFocus={!expense && !prefill?.amount}
              value={amountText}
              onChange={(e) => setAmountText(e.target.value.replace(/[^\d.,]/g, ""))}
              className="w-48 border-b-2 border-slate-200 bg-transparent pb-1 text-center text-4xl font-extrabold text-slate-900 tabular-nums placeholder:text-slate-300 focus:border-brand-500 focus:outline-none"
            />
          </div>
          {!expense && (
            <button
              type="button"
              onClick={() => setSms((s) => ({ ...s, open: !s.open, error: null }))}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
            >
              <Icon.Message width={16} height={16} /> Paste a bank SMS
            </button>
          )}
        </div>

        {sms.open && (
          <div className="rounded-2xl border border-brand-200 bg-brand-50/60 p-3">
            <label htmlFor="sms" className="text-xs font-medium text-slate-600">
              Paste the payment alert from your bank or UPI app. It&apos;s read on this phone and never sent anywhere.
            </label>
            <textarea
              id="sms"
              rows={3}
              value={sms.text}
              onChange={(e) => setSms({ ...sms, text: e.target.value, error: null })}
              placeholder="Rs.450.00 debited from A/c XX1234 on 03-12-26 to VPA swiggy@icici…"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-2 text-sm focus:border-brand-500"
            />
            {sms.error && <p className="mt-1 text-xs font-medium text-rose-600">{sms.error}</p>}
            <div className="mt-2 flex gap-2">
              {"clipboard" in navigator && "readText" in navigator.clipboard && (
                <Button
                  className="min-h-9 text-xs"
                  onClick={async () => {
                    try {
                      const text = await navigator.clipboard.readText();
                      setSms({ open: true, text, error: null });
                    } catch {
                      setSms({ ...sms, error: "Couldn't read the clipboard. Long-press the box and paste." });
                    }
                  }}
                >
                  Paste
                </Button>
              )}
              <Button variant="primary" className="min-h-9 text-xs" onClick={readSms} disabled={!sms.text.trim()}>
                Fill from SMS
              </Button>
            </div>
          </div>
        )}

        {/* Category */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">Category</legend>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {data.categories.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => setCategory(c.id)}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-xl border px-1 py-2 text-[11px] leading-tight font-medium",
                  category === c.id ? "border-brand-500 bg-brand-50 text-brand-800 ring-1 ring-brand-500" : "border-slate-200 text-slate-600 hover:bg-slate-50",
                )}
              >
                <span className="text-xl" aria-hidden="true">
                  {c.emoji}
                </span>
                <span className="line-clamp-2 w-full text-center [overflow-wrap:anywhere] hyphens-auto">{c.name}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {/* Date */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">Date</legend>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {[
              [today, "Today"],
              [addDays(today, -1), "Yesterday"],
            ].map(([d, label]) => (
              <button
                key={d}
                type="button"
                aria-pressed={date === d}
                onClick={() => setDate(d!)}
                className={cn("h-10 rounded-xl border px-4 text-sm font-semibold", date === d ? "border-brand-500 bg-brand-50 text-brand-800" : "border-slate-200 text-slate-600")}
              >
                {label}
              </button>
            ))}
            {/* The real date input sits invisibly on top of the chip, so a tap on a phone opens the
                native calendar directly; that's the only way that works everywhere, including iOS
                Safari and in-app browsers. Desktop browsers need showPicker() on click. */}
            <span className="relative">
              <input
                type="date"
                aria-label="Expense date"
                value={date}
                onClick={openDatePicker}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="peer absolute inset-0 z-10 h-full w-full min-w-0 cursor-pointer appearance-none opacity-0"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500",
                  date < addDays(today, -1) || date > today ? "border-brand-500 bg-brand-50 text-brand-800" : "border-slate-200 text-slate-600",
                )}
              >
                <Icon.Calendar width={18} height={18} />
                {date < addDays(today, -1) || date > today ? friendlyDate(date, today) : "Pick a date"}
              </span>
            </span>
          </div>
        </fieldset>

        {/* Tags */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Tags <span className="font-normal text-slate-400">(optional)</span>
          </legend>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 p-1.5 focus-within:border-brand-500">
            {tags.map((t) => (
              <span key={t} className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-100 pr-1 pl-2.5 text-sm font-semibold text-brand-800">
                #{t}
                <button type="button" aria-label={`Remove tag ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))} className="rounded p-0.5 hover:bg-brand-200">
                  <Icon.X width={14} height={14} />
                </button>
              </span>
            ))}
            <input
              aria-label="Add a tag"
              value={tagDraft}
              placeholder={tags.length ? "Add another" : "e.g. marriage, new year, household"}
              enterKeyHint="done"
              onChange={(e) => {
                const v = e.target.value;
                if (v.endsWith(",")) addTag(v.slice(0, -1));
                else setTagDraft(v);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && tagDraft.trim()) {
                  e.preventDefault();
                  addTag(tagDraft);
                } else if (e.key === "Backspace" && !tagDraft && tags.length) setTags(tags.slice(0, -1));
              }}
              className="h-8 min-w-32 flex-1 bg-transparent px-1 text-sm focus:outline-none"
            />
          </div>
          {(suggestions.length > 0 || draft) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {draft && !allTags.includes(draft) && !tags.includes(draft) && (
                <button type="button" onClick={() => addTag(draft)} className="h-7 rounded-lg border border-dashed border-brand-400 px-2 text-xs font-semibold text-brand-700">
                  + Create #{draft}
                </button>
              )}
              {suggestions.map((t) => (
                <button key={t} type="button" onClick={() => addTag(t)} className="h-7 rounded-lg bg-slate-100 px-2 text-xs font-semibold text-slate-600 hover:bg-slate-200">
                  #{t}
                </button>
              ))}
            </div>
          )}
        </fieldset>

        {/* Note */}
        <div>
          <label htmlFor="note" className="text-sm font-semibold text-slate-800">
            Note <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="note"
            value={note}
            maxLength={200}
            placeholder="Swiggy dinner, electricity bill…"
            onChange={(e) => setNote(e.target.value)}
            className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm focus:border-brand-500"
          />
        </div>

        {/* Payment method */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">Paid by</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={method === m.id}
                onClick={() => setMethod(m.id)}
                className={cn("h-9 rounded-xl border px-3 text-sm font-semibold", method === m.id ? "border-brand-500 bg-brand-50 text-brand-800" : "border-slate-200 text-slate-600")}
              >
                {m.label}
              </button>
            ))}
          </div>
        </fieldset>

        {!expense && (
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-3">
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} className="mt-0.5 h-5 w-5 accent-brand-600" />
            <span>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <Icon.Repeat width={16} height={16} /> Repeat every month
              </span>
              <span className="block text-xs text-slate-500">
                For rent, EMIs and subscriptions. Adds itself on day {Math.min(28, Number(date.slice(8)))} of each month.
              </span>
            </span>
          </label>
        )}
        {recurringSource && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Icon.Repeat width={14} height={14} /> Added by a monthly repeat. Change or stop the repeat in More.
          </p>
        )}
        <button type="submit" className="sr-only" tabIndex={-1}>
          Save
        </button>
      </form>
    </Sheet>
  );
}
