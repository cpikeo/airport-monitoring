"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";
import type { Tone } from "./format";

export const Chip = ({ tone, children, title }: { tone?: Tone; children: ReactNode; title?: string }) => (
  <span className="cc-chip" data-tone={tone} title={title}>{children}</span>
);

export const Section = ({ title, right, children, className }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cn("border-b border-[var(--cc-line)] px-3 py-2.5", className)}>
    <div className="mb-1.5 flex h-5 items-center justify-between"><h3 className="cc-h">{title}</h3>{right}</div>
    {children}
  </section>
);

export function Tabs<T extends string>({ tabs, value, onChange, right, label }: { tabs: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; right?: ReactNode; label: string }) {
  return (
    <div className="flex h-10 shrink-0 items-end gap-0.5 border-b border-[var(--cc-line)] px-2" role="tablist" aria-label={label}>
      {tabs.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className="cc-tab">{l}</button>
      ))}
      {right && <div className="ml-auto flex items-center pb-1">{right}</div>}
    </div>
  );
}

export const Empty = ({ text, sub }: { text: string; sub?: string }) => (
  <div className="flex h-full min-h-[96px] flex-col items-center justify-center gap-1 px-4 text-center">
    <span className="text-[12.5px] text-[var(--cc-dim)]">{text}</span>
    {sub && <span className="text-[11px] text-[var(--cc-mute)]">{sub}</span>}
  </div>
);

export function KV({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="cc-kv">
      {rows.map(([k, v]) => (<div key={k} className="contents"><dt>{k}</dt><dd>{v}</dd></div>))}
    </dl>
  );
}

/**
 * PagedList — a list that never scrolls. The page size is derived from the measured body height and the fixed row height,
 * so every viewport shows exactly as many rows as fit; the rest is reachable through the pager.
 */
export function PagedList<T>({ items, rowH, getKey, render, empty, activeKey, unit = "项" }: {
  items: T[]; rowH: number; getKey: (t: T) => string; render: (t: T) => ReactNode; empty: ReactNode; activeKey?: string | null; unit?: string;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(8);
  const [page, setPage] = useState(0);
  const [seen, setSeen] = useState<string | null | undefined>(undefined);

  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize(Math.max(1, Math.floor(el.clientHeight / rowH))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [rowH]);

  // jump to the page that holds the active row when the selection changes elsewhere (map click, alert link…)
  if (activeKey !== seen) {
    setSeen(activeKey);
    const i = activeKey ? items.findIndex((x) => getKey(x) === activeKey) : -1;
    if (i >= 0) setPage(Math.floor(i / size));
  }
  const pages = Math.max(1, Math.ceil(items.length / size));
  const cur = Math.min(page, pages - 1);
  const slice = items.slice(cur * size, cur * size + size);
  const from = items.length ? cur * size + 1 : 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={body} className="min-h-0 flex-1 overflow-hidden">
        {items.length ? slice.map((t) => <div key={getKey(t)} style={{ height: rowH }}>{render(t)}</div>) : empty}
      </div>
      <div className="flex h-8 shrink-0 items-center justify-between border-t border-[var(--cc-line)] px-3 text-[11px] text-[var(--cc-dim)]">
        <span className="cc-num">{items.length ? `${from}–${from + slice.length - 1} / ${items.length} ${unit}` : `0 ${unit}`}</span>
        <span className="flex items-center gap-1">
          <button className="cc-btn !h-6 !w-6 !justify-center !px-0" disabled={cur === 0} onClick={() => setPage(cur - 1)} aria-label="上一页"><ChevronLeft size={14} strokeWidth={1.75} /></button>
          <span className="cc-num w-9 text-center">{cur + 1}/{pages}</span>
          <button className="cc-btn !h-6 !w-6 !justify-center !px-0" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} aria-label="下一页"><ChevronRight size={14} strokeWidth={1.75} /></button>
        </span>
      </div>
    </div>
  );
}
