import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronsUpDown, Columns3, LayoutGrid,
  List, RotateCcw, Info, type LucideIcon,
} from 'lucide-react';
import type { RouteKey } from '../data/types';
import { navOf } from '../nav';
import { cn } from '../lib/util';
import { Button, Card, Checkbox, Dropdown, Empty, Ico, Tabs, Tag, TONE, type Tone } from './ui';
import { SearchInput, Select, type Opt } from './forms';

/* ═══════════ PageHeader · 全站唯一页头 ═══════════
   面包屑 → 标题 + 说明 + 演示数据标识（左） ……… 次要操作 ▸ 主操作（右，主操作最右） */
export interface ActionDef { label: string; icon?: LucideIcon; onClick: () => void; disabled?: boolean }
export function PageHeader({ route, description, secondary = [], primary }: { route: RouteKey; description: string; secondary?: ActionDef[]; primary?: ActionDef }) {
  const nav = navOf(route);
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <nav className="mb-1.5 flex items-center gap-1.5 text-[12px] text-ink-3">
          <span>{nav.section}</span><span className="text-ink-4">/</span><span className="text-ink-2">{nav.label}</span>
        </nav>
        <h1 className="text-[22px] font-semibold leading-8 tracking-tight text-ink">{nav.label}</h1>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
          {description}
          <Tag tone="warn" icon={Info}>演示数据</Tag>
        </p>
      </div>
      <div className="flex items-center gap-2">
        {secondary.map((a) => <Button key={a.label} icon={a.icon} onClick={a.onClick} disabled={a.disabled}>{a.label}</Button>)}
        {primary && <Button variant="primary" icon={primary.icon} onClick={primary.onClick} disabled={primary.disabled}>{primary.label}</Button>}
      </div>
    </header>
  );
}

/* ═══════════ KpiStrip · 固定 4 格 ═══════════ */
export interface Kpi { label: string; value: ReactNode; unit?: string; hint?: ReactNode; tone?: Tone; tab?: string }
export function KpiStrip({ items, onPick, activeTab }: { items: Kpi[]; onPick?: (tab: string) => void; activeTab?: string }) {
  return (
    <Card className="grid grid-cols-2 divide-line-soft overflow-hidden lg:grid-cols-4 lg:divide-x">
      {items.slice(0, 4).map((k, i) => {
        const clickable = !!k.tab && !!onPick;
        const Tagname = clickable ? 'button' : 'div';
        return (
          <Tagname
            key={k.label} onClick={clickable ? () => onPick!(k.tab!) : undefined}
            className={cn('flex flex-col items-start gap-1 px-5 py-4 text-left transition-colors', i >= 2 && 'border-t border-line-soft lg:border-t-0', clickable && 'hover:bg-hover', k.tab && k.tab === activeTab && 'bg-brand-50/50')}
          >
            <span className="text-[12.5px] text-ink-3">{k.label}</span>
            <span className="flex items-baseline gap-1">
              <span className={cn('num text-[28px] font-semibold leading-9', k.tone ? TONE[k.tone].text : 'text-ink')}>{k.value}</span>
              {k.unit && <span className="text-[12.5px] text-ink-3">{k.unit}</span>}
            </span>
            <span className="min-h-[18px] text-[12px] text-ink-3">{k.hint}</span>
          </Tagname>
        );
      })}
    </Card>
  );
}

/* ═══════════ ListPage · 全站列表页唯一骨架 ═══════════
   PageHeader → KpiStrip → [Tab + 视图切换 / 工具栏 / 数据区 / 分页] */
export interface Column<T> { key: string; title: string; width?: number; align?: 'left' | 'right'; sort?: (a: T, b: T) => number; render: (r: T) => ReactNode; optional?: boolean }
export interface FilterDef<T> { key: string; label: string; options: Opt[]; match: (r: T, v: string) => boolean }
export interface ToggleDef<T> { key: string; label: string; match: (r: T) => boolean }
export interface ListTab<T> { key: string; label: string; filter?: (r: T) => boolean; render?: () => ReactNode }

export interface ListPageProps<T> {
  route: RouteKey; description: string;
  secondary?: ActionDef[]; primary?: ActionDef;
  kpis?: Kpi[];
  tabs: ListTab<T>[];
  rows: T[]; rowKey: (r: T) => string;
  searchPlaceholder: string; searchText: (r: T) => string;
  filters?: FilterDef<T>[]; toggles?: ToggleDef<T>[];
  columns: Column<T>[];
  actions?: (r: T) => ReactNode; actionsWidth?: number;
  card?: (r: T) => ReactNode;
  onRowClick?: (r: T) => void; selectedKey?: string | null; rowAlert?: (r: T) => boolean;
  defaultSort?: { key: string; dir: 'asc' | 'desc' };
  children?: ReactNode;
}

let GLOBAL_VIEW: 'table' | 'card' = 'table';

export function ListPage<T>(p: ListPageProps<T>) {
  const [tab, setTab] = useState(p.tabs[0].key);
  const [q, setQ] = useState('');
  const [fv, setFv] = useState<Record<string, string>>({});
  const [tg, setTg] = useState<Record<string, boolean>>({});
  const [view, setViewState] = useState(GLOBAL_VIEW);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [sort, setSort] = useState(p.defaultSort ?? null);
  const [hidden, setHidden] = useState<string[]>(() => p.columns.filter((c) => c.optional).map((c) => c.key));

  const setView = (v: 'table' | 'card') => { GLOBAL_VIEW = v; setViewState(v); };
  const activeTab = p.tabs.find((t) => t.key === tab) ?? p.tabs[0];
  const customTab = !!activeTab.render;

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    let r = p.rows.filter((x) => (activeTab.filter ? activeTab.filter(x) : true));
    if (kw) r = r.filter((x) => p.searchText(x).toLowerCase().includes(kw));
    p.filters?.forEach((f) => { const v = fv[f.key]; if (v) r = r.filter((x) => f.match(x, v)); });
    p.toggles?.forEach((t) => { if (tg[t.key]) r = r.filter(t.match); });
    if (sort) {
      const col = p.columns.find((c) => c.key === sort.key);
      if (col?.sort) r = [...r].sort((a, b) => (sort.dir === 'asc' ? 1 : -1) * col.sort!(a, b));
    }
    return r;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.rows, activeTab, q, fv, tg, sort]);

  useEffect(() => setPage(1), [tab, q, fv, tg, size]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const cur = Math.min(page, pages);
  const slice = filtered.slice((cur - 1) * size, cur * size);
  const cols = p.columns.filter((c) => !hidden.includes(c.key));
  const dirty = !!q || Object.values(fv).some(Boolean) || Object.values(tg).some(Boolean);
  const reset = () => { setQ(''); setFv({}); setTg({}); };

  const tabItems = p.tabs.map((t) => ({ key: t.key, label: t.label, count: t.filter ? p.rows.filter(t.filter).length : undefined }));
  const from = filtered.length ? (cur - 1) * size + 1 : 0;
  const to = Math.min(cur * size, filtered.length);
  const win = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => Math.abs(n - cur) <= 2 || n === 1 || n === pages);

  return (
    <div className="anim-page mx-auto flex min-h-full w-full max-w-[1680px] flex-col gap-4 px-6 pb-6 pt-5">
      <PageHeader route={p.route} description={p.description} secondary={p.secondary} primary={p.primary} />
      {p.kpis && <KpiStrip items={p.kpis} onPick={setTab} activeTab={tab} />}

      <Card className="flex min-h-[420px] flex-1 flex-col overflow-hidden">
        {/* Row 1 · Tab + 视图切换 */}
        <div className="flex items-end justify-between gap-4 border-b border-line px-5">
          <Tabs items={tabItems} value={tab} onChange={setTab} />
          {!customTab && p.card && (
            <div className="mb-1.5 flex rounded-ctl bg-slate-100 p-0.5">
              {([['table', List, '列表视图'], ['card', LayoutGrid, '卡片视图']] as const).map(([k, I, t]) => (
                <button key={k} title={t} aria-label={t} onClick={() => setView(k)}
                  className={cn('flex h-[26px] w-8 items-center justify-center rounded-[5px] transition-colors', view === k ? 'bg-surface text-brand-600 shadow-sm' : 'text-ink-3 hover:text-ink')}>
                  <Ico icon={I} size={16} />
                </button>
              ))}
            </div>
          )}
        </div>

        {customTab ? <div className="flex-1 p-5">{activeTab.render!()}</div> : (
          <>
            {/* Row 2 · 工具栏：搜索 │ 筛选 …… 重置 · 列配置 */}
            <div className="flex flex-wrap items-center gap-2.5 border-b border-line-soft px-5 py-3">
              <SearchInput value={q} onChange={setQ} placeholder={p.searchPlaceholder} />
              {p.filters?.map((f) => (
                <Select key={f.key} width={160} value={fv[f.key] ?? ''} onChange={(v) => setFv((s) => ({ ...s, [f.key]: v }))} options={f.options} placeholder={f.label} />
              ))}
              {p.toggles?.map((t) => <Checkbox key={t.key} checked={!!tg[t.key]} onChange={(v) => setTg((s) => ({ ...s, [t.key]: v }))} label={t.label} />)}
              <div className="ml-auto flex items-center gap-1.5">
                <Button variant="ghost" size="sm" icon={RotateCcw} onClick={reset} disabled={!dirty}>重置</Button>
                {view === 'table' && (
                  <Dropdown width={200} trigger={(_, t) => <Button size="sm" icon={Columns3} onClick={t}>列配置</Button>}>
                    {() => (
                      <div className="flex flex-col gap-0.5">
                        <div className="px-2 py-1 text-[11.5px] font-medium uppercase tracking-wide text-ink-3">显示列</div>
                        {p.columns.map((c) => (
                          <div key={c.key} className="rounded px-2 py-1.5 hover:bg-hover">
                            <Checkbox checked={!hidden.includes(c.key)} onChange={(v) => setHidden((h) => (v ? h.filter((k) => k !== c.key) : [...h, c.key]))} label={c.title} />
                          </div>
                        ))}
                      </div>
                    )}
                  </Dropdown>
                )}
              </div>
            </div>

            {/* 数据区 */}
            <div className="min-h-0 flex-1 overflow-auto">
              {filtered.length === 0 ? (
                <Empty title={dirty ? '没有符合条件的记录' : '暂无记录'} hint={dirty ? '尝试调整搜索关键词或筛选条件' : undefined} action={dirty ? <Button size="sm" onClick={reset}>清除筛选</Button> : undefined} />
              ) : view === 'card' && p.card ? (
                <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {slice.map((r) => <div key={p.rowKey(r)} className="h-full [&>*]:h-full">{p.card!(r)}</div>)}
                </div>
              ) : (
                <table className="tbl w-full min-w-[960px] border-separate border-spacing-0 text-[13px]">
                  <thead>
                    <tr>
                      {cols.map((c) => {
                        const on = sort?.key === c.key;
                        return (
                          <th key={c.key} style={{ width: c.width }} className={cn('h-10 whitespace-nowrap border-b border-line bg-sunken px-4 text-[12px] font-medium text-ink-3 first:pl-5', c.align === 'right' ? 'text-right' : 'text-left')}>
                            {c.sort ? (
                              <button className={cn('inline-flex items-center gap-1 hover:text-ink', on && 'text-ink')} onClick={() => setSort(on && sort!.dir === 'desc' ? null : { key: c.key, dir: on ? 'desc' : 'asc' })}>
                                {c.title}<Ico icon={on ? (sort!.dir === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown} size={12} className={on ? 'text-brand-600' : 'text-ink-4'} />
                              </button>
                            ) : c.title}
                          </th>
                        );
                      })}
                      {p.actions && <th style={{ width: p.actionsWidth ?? 120 }} className="h-10 border-b border-line bg-sunken px-4 pr-5 text-right text-[12px] font-medium text-ink-3">操作</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((r) => {
                      const k = p.rowKey(r);
                      const sel = p.selectedKey === k;
                      return (
                        <tr key={k} onClick={() => p.onRowClick?.(r)} className={cn('group transition-colors', p.onRowClick && 'cursor-pointer', sel ? 'bg-brand-50/60' : 'hover:bg-hover')}>
                          {cols.map((c) => (
                            <td key={c.key} className={cn('h-[60px] border-b border-line-soft px-4 py-2 align-middle first:pl-5', c.align === 'right' && 'text-right', p.rowAlert?.(r) && c === cols[0] && 'shadow-[inset_3px_0_0_var(--color-bad-600)]')}>{c.render(r)}</td>
                          ))}
                          {p.actions && <td className="h-[60px] border-b border-line-soft px-4 pr-5 text-right align-middle"><div className="flex items-center justify-end gap-1">{p.actions(r)}</div></td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* 底部 · 统计 + 分页 */}
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sunken px-5 py-2.5 text-[12.5px] text-ink-3">
              <div className="flex items-center gap-3">
                <span>显示第 <b className="num font-semibold text-ink">{from}–{to}</b> 条，共 <b className="num font-semibold text-ink">{filtered.length}</b> 条</span>
                <span className="flex items-center gap-2">每页<Select width={88} value={String(size)} onChange={(v) => setSize(Number(v))} options={[{ value: '10', label: '10 条' }, { value: '20', label: '20 条' }, { value: '50', label: '50 条' }]} /></span>
              </div>
              <div className="flex items-center gap-1">
                <PgBtn icon={ChevronsLeft} label="首页" disabled={cur === 1} onClick={() => setPage(1)} />
                <PgBtn icon={ChevronLeft} label="上一页" disabled={cur === 1} onClick={() => setPage(cur - 1)} />
                {win.map((n, i) => (
                  <span key={n} className="flex items-center">
                    {i > 0 && n - win[i - 1] > 1 && <span className="px-1 text-ink-4">…</span>}
                    <button onClick={() => setPage(n)} className={cn('num h-7 min-w-7 rounded-ctl px-2 text-[12.5px] font-medium', n === cur ? 'bg-brand-600 text-white' : 'text-ink-2 hover:bg-slate-100')}>{n}</button>
                  </span>
                ))}
                <PgBtn icon={ChevronRight} label="下一页" disabled={cur === pages} onClick={() => setPage(cur + 1)} />
                <PgBtn icon={ChevronsRight} label="末页" disabled={cur === pages} onClick={() => setPage(pages)} />
              </div>
            </footer>
          </>
        )}
      </Card>
      {p.children}
    </div>
  );
}

function PgBtn({ icon, label, disabled, onClick }: { icon: LucideIcon; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button title={label} aria-label={label} disabled={disabled} onClick={onClick} className="flex h-7 w-7 items-center justify-center rounded-ctl text-ink-2 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent">
      <Ico icon={icon} size={16} />
    </button>
  );
}
