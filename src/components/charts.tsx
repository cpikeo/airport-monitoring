"use client";

import { cn } from "../utils/cn";

/** Low-saturation, colour-blind-friendly chart palette */
export const PALETTE = ["#2c4a73", "#6d8fb8", "#b8a47a", "#a9645a", "#7f9f8f", "#9aa3b2"];
export const RISK_COLOR = { high: "#a8382d", mid: "#c9a05a", low: "#8fa9c8" } as const;

export function HBars({
  items,
  max,
  unit = "",
}: {
  items: { label: string; value: number; color?: string }[];
  max?: number;
  unit?: string;
}) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((it, i) => (
        <li key={it.label} className="grid grid-cols-[72px_1fr_36px] items-center gap-3 text-xs">
          <span className="truncate text-ink-600">{it.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-wash">
            <span
              className="block h-full rounded-full"
              style={{ width: `${(it.value / m) * 100}%`, background: it.color ?? PALETTE[i % PALETTE.length] }}
            />
          </span>
          <span className="num text-right font-medium text-ink-900">
            {it.value}
            {unit}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function StackedBars({
  data,
  height = 160,
  highlightFrom,
}: {
  data: { h: string; high: number; mid: number; low: number }[];
  height?: number;
  highlightFrom?: number;
}) {
  const max = Math.max(4, ...data.map((d) => d.high + d.mid + d.low));
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  return (
    <div className="flex gap-2" style={{ height }}>
      <div className="flex w-5 flex-col-reverse justify-between pb-5 text-right text-[10px] text-ink-400">
        {ticks.map((t) => (
          <span key={t} className="num leading-none">
            {t}
          </span>
        ))}
      </div>
      <div className="relative flex-1 pb-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
          {[0, 1, 2].map((i) => (
            <span key={i} className={cn("h-px w-full", i === 2 ? "bg-line-strong" : "bg-line")} />
          ))}
        </div>
        <div className="relative flex h-full items-end gap-[3px]">
          {data.map((d, i) => {
            const tot = d.high + d.mid + d.low;
            const future = highlightFrom !== undefined && i > highlightFrom;
            return (
              <div
                key={d.h}
                className="group relative flex h-full flex-1 flex-col-reverse"
                title={`${d.h}:00  高 ${d.high} / 中 ${d.mid} / 低 ${d.low}`}
              >
                <div className={cn("flex flex-col-reverse overflow-hidden rounded-t-[2px]", future && "opacity-30")} style={{ height: `${(tot / max) * 100}%` }}>
                  <span style={{ height: `${(d.low / (tot || 1)) * 100}%`, background: RISK_COLOR.low }} />
                  <span style={{ height: `${(d.mid / (tot || 1)) * 100}%`, background: RISK_COLOR.mid }} />
                  <span style={{ height: `${(d.high / (tot || 1)) * 100}%`, background: RISK_COLOR.high }} />
                </div>
                {i % 3 === 0 && (
                  <span className="num absolute -bottom-5 left-1/2 -translate-x-1/2 text-[10px] text-ink-400">{d.h}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Donut({
  items,
  size = 132,
  center,
}: {
  items: { label: string; value: number; color?: string }[];
  size?: number;
  center?: { value: string | number; label: string };
}) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  const r = 52;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <svg viewBox="0 0 140 140" width={size} height={size} className="shrink-0">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#f1f0ec" strokeWidth="14" />
      {items.map((it, i) => {
        const len = (it.value / total) * c;
        const el = (
          <circle
            key={it.label}
            cx="70"
            cy="70"
            r={r}
            fill="none"
            stroke={it.color ?? PALETTE[i % PALETTE.length]}
            strokeWidth="14"
            strokeDasharray={`${Math.max(0, len - 1.5)} ${c - Math.max(0, len - 1.5)}`}
            strokeDashoffset={-acc}
            transform="rotate(-90 70 70)"
          />
        );
        acc += len;
        return el;
      })}
      {center && (
        <>
          <text x="70" y="68" textAnchor="middle" className="num" fontSize="22" fontWeight="600" fill="#1a1f29">
            {center.value}
          </text>
          <text x="70" y="85" textAnchor="middle" fontSize="10" fill="#6b7585">
            {center.label}
          </text>
        </>
      )}
    </svg>
  );
}

export function Legend({ items }: { items: { label: string; value?: number | string; color: string }[] }) {
  return (
    <ul className="space-y-2 text-xs">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span className="size-2 rounded-[2px]" style={{ background: i.color }} />
          <span className="text-ink-600">{i.label}</span>
          {i.value !== undefined && <span className="num ml-auto font-medium text-ink-900">{i.value}</span>}
        </li>
      ))}
    </ul>
  );
}
