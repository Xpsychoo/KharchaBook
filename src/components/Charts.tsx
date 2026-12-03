"use client";

import type { ReactNode } from "react";
import { periodDays, weekday, type ISODate, type Period } from "@/lib/dates";
import { formatCompact, formatINR } from "@/lib/money";
import type { Point } from "@/lib/stats";
import { cn } from "./ui";

/** Rounds up to 1, 2 or 5 × 10^n so axis labels read cleanly. */
function niceMax(v: number): number {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/**
 * Single-series bar chart. Tap or hover a bar to read its value; the readout
 * line above the plot doubles as the tooltip, so it works the same on touch.
 */
export function BarChart({
  points,
  selected,
  onSelect,
  highlight,
  height = 150,
  action,
  label,
}: {
  points: Point[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  /** Key of the bar to outline, e.g. today. */
  highlight?: string;
  height?: number;
  /** Extra control shown next to the selected value (e.g. "Open month"). */
  action?: (p: Point) => ReactNode;
  label: string;
}) {
  const max = niceMax(Math.max(...points.map((p) => p.total), 0));
  const sel = points.find((p) => p.key === selected) ?? null;
  const every = points.length > 20 ? 7 : points.length > 12 ? 2 : 1;
  const peak = points.reduce<Point | null>((b, p) => (p.total > 0 && (!b || p.total > b.total) ? p : b), null);

  return (
    <div>
      <div className="flex min-h-9 items-center gap-2 text-sm" aria-live="polite">
        {sel ? (
          <>
            <span className="text-slate-500">{sel.label}</span>
            <span className="font-bold text-slate-900 tabular-nums">{formatINR(sel.total)}</span>
            <span className="ml-auto">{action?.(sel)}</span>
          </>
        ) : peak ? (
          <span className="text-slate-500">
            Highest: <span className="font-semibold text-slate-800">{peak.label}</span> · {formatINR(peak.total)}
          </span>
        ) : (
          <span className="text-slate-400">No spending yet</span>
        )}
      </div>

      <div className="relative mt-1" style={{ height }}>
        {/* Recessive gridlines at the max and half-way, labelled on the left. */}
        {[1, 0.5].map((f) => (
          <div key={f} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-200" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -top-2.5 left-0 bg-white pr-1 text-[10px] text-slate-400 tabular-nums">{formatCompact(max * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 border-b border-slate-300" />
        <div className="absolute inset-0 flex items-end gap-[2px] pl-9" role="group" aria-label={label}>
          {points.map((p) => {
            const h = p.total > 0 ? Math.max(2, (p.total / max) * 100) : 0;
            const isSel = p.key === selected;
            return (
              <button
                key={p.key}
                type="button"
                aria-label={`${p.label}: ${formatINR(p.total)}`}
                aria-pressed={isSel}
                onClick={() => onSelect(isSel ? null : p.key)}
                onPointerEnter={(e) => e.pointerType === "mouse" && onSelect(p.key)}
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center"
              >
                <span
                  className={cn(
                    "block w-full max-w-7 rounded-t-[4px] transition-colors",
                    isSel ? "bg-brand-700" : selected ? "bg-brand-300" : "bg-brand-500 group-hover:bg-brand-600",
                    p.key === highlight && !isSel && h > 0 && "ring-2 ring-brand-300 ring-offset-1",
                  )}
                  style={{ height: `${h}%` }}
                />
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-1 flex gap-[2px] pl-9 text-[10px] text-slate-400" aria-hidden="true">
        {points.map((p, i) => (
          <span key={p.key} className={cn("min-w-0 flex-1 text-center", p.key === selected ? "font-bold text-slate-700" : p.key === highlight && "font-bold text-brand-600")}>
            {i % every === 0 || p.key === highlight ? (
              points.length > 7 && every === 1 ? (
                // Twelve month names don't fit on a small phone: "J F M" there, "Jan Feb Mar" from sm up.
                <>
                  <span className="sm:hidden">{p.short[0]}</span>
                  <span className="hidden sm:inline">{p.short}</span>
                </>
              ) : (
                p.short
              )
            ) : (
              ""
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

export interface BarRow {
  key: string;
  label: string;
  icon?: ReactNode;
  value: number;
  sub?: string;
  /** When set, the bar shows progress against this budget instead of share of the largest row. */
  budget?: number;
  onClick?: () => void;
}

/** Labelled horizontal bars: categories, tags. Direct labels, so colour never carries meaning alone. */
export function BarList({ rows, total }: { rows: BarRow[]; total: number }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-1">
      {rows.map((r) => {
        const over = r.budget ? r.value > r.budget : false;
        const near = r.budget ? !over && r.value >= r.budget * 0.8 : false;
        const width = r.budget ? Math.min(100, (r.value / r.budget) * 100) : (r.value / max) * 100;
        const Tag = r.onClick ? "button" : "div";
        return (
          <li key={r.key}>
            <Tag
              {...(r.onClick ? { type: "button" as const, onClick: r.onClick } : {})}
              className={cn("block w-full rounded-xl px-2 py-2 text-left", r.onClick && "hover:bg-slate-50")}
            >
              <div className="flex items-center gap-2 text-sm">
                {r.icon}
                <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{r.label}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{formatINR(r.value)}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={cn("h-full rounded-full", over ? "bg-rose-500" : near ? "bg-amber-500" : "bg-brand-500")}
                    style={{ width: `${Math.max(r.value > 0 ? 2 : 0, width)}%` }}
                  />
                </div>
                <span className={cn("w-28 shrink-0 text-right text-[11px] tabular-nums", over ? "font-semibold text-rose-600" : near ? "text-amber-700" : "text-slate-400")}>
                  {r.budget
                    ? over
                      ? `${formatCompact(r.value - r.budget)} over budget`
                      : `of ${formatCompact(r.budget)} budget`
                    : (r.sub ?? (total > 0 ? `${Math.round((r.value / total) * 100)}%` : ""))}
                </span>
              </div>
            </Tag>
          </li>
        );
      })}
    </ul>
  );
}

const HEAT = ["bg-slate-100 text-slate-400", "bg-brand-100 text-brand-900", "bg-brand-200 text-brand-900", "bg-brand-400 text-white", "bg-brand-600 text-white"];

/** Month calendar shaded by how much was spent each day. Tap a day to see or add its expenses. */
export function CalendarHeat({
  period,
  totals,
  selected,
  onSelect,
  today,
}: {
  period: Period;
  totals: Map<ISODate, number>;
  selected: ISODate | null;
  onSelect: (d: ISODate) => void;
  today: ISODate;
}) {
  const days = periodDays(period);
  const lead = (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const).indexOf(weekday(days[0]!) as "Mon");
  const values = [...totals.values()].filter((v) => v > 0).sort((a, b) => a - b);
  const q = (f: number) => values[Math.min(values.length - 1, Math.floor(values.length * f))] ?? 0;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  const level = (v: number) => (v <= 0 ? 0 : v <= q1 ? 1 : v <= q2 ? 2 : v <= q3 ? 3 : 4);

  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400" aria-hidden="true">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`pad${i}`} />
        ))}
        {days.map((d) => {
          const v = totals.get(d) ?? 0;
          const future = d > today;
          return (
            <button
              key={d}
              type="button"
              disabled={future}
              aria-pressed={selected === d}
              aria-label={`${d}: ${v ? formatINR(v) : "nothing spent"}`}
              onClick={() => onSelect(d)}
              className={cn(
                "flex aspect-square flex-col items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-transform disabled:opacity-35",
                HEAT[level(v)],
                selected === d && "ring-2 ring-slate-900 ring-offset-1",
                d === today && selected !== d && "ring-2 ring-brand-500",
                !future && "active:scale-95",
              )}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-slate-400" aria-hidden="true">
        Less
        {HEAT.map((c, i) => (
          <span key={i} className={cn("h-3 w-3 rounded-sm", c.split(" ")[0])} />
        ))}
        More
      </div>
    </div>
  );
}
