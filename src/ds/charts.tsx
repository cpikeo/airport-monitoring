import type { ReactNode } from 'react';
import { cn } from '../lib/util';

export const C = {
  brand: '#2457b8', brandSoft: '#bfd2f6', ok: '#14795a', warn: '#b2700d', bad: '#c4372f', info: '#3b6fa0', mute: '#a3adbd', violet: '#6a47c9',
};

export function Donut({ segments, size = 132, center }: { segments: { label: string; value: number; color: string }[]; size?: number; center?: ReactNode }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#edf0f5" strokeWidth={12} />
        {segments.filter((s) => s.value > 0).map((s) => {
          const len = (s.value / total) * c;
          const el = <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={12} strokeDasharray={`${Math.max(0, len - 2)} ${c - len + 2}`} strokeDashoffset={-acc} />;
          acc += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{center}</div>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; value: number | string; color: string }[] }) {
  return (
    <ul className="flex min-w-0 flex-1 flex-col gap-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2 text-[12.5px]">
          <i className="h-2 w-2 shrink-0 rounded-sm" style={{ background: i.color }} />
          <span className="flex-1 truncate text-ink-2">{i.label}</span>
          <span className="num font-medium text-ink">{i.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function HBars({ items, max }: { items: { label: string; value: number; color?: string; sub?: string }[]; max?: number }) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex items-baseline justify-between text-[12.5px]">
            <span className="text-ink-2">{i.label}</span>
            <span className="num font-medium text-ink">{i.value}{i.sub && <span className="ml-1 font-normal text-ink-3">{i.sub}</span>}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full" style={{ width: `${(i.value / m) * 100}%`, background: i.color ?? C.brand }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Columns({ data, height = 140, highlight }: { data: { label: string; value: number; sub?: number }[]; height?: number; highlight?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {data.map((d, i) => (
          <div key={d.label} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.label}：${d.value}`}>
            <div className={cn('w-full rounded-t-[3px] transition-colors', i === highlight ? 'bg-brand-600' : 'bg-brand-200 group-hover:bg-brand-500')} style={{ height: `${Math.max(d.value ? 4 : 1, (d.value / max) * 100)}%` }} />
            {d.sub ? <div className="absolute inset-x-0 bottom-0 rounded-t-[3px] bg-bad-600/80" style={{ height: `${(d.sub / max) * 100}%` }} /> : null}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 text-[11px] text-ink-3">
        {data.map((d, i) => <span key={d.label} className="num flex-1 text-center">{i % 2 === 0 ? d.label : ''}</span>)}
      </div>
    </div>
  );
}

export function Area({ values, height = 64, color = C.brand, labels, dark }: { values: number[]; height?: number; color?: string; labels?: string[]; dark?: boolean }) {
  const w = 300;
  const max = Math.max(1, ...values) * 1.15;
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * w, height - (v / max) * (height - 6) - 3] as const);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const id = `g${color.slice(1)}${dark ? 'd' : 'l'}`;
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity={dark ? 0.4 : 0.22} /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        <path d={`${line} L${w} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth={1.8} vectorEffect="non-scaling-stroke" />
      </svg>
      {labels && <div className="mt-1 flex justify-between text-[11px] text-ink-3">{labels.map((l) => <span key={l} className="num">{l}</span>)}</div>}
    </div>
  );
}
