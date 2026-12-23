import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/util';
import { Ico, TONE, type Tone } from './ui';

export function Two({ a, b, mono }: { a: ReactNode; b?: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="truncate font-medium text-ink">{a}</div>
      {b !== undefined && b !== null && <div className={cn('truncate text-[12px] text-ink-3', mono && 'num')}>{b}</div>}
    </div>
  );
}
export function Mono({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return <span className={cn('num text-[12.5px]', strong ? 'font-medium text-ink' : 'text-ink-2')}>{children}</span>;
}
export function IconChip({ icon, tone = 'brand', size = 32 }: { icon: LucideIcon; tone?: Tone; size?: number }) {
  return (
    <span style={{ width: size, height: size }} className={cn('flex shrink-0 items-center justify-center rounded-lg', TONE[tone].bg, TONE[tone].text)}>
      <Ico icon={icon} size={size > 30 ? 16 : 14} />
    </span>
  );
}
export function WithIcon({ icon, tone, a, b, mono }: { icon: LucideIcon; tone?: Tone; a: ReactNode; b?: ReactNode; mono?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <IconChip icon={icon} tone={tone} />
      <Two a={a} b={b} mono={mono} />
    </div>
  );
}
export function Time({ t, sub }: { t: string | null; sub?: string }) {
  if (!t) return <span className="text-ink-4">—</span>;
  return (
    <div className="leading-tight">
      <div className="num text-[12.5px] text-ink">{t}</div>
      {sub && <div className="num text-[12px] text-ink-3">{sub}</div>}
    </div>
  );
}

export function downloadCsv(name: string, headers: string[], rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\ufeff' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}
