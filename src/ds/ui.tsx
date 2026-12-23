import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import {
  Check, Inbox, type LucideIcon,
} from 'lucide-react';
import { cn } from '../lib/util';

export const ICON_STROKE = 1.75;

/* ───────── Icon ───────── */
export function Ico({ icon: I, size = 16, className }: { icon: LucideIcon; size?: 12 | 14 | 16 | 18 | 20 | 24 | 28 | number; className?: string }) {
  return <I size={size} strokeWidth={ICON_STROKE} className={cn('shrink-0', className)} aria-hidden />;
}

/* ───────── Tone system ───────── */
export type Tone = 'neutral' | 'brand' | 'ok' | 'warn' | 'bad' | 'info' | 'violet';
export const TONE: Record<Tone, { bg: string; text: string; dot: string; ring: string; solid: string }> = {
  neutral: { bg: 'bg-slate-100', text: 'text-ink-2', dot: 'bg-ink-4', ring: 'ring-slate-200', solid: 'bg-ink-3' },
  brand: { bg: 'bg-brand-50', text: 'text-brand-700', dot: 'bg-brand-600', ring: 'ring-brand-100', solid: 'bg-brand-600' },
  ok: { bg: 'bg-ok-50', text: 'text-ok-600', dot: 'bg-ok-600', ring: 'ring-ok-100', solid: 'bg-ok-600' },
  warn: { bg: 'bg-warn-50', text: 'text-warn-600', dot: 'bg-warn-600', ring: 'ring-warn-100', solid: 'bg-warn-600' },
  bad: { bg: 'bg-bad-50', text: 'text-bad-600', dot: 'bg-bad-600', ring: 'ring-bad-100', solid: 'bg-bad-600' },
  info: { bg: 'bg-info-50', text: 'text-info-600', dot: 'bg-info-600', ring: 'ring-info-50', solid: 'bg-info-600' },
  violet: { bg: 'bg-violet-50', text: 'text-violet-600', dot: 'bg-violet-600', ring: 'ring-violet-50', solid: 'bg-violet-600' },
};

export function Tag({ tone = 'neutral', icon, dot, children, className }: { tone?: Tone; icon?: LucideIcon; dot?: boolean; children: ReactNode; className?: string }) {
  const t = TONE[tone];
  return (
    <span className={cn('inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-[5px] px-2 text-[12px] font-medium ring-1 ring-inset', t.bg, t.text, t.ring, className)}>
      {dot && <i className={cn('h-1.5 w-1.5 rounded-full', t.dot)} />}
      {icon && <Ico icon={icon} size={12} />}
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  // success
  在线: 'ok', 已授权: 'ok', 已完成: 'ok', 已授权合规: 'ok', 启用: 'ok', 在岗: 'ok', 成功: 'ok', 正常: 'ok', 已发放: 'ok', 优: 'ok', 低: 'ok', 通过: 'ok',
  // brand / in-flight
  在场: 'brand', 执行中: 'brand', 处置中: 'brand', 已确认: 'brand', 运行中: 'brand', 良: 'brand', 待执行: 'brand', 中: 'warn',
  // attention
  待审批: 'warn', 待整改: 'warn', 待复核: 'warn', 休假: 'warn', 弱: 'warn', 超时滞留: 'warn', 待核实: 'warn', 异常: 'warn', 警示: 'warn', 待校验: 'info', 草稿: 'neutral',
  // critical
  高: 'bad', 异常告警: 'bad', 未授权闯入: 'bad', 越界告警: 'bad', 已驳回: 'bad', 失败: 'bad', 禁用: 'bad', 维修停用: 'bad',
  // neutral
  离线: 'neutral', 已离场: 'neutral', 已撤销: 'neutral', 已过期: 'neutral', 停用: 'neutral', 库存待发: 'neutral', 待命: 'neutral', 误报: 'neutral', 已排除: 'neutral', 待检查: 'neutral', 信息: 'neutral', 维保中: 'warn', 审计: 'info',
};
export function StatusTag({ status, suffix, dot = true }: { status: string; suffix?: string; dot?: boolean }) {
  return <Tag tone={STATUS_TONE[status] ?? 'neutral'} dot={dot}>{status}{suffix}</Tag>;
}
export function RiskTag({ level }: { level: '高' | '中' | '低' }) {
  return <Tag tone={level === '高' ? 'bad' : level === '中' ? 'warn' : 'ok'}>{level}风险</Tag>;
}
export const toneOf = (s: string): Tone => STATUS_TONE[s] ?? 'neutral';

/* ───────── Button ───────── */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';
export function Button({
  variant = 'secondary', size = 'md', icon, iconRight, children, className, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md'; icon?: LucideIcon; iconRight?: LucideIcon }) {
  const v: Record<BtnVariant, string> = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-[0_1px_2px_rgba(36,87,184,.35)] border-transparent',
    secondary: 'bg-surface text-ink border-line hover:bg-hover hover:border-ink-4',
    ghost: 'bg-transparent text-ink-2 border-transparent hover:bg-slate-100',
    danger: 'bg-surface text-bad-600 border-bad-100 hover:bg-bad-50',
    dark: 'bg-navy-900 text-white border-transparent hover:bg-navy-800',
  };
  return (
    <button
      {...rest}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-ctl border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
        size === 'md' ? 'h-[34px] px-3.5 text-[13px]' : 'h-7 px-2.5 text-[12px]',
        v[variant], className,
      )}
    >
      {icon && <Ico icon={icon} size={size === 'md' ? 16 : 14} />}
      {children}
      {iconRight && <Ico icon={iconRight} size={size === 'md' ? 16 : 14} />}
    </button>
  );
}
export function IconButton({ icon, label, onClick, tone, disabled, size = 28 }: { icon: LucideIcon; label: string; onClick?: (e: React.MouseEvent) => void; tone?: 'ok' | 'bad' | 'brand'; disabled?: boolean; size?: number }) {
  return (
    <button
      title={label} aria-label={label} disabled={disabled}
      onClick={(e) => { e.stopPropagation(); onClick?.(e); }}
      style={{ width: size, height: size }}
      className={cn('inline-flex items-center justify-center rounded-ctl text-ink-3 transition-colors hover:bg-slate-100 hover:text-ink disabled:opacity-40',
        tone === 'ok' && 'text-ok-600 hover:bg-ok-50 hover:text-ok-600', tone === 'bad' && 'text-bad-600 hover:bg-bad-50 hover:text-bad-600', tone === 'brand' && 'text-brand-600 hover:bg-brand-50 hover:text-brand-600')}
    >
      <Ico icon={icon} size={16} />
    </button>
  );
}

/* ───────── Tabs (统一规格：高 40 / 线性 / 2px 指示线) ───────── */
export interface TabItem { key: string; label: string; count?: number }
export function Tabs({ items, value, onChange }: { items: TabItem[]; value: string; onChange: (k: string) => void }) {
  return (
    <div role="tablist" className="flex h-10 items-stretch gap-7 overflow-x-auto">
      {items.map((t) => {
        const on = t.key === value;
        return (
          <button
            key={t.key} role="tab" aria-selected={on} onClick={() => onChange(t.key)}
            className={cn('relative flex items-center gap-1.5 whitespace-nowrap text-[13px] transition-colors',
              on ? 'font-semibold text-ink' : 'font-medium text-ink-3 hover:text-ink')}
          >
            {t.label}
            {t.count !== undefined && <span className={cn('num text-[12px]', on ? 'text-brand-600' : 'text-ink-4')}>{t.count}</span>}
            <span className={cn('absolute inset-x-0 bottom-0 h-0.5 rounded-full transition-colors', on ? 'bg-brand-600' : 'bg-transparent')} />
          </button>
        );
      })}
    </div>
  );
}

/* ───────── Click-outside popover ───────── */
export function useOutside<T extends HTMLElement>(onOut: () => void, active = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!active) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOut(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onOut, active]);
  return ref;
}

export function Dropdown({ trigger, children, align = 'right', width = 240 }: { trigger: (open: boolean, toggle: () => void) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside<HTMLDivElement>(() => setOpen(false), open);
  return (
    <div ref={ref} className="relative">
      {trigger(open, () => setOpen((o) => !o))}
      {open && (
        <div style={{ width }} className={cn('anim-pop absolute top-full z-40 mt-1.5 rounded-lg border border-line bg-surface p-1.5 shadow-pop', align === 'right' ? 'right-0' : 'left-0')}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function Checkbox({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <label className={cn('inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink-2', disabled && 'cursor-not-allowed opacity-50')}>
      <input type="checkbox" className="sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className={cn('flex h-4 w-4 items-center justify-center rounded-[4px] border transition-colors', checked ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink-4 bg-surface')}>
        {checked && <Check size={12} strokeWidth={3} />}
      </span>
      {label}
    </label>
  );
}

/* ───────── Surfaces ───────── */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn('rounded-card border border-line bg-surface shadow-card', className)}>{children}</section>;
}
export function Panel({ title, icon, subtitle, action, children, className, bodyClass }: { title: string; icon?: LucideIcon; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line-soft px-4">
        {icon && <Ico icon={icon} size={16} className="text-ink-3" />}
        <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
        {subtitle && <span className="text-[12px] text-ink-3">{subtitle}</span>}
        <div className="ml-auto flex items-center gap-2">{action}</div>
      </header>
      <div className={cn('min-h-0 flex-1 p-4', bodyClass)}>{children}</div>
    </Card>
  );
}
export function PanelLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button onClick={onClick} className="text-[12px] font-medium text-brand-600 hover:text-brand-700 hover:underline">{children} →</button>;
}

export function Avatar({ name, size = 28, tone = 'brand' }: { name: string; size?: number; tone?: Tone }) {
  return (
    <span style={{ width: size, height: size, fontSize: size * 0.42 }} className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', TONE[tone].bg, TONE[tone].text)}>
      {name.slice(0, 1)}
    </span>
  );
}

export function Progress({ value, tone = 'brand', label = true }: { value: number; tone?: Tone; label?: boolean }) {
  return (
    <div className="flex min-w-[120px] flex-col gap-1">
      {label && <span className="num text-[12px] text-ink-2">{value}%</span>}
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className={cn('h-full rounded-full transition-all', TONE[tone].solid)} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export function Empty({ title = '暂无数据', hint, action }: { title?: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-ink-4"><Inbox size={22} strokeWidth={1.5} /></span>
      <div className="text-[14px] font-medium text-ink-2">{title}</div>
      {hint && <div className="max-w-xs text-[12px] text-ink-3">{hint}</div>}
      {action}
    </div>
  );
}

/* ───────── Key-value & Timeline (详情通用) ───────── */
export function Kv({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-3.5', cols === 1 ? 'grid-cols-1' : cols === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="mb-0.5 text-[12px] text-ink-3">{k}</dt>
          <dd className="break-words text-[13px] text-ink">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Section({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-line-soft px-6 py-5 last:border-b-0">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-[13px] font-semibold text-ink">{title}</h4>
        {extra}
      </div>
      {children}
    </section>
  );
}
export function Timeline({ items }: { items: { id: string; time: string; title: ReactNode; meta?: ReactNode; body?: ReactNode; tone?: Tone }[] }) {
  return (
    <ol className="relative ml-1.5">
      {items.map((it, i) => (
        <li key={it.id} className="relative pb-4 pl-5 last:pb-0">
          {i < items.length - 1 && <span className="absolute left-[3px] top-3 h-full w-px bg-line" />}
          <span className={cn('absolute left-0 top-1.5 h-[7px] w-[7px] rounded-full ring-4 ring-surface', TONE[it.tone ?? 'brand'].dot)} />
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="text-[13px] font-medium text-ink">{it.title}</span>
            {it.meta}
            <span className="num ml-auto text-[11.5px] text-ink-3">{it.time}</span>
          </div>
          {it.body && <div className="mt-0.5 text-[12.5px] leading-5 text-ink-2">{it.body}</div>}
        </li>
      ))}
    </ol>
  );
}

/* ───────── Record card (卡片视图统一样式) ───────── */
export function RecordCard({ icon, tone = 'brand', title, subtitle, tag, fields, footer, onClick, alert }: {
  icon: LucideIcon; tone?: Tone; title: ReactNode; subtitle?: ReactNode; tag?: ReactNode;
  fields: [string, ReactNode][]; footer?: ReactNode; onClick?: () => void; alert?: boolean;
}) {
  return (
    <div
      onClick={onClick}
      className={cn('group flex cursor-pointer flex-col rounded-card border bg-surface transition-all hover:-translate-y-px hover:shadow-pop', alert ? 'border-bad-100' : 'border-line')}
    >
      <div className="flex items-start gap-3 p-4 pb-3">
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', TONE[tone].bg, TONE[tone].text)}><Ico icon={icon} size={18} /></span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold text-ink">{title}</div>
          {subtitle && <div className="num truncate text-[12px] text-ink-3">{subtitle}</div>}
        </div>
        {tag}
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 px-4 pb-3">
        {fields.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[11.5px] text-ink-3">{k}</dt>
            <dd className="truncate text-[12.5px] text-ink">{v ?? '—'}</dd>
          </div>
        ))}
      </dl>
      {footer && <div className="mt-auto flex items-center justify-end gap-1 border-t border-line-soft px-3 py-2">{footer}</div>}
    </div>
  );
}

