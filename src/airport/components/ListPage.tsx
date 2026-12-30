import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Columns3, Eye, LayoutGrid, LayoutList, ListFilter, Pencil, Plus, RefreshCw, RotateCcw, Search, Settings2, Trash2, X } from "lucide-react";
import { cn } from "../utils/cn";
import { Button, Checkbox, Drawer, Empty, Field, Icon, IconButton, Input, Modal, PageActions, Popover, SearchInput, Segmented, Select, Tabs, controlCls } from "./ui";
import { DataTable, RowActionButton, actionColWidth, colMin, type Column, type RowAction, type SortState } from "./DataTable";
import { DEFAULT_PAGE_SIZE, Pagination } from "./Pagination";
import { consumeInitialTab } from "../lib/router";

export type { Column, RowAction };

export interface TabDef<T> {
  key: string;
  label: string;
  match: (r: T) => boolean;
  risk?: (rows: T[]) => "danger" | "warn" | undefined;
}
export type FilterDef<T> =
  | { kind: "select"; key: string; label: string; options: string[]; match: (r: T, v: string) => boolean }
  | { kind: "date"; key: string; label: string; get: (r: T) => string }
  | { kind: "check"; key: string; label: string; match: (r: T) => boolean };
export interface FormFieldDef {
  key: string;
  label: string;
  type?: "text" | "select" | "textarea" | "date";
  options?: string[];
  required?: boolean;
  placeholder?: string;
  validate?: (value: string, all: Record<string, string>) => string | undefined;
  lockOnEdit?: boolean;
}
export interface DetailView {
  title: ReactNode;
  subtitle?: ReactNode;
  body?: ReactNode;
  tabs?: { key: string; label: string; body: ReactNode }[];
  footer?: ReactNode;
  width?: number;
}
type IconTypeName = Parameters<typeof Icon>[0]["icon"];

interface Props<T> {
  data: T[];
  rowKey: (r: T) => string;
  columns: Column<T>[];
  tabs?: TabDef<T>[];
  initialTab?: string;
  extraTabs?: { key: string; label: string; render: () => ReactNode }[];
  searchPlaceholder?: string;
  searchText: (r: T) => string;
  filters?: FilterDef<T>[];
  addLabel?: string;
  addTitle?: string;
  onAdd?: () => void;
  addInHeader?: boolean;
  headerActions?: ReactNode;
  toolbar?: ReactNode;
  onRefresh?: () => Promise<unknown> | unknown;
  addFields?: FormFieldDef[];
  onCreate?: (v: Record<string, string>) => void | boolean | Promise<void | boolean>;
  onUpdate?: (row: T, v: Record<string, string>) => void | boolean | Promise<void | boolean>;
  editValues?: (row: T) => Record<string, string>;
  onDelete?: (row: T) => void;
  deleteGuard?: (row: T) => string | undefined;
  deleteName?: (row: T) => string;
  renderDetail?: (row: T, close: () => void) => DetailView;
  rowActions?: (row: T) => RowAction[];
  defaultPageSize?: number;
  focusKey?: string | null;
  onFocusConsumed?: () => void;
  side?: ReactNode;
  sidePosition?: "left" | "right";
  externalFilter?: (r: T) => boolean;
  unit?: string;
  ariaLabel?: string;
  /** 页签样式：默认下划线，pill 为深海军蓝胶囊 */
  tabsVariant?: "underline" | "pill";
  /** 页签切换回调（用于跨业务页签联动列与筛选项） */
  onTabChange?: (key: string) => void;
  /** 筛选与排序后的当前结果集变化回调（供导出等外部操作使用） */
  onFilteredChange?: (rows: T[]) => void;
}

export const phoneRule = (v: string) => (/^1\d{10}$/.test(v) ? undefined : "请输入 11 位手机号");
export const uniqueRule = (existing: string[], label: string) => (v: string, _all?: Record<string, string>) =>
  existing.includes(v) ? `${label}已存在，请勿重复录入` : undefined;

type FilterValues = Record<string, string | boolean>;
const ALL = "全部";
const densityLabel = (d: string) => (d === "compact" ? "紧凑行高" : d === "comfortable" ? "宽松行高" : "默认行高");

interface SavedListState {
  tab?: string; q?: string; view?: "table" | "card"; density?: "default" | "compact" | "comfortable";
  applied?: FilterValues; sort?: SortState; pageSize?: number; page?: number;
}
const listStateKey = () => {
  if (typeof window === "undefined") return "";
  return `am:list-state:v1:${window.location.hash.replace(/^#/, "").split("?")[0] || "/"}`;
};
function readSavedList(key: string): SavedListState {
  if (!key) return {};
  try { return JSON.parse(sessionStorage.getItem(key) ?? "{}") as SavedListState; } catch { return {}; }
}

export function ListPage<T>(p: Props<T>) {
  const tabs: TabDef<T>[] = p.tabs ?? [{ key: "all", label: "全部", match: () => true }];
  const validTabKeys = new Set([...tabs.map((t) => t.key), ...(p.extraTabs ?? []).map((t) => t.key)]);
  const [saved] = useState<{ key: string; state: SavedListState; deep: string | null }>(() => {
    const key = listStateKey();
    const state = readSavedList(key);
    const deep = p.initialTab ? null : (typeof window !== "undefined" ? consumeInitialTab(window.location.hash.replace(/^#/, "").split("?")[0] || "/", tabs.map((t) => t.key)) : null);
    return { key, state, deep };
  });
  const sv = saved.state;
  const [tab, setTabState] = useState(() => {
    if (p.initialTab && validTabKeys.has(p.initialTab)) return p.initialTab;
    if (saved.deep && validTabKeys.has(saved.deep)) return saved.deep;
    if (sv.tab && validTabKeys.has(sv.tab)) return sv.tab;
    return tabs[0].key;
  });
  const [q, setQState] = useState(() => (saved.deep ? "" : (typeof sv.q === "string" ? sv.q : "")));
  const [view, setView] = useState<"table" | "card">(() => (sv.view === "card" ? "card" : "table"));
  const [density, setDensity] = useState<"default" | "compact" | "comfortable">(() => (sv.density === "compact" || sv.density === "comfortable" ? sv.density : "default"));
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<FilterValues>(() => (!saved.deep && sv.applied && typeof sv.applied === "object" ? { ...sv.applied } : {}));
  const [applied, setApplied] = useState<FilterValues>(() => (!saved.deep && sv.applied && typeof sv.applied === "object" ? { ...sv.applied } : {}));
  const [sort, setSort] = useState<SortState>(() => (!saved.deep && sv.sort && p.columns.some((c) => c.key === sv.sort!.key && c.sort) ? sv.sort : null));
  const [pageSize, setPageSizeState] = useState(() => (sv.pageSize && [10, 20, 50, 100].includes(sv.pageSize) ? sv.pageSize : (p.defaultPageSize ?? DEFAULT_PAGE_SIZE)));
  const [page, setPage] = useState(() => (!saved.deep && typeof sv.page === "number" && sv.page > 0 ? sv.page : 1));
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>(
    () => Object.fromEntries(p.columns.filter((c) => c.hidden).map((c) => [c.key, true])),
  );
  const [syncing, setSyncing] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [delKey, setDelKey] = useState<string | null>(null);

  const setTab = (k: string) => { setTabState(k); setPage(1); p.onTabChange?.(k); };
  const setQ = (s: string) => { setQState(s); setPage(1); };
  const setPageSize = (n: number) => { setPageSizeState(n); setPage(1); };

  const extra = p.extraTabs?.find((t) => t.key === tab);
  const activeTab = tabs.find((t) => t.key === tab);
  const filters = p.filters ?? [];

  const base = useMemo(() => (p.externalFilter ? p.data.filter(p.externalFilter) : p.data), [p.data, p.externalFilter]);
  const isActive = useCallback(
    (f: FilterDef<T>, v: FilterValues) =>
      f.kind === "select" ? !!v[f.key] && v[f.key] !== ALL : f.kind === "date" ? !!(v[f.key + "From"] || v[f.key + "To"]) : v[f.key] === true,
    [],
  );

  const rows = useMemo(() => {
    let r = activeTab ? base.filter(activeTab.match) : base;
    for (const f of filters) {
      if (f.kind === "select") {
        const v = applied[f.key] as string | undefined;
        if (v && v !== ALL) r = r.filter((x) => f.match(x, v));
      } else if (f.kind === "date") {
        const from = applied[f.key + "From"] as string | undefined;
        const to = applied[f.key + "To"] as string | undefined;
        if (from) r = r.filter((x) => f.get(x).slice(0, 10) >= from);
        if (to) r = r.filter((x) => f.get(x).slice(0, 10) <= to);
      } else if (applied[f.key] === true) r = r.filter(f.match);
    }
    const kw = q.trim().toLowerCase();
    if (kw) r = r.filter((x) => p.searchText(x).toLowerCase().includes(kw));
    if (sort) {
      const col = p.columns.find((c) => c.key === sort.key);
      if (col?.sort) {
        const s = col.sort;
        r = [...r].sort((a, b) => (sort.dir === "asc" ? s(a, b) : s(b, a)));
      }
    }
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, activeTab, applied, q, sort]);

  const { onFilteredChange, onTabChange } = p;
  useEffect(() => { onFilteredChange?.(rows); }, [rows, onFilteredChange]);
  useEffect(() => { onTabChange?.(tab); }, [tab, onTabChange]);

  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(Math.max(1, page), pages);
  const slice = rows.slice((cur - 1) * pageSize, cur * pageSize);
  const appliedCount = filters.filter((f) => isActive(f, applied)).length;

  useEffect(() => {
    if (!saved.key) return;
    try {
      sessionStorage.setItem(saved.key, JSON.stringify({ tab, q, page: cur, pageSize, applied, view, density, sort }));
    } catch { /* sessionStorage 不可用时仅保留内存态 */ }
  }, [saved.key, tab, q, cur, pageSize, applied, view, density, sort]);

  const { rowActions, onUpdate, onDelete, deleteGuard, addFields, rowKey } = p;
  const allActions = useCallback(
    (r: T): RowAction[] => {
      const list = [...(rowActions?.(r) ?? [])];
      if (onUpdate && addFields) list.push({ key: "__edit", icon: Pencil, label: "编辑", onClick: () => setEditKey(rowKey(r)) });
      if (onDelete) {
        const reason = deleteGuard?.(r);
        list.push({ key: "__delete", icon: Trash2, label: "删除", tone: "danger", disabled: !!reason, reason, onClick: () => setDelKey(rowKey(r)) });
      }
      return list;
    },
    [rowActions, onUpdate, onDelete, deleteGuard, addFields, rowKey],
  );
  const hasActions = !!(rowActions || onUpdate || onDelete);
  const slots = useMemo(() => (hasActions ? p.data.reduce((m, r) => Math.max(m, allActions(r).length), 0) : 0), [p.data, allActions, hasActions]);
  const withDetail = !!p.renderDetail;
  const actionW = actionColWidth(slots, withDetail);

  const bodyRef = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(0);
  const [edge, setEdge] = useState({ left: false, right: false });

  const userCols = useMemo(() => p.columns.filter((c) => !hiddenCols[c.key]), [p.columns, hiddenCols]);
  const autoHidden = useMemo(() => {
    const hidden = new Set<string>();
    if (!boxW) return hidden;
    const list = [...userCols];
    const need = () => list.reduce((s, c) => s + colMin(c), 0) + actionW;
    while (need() > boxW - 2) {
      let idx = -1;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].optional && !list[i].locked) { idx = i; break; }
      if (idx < 0) break;
      hidden.add(list[idx].key);
      list.splice(idx, 1);
    }
    return hidden;
  }, [userCols, boxW, actionW]);
  const cols = useMemo(() => userCols.filter((c) => !autoHidden.has(c.key)), [userCols, autoHidden]);

  const measure = useCallback(() => {
    const el = bodyRef.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    setBoxW(Math.floor(el.clientWidth));
    measure();
    const ro = new ResizeObserver((es) => {
      setBoxW(Math.floor(es[0].contentRect.width));
      measure();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, extra]);
  useLayoutEffect(measure, [measure, cols, slice, view]);

  const doQuery = () => { setApplied({ ...draft }); setPage(1); };
  const doReset = () => { setDraft({}); setApplied({}); setPage(1); };
  const clearOne = (f: FilterDef<T>) => {
    const drop = (v: FilterValues) => { const n = { ...v }; delete n[f.key]; delete n[f.key + "From"]; delete n[f.key + "To"]; return n; };
    setApplied(drop);
    setDraft(drop);
    setPage(1);
  };
  const toggleSort = (c: Column<T>) => {
    if (!c.sort) return;
    setSort((s) => (!s || s.key !== c.key ? { key: c.key, dir: "asc" } : s.dir === "asc" ? { key: c.key, dir: "desc" } : null));
    setPage(1);
  };
  const describe = (f: FilterDef<T>) =>
    f.kind === "select" ? `${f.label}：${applied[f.key]}` : f.kind === "date" ? `${f.label}：${(applied[f.key + "From"] as string) || "…"} 至 ${(applied[f.key + "To"] as string) || "…"}` : f.label;

  const doRefresh = async () => {
    if (!p.onRefresh || syncing) return;
    setSyncing(true);
    try { await p.onRefresh(); } finally { setSyncing(false); }
  };

  const activeKey = openKey ?? p.focusKey ?? null;
  const closeDetail = () => { setOpenKey(null); if (p.focusKey) p.onFocusConsumed?.(); };
  const detailRow = activeKey ? p.data.find((r) => p.rowKey(r) === activeKey) : undefined;
  const detail = detailRow && p.renderDetail ? p.renderDetail(detailRow, closeDetail) : null;
  const tabBase = base;
  const editRow = editKey ? p.data.find((r) => p.rowKey(r) === editKey) : undefined;
  const delRow = delKey ? p.data.find((r) => p.rowKey(r) === delKey) : undefined;

  const primaryAdd = p.addLabel ? (
    <Button variant="primary" icon={Plus} onClick={p.onAdd ?? (() => setAdding(true))} aria-label={p.addLabel}>
      {p.addLabel}
    </Button>
  ) : null;

  const addInHeader = p.addInHeader !== false;
  const listBody = (
    <section
      data-density={density}
      aria-label={p.ariaLabel}
      className="flex h-full min-h-[380px] min-w-0 flex-1 flex-col overflow-hidden rounded-md border border-line bg-white"
    >
      {/* Tabs + search / filter / table tools */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 border-b border-line pr-3 lg:h-[var(--toolbar-h)] lg:flex-nowrap">
        <Tabs
          label="列表状态筛选"
          variant={p.tabsVariant ?? "underline"}
          className={cn("w-full lg:w-auto lg:min-w-0 lg:flex-1", p.tabsVariant === "pill" ? "h-12 px-3 lg:h-full" : "h-11 pl-2 lg:h-full lg:pl-0")}
          value={tab}
          onChange={setTab}
          items={[
            ...tabs.map((t) => { const hit = tabBase.filter(t.match); return { key: t.key, label: t.label, count: hit.length, risk: t.risk?.(hit) }; }),
            ...(p.extraTabs ?? []).map((t) => ({ key: t.key, label: t.label })),
          ]}
        />
        {!extra && (
          <div className="flex w-full shrink-0 flex-wrap items-center gap-2 py-2 pl-2 sm:flex-nowrap md:w-auto md:py-0 md:pl-0">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder={p.searchPlaceholder ?? "搜索…"}
              className="min-w-[140px] flex-1 md:w-[190px] md:flex-none 2xl:w-[250px]"
            />
            {filters.length > 0 && (
              <Button variant={filterOpen || appliedCount > 0 ? "soft" : "secondary"} icon={ListFilter} onClick={() => setFilterOpen((o) => !o)} aria-expanded={filterOpen} aria-label="筛选" title="筛选">
                <span>筛选</span>
                {appliedCount > 0 && <span className="num grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] leading-none text-white">{appliedCount}</span>}
              </Button>
            )}
            <Segmented value={view} onChange={setView} items={[{ key: "table", icon: LayoutList, label: "列表视图" }, { key: "card", icon: LayoutGrid, label: "卡片视图" }]} />
            {view === "table" && (
              <Popover
                align="right"
                trigger={(open, toggle) => (
                  <Button icon={Columns3} variant={open ? "soft" : "secondary"} onClick={toggle} aria-label="列配置" title="列配置">
                    <span className="hidden xl:inline">列配置</span>
                  </Button>
                )}
              >
                {() => (
                  <div className="w-60 p-2" role="group" aria-label="显示列设置">
                    <div className="flex items-center justify-between px-2 pb-1.5 pt-1">
                      <span className="text-xs font-semibold text-ink-800">显示列</span>
                      <span className="num text-xs text-ink-500">{cols.length}/{p.columns.length}</span>
                    </div>
                    <div className="scroll-thin max-h-64 space-y-0.5 overflow-auto">
                      {p.columns.map((c) => (
                        <div key={c.key} className="flex items-center justify-between rounded-sm px-2 py-1 hover:bg-wash">
                          <Checkbox label={c.title} disabled={c.locked || (cols.length <= 2 && !hiddenCols[c.key])} checked={!hiddenCols[c.key]} onChange={(v) => setHiddenCols((h) => ({ ...h, [c.key]: !v }))} />
                          {autoHidden.has(c.key) && !hiddenCols[c.key] && <span className="text-xs text-warn">窄屏收起</span>}
                        </div>
                      ))}
                    </div>
                    <div className="mt-1.5 border-t border-line pt-1.5">
                      <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => setHiddenCols(Object.fromEntries(p.columns.filter((c) => c.hidden).map((c) => [c.key, true])))}>恢复默认</Button>
                    </div>
                  </div>
                )}
              </Popover>
            )}
            {view === "table" && (
              <Popover
                align="right"
                trigger={(open, toggle) => <IconButton icon={Settings2} label={`行高：${densityLabel(density)}`} active={open || density !== "default"} onClick={toggle} size="sm" className="!size-8" />}
              >
                {(close) => (
                  <div className="w-40 p-1.5" role="menu" aria-label="行高密度">
                    {(["default", "compact", "comfortable"] as const).map((d) => (
                      <button key={d} type="button" role="menuitemradio" aria-checked={density === d} onClick={() => { setDensity(d); close(); }} className={cn("flex h-8 w-full items-center justify-between rounded-sm px-2.5 text-xs hover:bg-wash", density === d ? "font-semibold text-brand-700" : "text-ink-700")}>
                        {densityLabel(d)}{density === d && "✓"}
                      </button>
                    ))}
                  </div>
                )}
              </Popover>
            )}
            {p.onRefresh && (
              <IconButton icon={RefreshCw} label="刷新列表" size="sm" onClick={() => void doRefresh()} disabled={syncing} className={cn("!size-8", syncing && "[&_svg]:animate-spin")} />
            )}
            {p.toolbar}
            {!addInHeader && primaryAdd}
          </div>
        )}
      </div>

      {extra ? (
        <div className="scroll-thin min-h-0 flex-1 overflow-auto bg-paper-2/60">{extra.render()}</div>
      ) : (
        <>
          {filterOpen && filters.length > 0 && (
            <form
              aria-label="列表筛选条件"
              className="anim-fade shrink-0 border-b border-line bg-white px-4 py-3"
              onSubmit={(e) => { e.preventDefault(); doQuery(); }}
            >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
                {filters.filter((f) => f.kind !== "check").map((f) => (
                  <div key={f.key} className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-xs font-medium text-ink-600">{f.label}</span>
                    {f.kind === "select" ? (
                      <div className="w-32 min-w-0"><Select aria-label={f.label} value={(draft[f.key] as string) ?? ALL} onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))} options={[ALL, ...f.options]} /></div>
                    ) : (
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <input type="date" aria-label={`${f.label}起`} className={cn(controlCls, "w-[126px] min-w-0")} value={(draft[f.key + "From"] as string) ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [f.key + "From"]: e.target.value }))} />
                        <span className="text-xs text-ink-500">至</span>
                        <input type="date" aria-label={`${f.label}止`} className={cn(controlCls, "w-[126px] min-w-0")} value={(draft[f.key + "To"] as string) ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [f.key + "To"]: e.target.value }))} />
                      </div>
                    )}
                  </div>
                ))}
                {filters.filter((f) => f.kind === "check").map((f) => <Checkbox key={f.key} label={f.label} checked={draft[f.key] === true} onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))} />)}
                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <Button variant="ghost" onClick={() => setFilterOpen(false)}>收起</Button>
                  <Button icon={RotateCcw} onClick={doReset}>重置</Button>
                  <Button type="submit" variant="primary" icon={Search}>查询</Button>
                </div>
              </div>
            </form>
          )}

          {!filterOpen && appliedCount > 0 && (
            <div className="scroll-none flex shrink-0 items-center gap-2 overflow-x-auto border-b border-line bg-paper-2 px-4 py-1.5">
              <span className="shrink-0 text-xs text-ink-500">已筛选</span>
              {filters.filter((f) => isActive(f, applied)).map((f) => (
                <span key={f.key} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-sm border border-line-strong bg-white pl-2 pr-0.5 text-xs text-ink-700">
                  {describe(f)}
                  <button type="button" aria-label={`移除 ${f.label}`} onClick={() => clearOne(f)} className="grid size-6 place-items-center rounded-sm text-ink-500 hover:bg-wash hover:text-ink-900">
                    <Icon icon={X} size="xs" />
                  </button>
                </span>
              ))}
              <button type="button" className="h-7 shrink-0 px-1 text-xs text-brand-600 hover:text-brand-700 hover:underline" onClick={doReset}>清除全部</button>
            </div>
          )}

          <div ref={bodyRef} onScroll={measure} className="scroll-thin relative min-h-0 flex-1 overflow-auto">
            {total === 0 ? (
              <Empty
                kind={appliedCount > 0 || q || tab !== tabs[0].key ? "filtered" : "empty"}
                title={appliedCount > 0 || q || tab !== tabs[0].key ? "没有符合条件的数据" : "暂无数据"}
                desc={appliedCount > 0 || q || tab !== tabs[0].key ? "可调整关键词、切换状态页签或清除筛选条件后重试" : "当前范围内暂无业务记录"}
                action={(appliedCount > 0 || q || tab !== tabs[0].key) && <Button icon={RotateCcw} onClick={() => { doReset(); setQ(""); setTab(tabs[0].key); }}>清除筛选与页签</Button>}
              />
            ) : view === "table" ? (
              <DataTable<T>
                rows={slice}
                cols={cols}
                rowKey={p.rowKey}
                sort={sort}
                onSort={toggleSort}
                actions={hasActions ? allActions : undefined}
                slots={slots}
                withDetail={withDetail}
                onOpen={p.renderDetail ? setOpenKey : undefined}
                activeKey={activeKey}
                edge={edge}
                ariaLabel={p.ariaLabel}
              />
            ) : (
              <div className="min-h-full bg-paper-2/60 p-3 sm:p-4">
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] content-start gap-3">
                  {slice.map((r) => {
                    const k = p.rowKey(r);
                    const tc = cols.find((c) => c.card === "title") ?? cols[0];
                    const bc = cols.find((c) => c.card === "badge");
                    const fields = cols.filter((c) => c !== tc && c !== bc).slice(0, 6);
                    const acts = hasActions ? allActions(r) : [];
                    return (
                      <article key={k} onClick={() => p.renderDetail && setOpenKey(k)} className={cn("flex flex-col rounded-md border border-line bg-white p-4 transition-colors duration-150 hover:border-ink-300", activeKey === k && "border-brand-500 bg-brand-50/30 ring-1 ring-brand-100", p.renderDetail && "cursor-pointer")}>
                        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                          <div className="min-w-0 flex-1">{tc.render(r)}</div>
                          {bc && <div className="shrink-0">{bc.render(r)}</div>}
                        </div>
                        <dl className="mt-2.5 flex-1 space-y-1.5">
                          {fields.map((c) => (
                            <div key={c.key} className="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-x-2 text-xs leading-5">
                              <dt className="truncate text-ink-500">{c.title}</dt>
                              <dd className="min-w-0 break-words text-ink-800">{c.render(r)}</dd>
                            </div>
                          ))}
                        </dl>
                        {(acts.length > 0 || withDetail) && (
                          <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 border-t border-line pt-2.5" onClick={(e) => e.stopPropagation()}>
                            {acts.map((a) => (
                              <RowActionButton key={a.key} icon={a.icon} label={a.label} onClick={a.onClick} disabled={a.disabled} reason={a.reason} tone={a.tone} primary={a.primary} />
                            ))}
                            {withDetail && acts.length > 0 && <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />}
                            {withDetail && <RowActionButton icon={Eye} label="查看详情" primary onClick={() => setOpenKey(k)} />}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <Pagination page={cur} pageSize={pageSize} total={total} unit={p.unit} onPage={setPage} onPageSize={setPageSize} />
        </>
      )}

      {detail && <DetailDrawer key={activeKey ?? "detail"} detail={detail} onClose={closeDetail} />}

      {p.addFields && (adding || editRow) && (
        <FormDrawer
          key={editRow ? `edit:${editKey}` : "create"}
          open
          mode={editRow ? "edit" : "create"}
          title={editRow ? `编辑${p.addTitle?.replace(/^新增/, "") ?? ""}` : (p.addTitle ?? p.addLabel ?? "新增")}
          fields={p.addFields}
          initial={editRow && p.editValues ? p.editValues(editRow) : undefined}
          onClose={() => { setAdding(false); setEditKey(null); }}
          onSubmit={async (v) => {
            const ok = editRow ? await p.onUpdate?.(editRow, v) : await p.onCreate?.(v);
            if (ok !== false) { setAdding(false); setEditKey(null); return true; }
            return false;
          }}
        />
      )}

      <Modal open={!!delRow} onClose={() => setDelKey(null)} title="确认删除" width={420} footer={<><Button onClick={() => setDelKey(null)}>取消</Button><Button variant="dangerSolid" onClick={() => { if (delRow) p.onDelete?.(delRow); setDelKey(null); }}>确认删除</Button></>}>
        <p className="text-[13px] leading-6 text-ink-700">将永久删除 <b className="font-semibold text-ink-900">{delRow ? (p.deleteName?.(delRow) ?? p.rowKey(delRow)) : ""}</b>，并记入系统日志。此操作不可撤销。</p>
      </Modal>
    </section>
  );

  const headerBlock = (addInHeader && (primaryAdd || p.headerActions)) ? (
    <PageActions>
      {p.headerActions}
      {primaryAdd}
    </PageActions>
  ) : null;

  return (
    <>
      {headerBlock}
      {!p.side ? <div className="h-full min-h-[380px]">{listBody}</div> : (
        <div className="flex h-full min-h-[380px] flex-col gap-3 xl:flex-row xl:gap-4">
          {p.sidePosition === "left" && p.side}
          {listBody}
          {p.sidePosition !== "left" && p.side}
        </div>
      )}
    </>
  );
}

function DetailDrawer({ detail, onClose }: { detail: DetailView; onClose: () => void }) {
  const tabs = detail.tabs ?? [];
  const [active, setActive] = useState(tabs[0]?.key ?? "");
  const cur = tabs.find((t) => t.key === active) ?? tabs[0];
  return (
    <Drawer open onClose={onClose} title={detail.title} subtitle={detail.subtitle} footer={detail.footer} width={detail.width} bodyClassName={tabs.length ? "flex flex-col overflow-hidden !p-0" : undefined}>
      {tabs.length ? (
        <>
          <div className="shrink-0 border-b border-line px-4">
            <Tabs label="详情分区" className="h-11" items={tabs.map((t) => ({ key: t.key, label: t.label }))} value={cur?.key ?? ""} onChange={setActive} />
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-auto px-5 py-4">{cur?.body}</div>
        </>
      ) : detail.body}
    </Drawer>
  );
}

function FormDrawer({ open, mode, title, fields, initial, onClose, onSubmit }: {
  open: boolean; mode: "create" | "edit"; title: string; fields: FormFieldDef[]; initial?: Record<string, string>;
  onClose: () => void; onSubmit: (v: Record<string, string>) => void | boolean | Promise<void | boolean>;
}) {
  const formId = useId();
  const [initialV] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(fields.map((f) => [f.key, f.type === "select" ? (f.options?.[0] ?? "") : ""])), ...(initial ?? {}) }));
  const [v, setV] = useState<Record<string, string>>(() => ({ ...initialV }));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const dirty = JSON.stringify(v) !== JSON.stringify(initialV);

  const errorOf = (f: FormFieldDef): string | undefined => {
    const val = (v[f.key] ?? "").trim();
    if (f.required && !val) return `${f.type === "select" ? "请选择" : "请输入"}${f.label}`;
    if (mode === "edit" && f.lockOnEdit) return undefined;
    if (val && f.validate) return f.validate(val, v);
    return undefined;
  };
  const show = (f: FormFieldDef) => (submitted || touched[f.key] ? errorOf(f) : undefined);
  const set = (k: string, x: string) => { setV((s) => ({ ...s, [k]: x })); setConfirmDiscard(false); };

  const submit = async () => {
    setSubmitted(true);
    if (fields.some((f) => errorOf(f)) || busy) return;
    setBusy(true);
    try { await onSubmit(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]))); }
    finally { setBusy(false); }
  };
  const closeSafe = () => {
    if (busy) return;
    if (dirty && !confirmDiscard) { setConfirmDiscard(true); return; }
    onClose();
  };
  return (
    <Drawer
      open={open}
      onClose={closeSafe}
      title={title}
      width={480}
      footer={
        <>
          <Button onClick={closeSafe} disabled={busy}>取消</Button>
          <Button type="submit" form={formId} variant="primary" loading={busy}>{mode === "edit" ? "保存修改" : "确定"}</Button>
        </>
      }
    >
      <form id={formId} className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {confirmDiscard && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-line bg-warn-bg px-3 py-2.5 text-xs text-warn">
            <span>表单有未保存的修改，确认放弃？</span>
            <span className="flex gap-2">
              <Button size="sm" onClick={() => setConfirmDiscard(false)}>继续编辑</Button>
              <Button size="sm" variant="danger" onClick={onClose}>放弃修改</Button>
            </span>
          </div>
        )}
        {fields.map((f) => {
          const err = show(f);
          const locked = mode === "edit" && f.lockOnEdit;
          return (
            <Field key={f.key} label={f.label} required={f.required} error={err}>
              {f.type === "select" ? (
                <Select aria-label={f.label} value={v[f.key] ?? ""} onChange={(x) => set(f.key, x)} options={f.options ?? []} aria-invalid={!!err} />
              ) : f.type === "textarea" ? (
                <textarea aria-label={f.label} rows={4} className={cn(controlCls, "h-auto py-2")} placeholder={f.placeholder} value={v[f.key] ?? ""} aria-invalid={!!err} onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))} onChange={(e) => set(f.key, e.target.value)} />
              ) : (
                <Input type={f.type === "date" ? "date" : "text"} placeholder={f.placeholder ?? `请输入${f.label}`} value={v[f.key] ?? ""} disabled={locked} onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))} onChange={(e) => set(f.key, e.target.value)} aria-invalid={!!err} />
              )}
            </Field>
          );
        })}
      </form>
    </Drawer>
  );
}
