import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Columns3, Eye, LayoutGrid, LayoutList, ListFilter, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { cn } from "../utils/cn";
import { useApp } from "../store";
import {
  Button,
  Checkbox,
  Drawer,
  Empty,
  Field,
  Icon,
  IconButton,
  Input,
  Modal,
  Popover,
  SearchInput,
  Segmented,
  Select,
  Tabs,
  controlCls,
} from "./ui";
import { ACTION_GAP, DataTable, actionColWidth, colMin, type Column, type RowAction, type SortState } from "./DataTable";
import { DEFAULT_PAGE_SIZE, Pagination } from "./Pagination";

export type { Column, RowAction };

/* ------------------------------ Types ------------------------------ */
export interface TabDef<T> {
  key: string;
  label: string;
  match: (r: T) => boolean;
  /** semantic colour for the count badge — only applied when the tab has rows and the rule says there is real risk */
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
  /** 返回错误文案表示校验失败；在失焦与提交时执行 */
  validate?: (value: string, all: Record<string, string>) => string | undefined;
  /** 编辑时不可修改（主键、编号等） */
  lockOnEdit?: boolean;
}
export interface DetailView {
  title: ReactNode;
  subtitle?: ReactNode;
  body: ReactNode;
  footer?: ReactNode;
  width?: number;
}

interface Props<T> {
  data: T[];
  rowKey: (r: T) => string;
  columns: Column<T>[];
  tabs?: TabDef<T>[];
  extraTabs?: { key: string; label: string; render: () => ReactNode }[];
  searchPlaceholder?: string;
  searchText: (r: T) => string;
  filters?: FilterDef<T>[];
  addLabel?: string;
  addTitle?: string;
  /** 自定义新增入口（优先于内置表单） */
  onAdd?: () => void;
  toolbar?: ReactNode;
  addFields?: FormFieldDef[];
  onCreate?: (v: Record<string, string>) => void;
  /** 编辑：复用新增表单。提供 onUpdate 后，操作列自动追加「编辑」 */
  onUpdate?: (row: T, v: Record<string, string>) => void;
  editValues?: (row: T) => Record<string, string>;
  /** 删除：统一二次确认。提供 onDelete 后，操作列自动追加「删除」 */
  onDelete?: (row: T) => void;
  deleteGuard?: (row: T) => string | undefined;
  deleteName?: (row: T) => string;
  renderDetail?: (row: T, close: () => void) => DetailView;
  /** Quick actions. Return the SAME number of actions for every row — use `disabled` + `reason` instead of omitting. */
  rowActions?: (row: T) => RowAction[];
  defaultPageSize?: number;
  focusKey?: string | null;
  onFocusConsumed?: () => void;
  side?: ReactNode;
  sidePosition?: "left" | "right";
  /** externally applied row predicate (e.g. selected department) */
  externalFilter?: (r: T) => boolean;
  unit?: string;
}

/** 通用字段校验规则 */
export const phoneRule = (v: string) => (/^1\d{10}$/.test(v) ? undefined : "请输入 11 位手机号");
export const uniqueRule = (existing: string[], label: string) => (v: string, _all?: Record<string, string>) =>
  existing.includes(v) ? `${label}已存在，请勿重复录入` : undefined;

type FilterValues = Record<string, string | boolean>;
const ALL = "全部";

/* ------------------------------ Component ------------------------------ */
export function ListPage<T>(p: Props<T>) {
  const toast = useApp().toast; void toast;
  const tabs: TabDef<T>[] = p.tabs ?? [{ key: "all", label: "全部", match: () => true }];
  const [tab, setTab] = useState(tabs[0].key);
  const [q, setQ] = useState("");
  const [view, setView] = useState<"table" | "card">("table");
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<FilterValues>({});
  const [applied, setApplied] = useState<FilterValues>({});
  const [sort, setSort] = useState<SortState>(null);
  const [pageSize, setPageSize] = useState(p.defaultPageSize ?? DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(1);
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>(
    Object.fromEntries(p.columns.filter((c) => c.hidden).map((c) => [c.key, true])),
  );
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [delKey, setDelKey] = useState<string | null>(null);

  useEffect(() => {
    if (p.focusKey) {
      setOpenKey(p.focusKey);
      p.onFocusConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.focusKey]);

  // 窄屏下表格会被操作列挤占，默认使用卡片视图（用户仍可手动切换）
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setView("card");
  }, []);

  const extra = p.extraTabs?.find((t) => t.key === tab);
  const activeTab = tabs.find((t) => t.key === tab);
  const filters = p.filters ?? [];

  /* ---- data pipeline: external → tab → filters → search → sort ---- */
  const base = useMemo(() => (p.externalFilter ? p.data.filter(p.externalFilter) : p.data), [p.data, p.externalFilter]);

  const isActive = useCallback(
    (f: FilterDef<T>, v: FilterValues) =>
      f.kind === "select"
        ? !!v[f.key] && v[f.key] !== ALL
        : f.kind === "date"
          ? !!(v[f.key + "From"] || v[f.key + "To"])
          : v[f.key] === true,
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

  /* ---- paging: reset on any query change, clamp when data shrinks ---- */
  useEffect(() => setPage(1), [tab, applied, q, pageSize, sort, p.externalFilter]);
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const cur = Math.min(page, pages);
  const slice = rows.slice((cur - 1) * pageSize, cur * pageSize);

  const appliedCount = filters.filter((f) => isActive(f, applied)).length;

  /* ---- action slots are stable for the whole data set (no width jitter) ---- */
  const allActions = useCallback(
    (r: T): RowAction[] => {
      const list = [...(p.rowActions?.(r) ?? [])];
      if (p.onUpdate && p.addFields)
        list.push({ key: "__edit", icon: Pencil, label: "编辑", onClick: () => setEditKey(p.rowKey(r)) });
      if (p.onDelete) {
        const reason = p.deleteGuard?.(r);
        list.push({
          key: "__delete",
          icon: Trash2,
          label: "删除",
          tone: "danger",
          disabled: !!reason,
          reason,
          onClick: () => setDelKey(p.rowKey(r)),
        });
      }
      return list;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.rowActions, p.onUpdate, p.onDelete, p.deleteGuard, p.addFields, p.rowKey],
  );
  const hasActions = !!(p.rowActions || p.onUpdate || p.onDelete);
  const slots = useMemo(
    () => (hasActions ? p.data.reduce((m, r) => Math.max(m, allActions(r).length), 0) : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.data, allActions, hasActions],
  );
  const withDetail = !!p.renderDetail;
  const actionW = actionColWidth(slots + (withDetail ? 1 : 0));

  /* ---- columns: user config → auto-collapse optional columns before any h-scroll ---- */
  const bodyRef = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(0);
  const [edge, setEdge] = useState({ left: false, right: false });

  const userCols = useMemo(() => p.columns.filter((c) => !hiddenCols[c.key]), [p.columns, hiddenCols]);
  const autoHidden = useMemo(() => {
    const hidden = new Set<string>();
    if (!boxW) return hidden;
    const list = [...userCols];
    const need = () => list.reduce((s, c) => s + colMin(c), 0) + actionW;
    while (need() > boxW) {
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
    const ro = new ResizeObserver((es) => {
      setBoxW(Math.floor(es[0].contentRect.width));
      measure();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, extra]);
  useLayoutEffect(measure, [measure, cols, slice, view]);

  /* ---- handlers ---- */
  const doQuery = () => setApplied({ ...draft });
  const doReset = () => {
    setDraft({});
    setApplied({});
  };
  const clearOne = (f: FilterDef<T>) => {
    const drop = (v: FilterValues) => {
      const n = { ...v };
      delete n[f.key];
      delete n[f.key + "From"];
      delete n[f.key + "To"];
      return n;
    };
    setApplied(drop);
    setDraft(drop);
  };
  const toggleSort = (c: Column<T>) => {
    if (!c.sort) return;
    setSort((s) => (!s || s.key !== c.key ? { key: c.key, dir: "asc" } : s.dir === "asc" ? { key: c.key, dir: "desc" } : null));
  };
  const describe = (f: FilterDef<T>) =>
    f.kind === "select"
      ? `${f.label}：${applied[f.key]}`
      : f.kind === "date"
        ? `${f.label}：${(applied[f.key + "From"] as string) || "…"} 至 ${(applied[f.key + "To"] as string) || "…"}`
        : f.label;

  const detailRow = openKey ? p.data.find((r) => p.rowKey(r) === openKey) : undefined;
  const detail = detailRow && p.renderDetail ? p.renderDetail(detailRow, () => setOpenKey(null)) : null;
  const tabBase = base;
  const editRow = editKey ? p.data.find((r) => p.rowKey(r) === editKey) : undefined;
  const delRow = delKey ? p.data.find((r) => p.rowKey(r) === delKey) : undefined;

  const card = (
    <section className="flex h-full min-h-[420px] min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-white">
      {/* ================= Toolbar: tabs ← → search · filter · view · add ================= */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 border-b border-line pr-3 md:h-[var(--toolbar-h)] md:flex-nowrap md:pl-2">
        <Tabs
          className="h-10 w-full pl-2 md:h-full md:w-auto md:flex-1 md:pl-0"
          value={tab}
          onChange={setTab}
          items={[
            ...tabs.map((t) => {
              const hit = tabBase.filter(t.match);
              return { key: t.key, label: t.label, count: hit.length, risk: t.risk?.(hit) };
            }),
            ...(p.extraTabs ?? []).map((t) => ({ key: t.key, label: t.label })),
          ]}
        />
        {!extra && (
          <div className="flex w-full shrink-0 items-center gap-2 py-2 pl-2 md:w-auto md:py-0 md:pl-0">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder={p.searchPlaceholder ?? "搜索…"}
              className="min-w-0 flex-1 md:w-[220px] md:flex-none xl:w-[248px] 2xl:w-[300px]"
            />
            {filters.length > 0 && (
              <Button
                variant={filterOpen || appliedCount > 0 ? "soft" : "secondary"}
                icon={ListFilter}
                onClick={() => setFilterOpen((o) => !o)}
                aria-expanded={filterOpen}
                aria-label="筛选"
              >
                <span className="hidden lg:inline">筛选</span>
                {appliedCount > 0 && (
                  <span className="num grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] leading-none text-white">
                    {appliedCount}
                  </span>
                )}
              </Button>
            )}
            <Segmented
              value={view}
              onChange={setView}
              items={[
                { key: "table", icon: LayoutList, label: "列表视图" },
                { key: "card", icon: LayoutGrid, label: "卡片视图" },
              ]}
            />
            {p.toolbar}
            {p.addLabel && (
              <Button variant="primary" icon={Plus} onClick={p.onAdd ?? (() => setAdding(true))} aria-label={p.addLabel}>
                <span className="hidden sm:inline">{p.addLabel}</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {extra ? (
        <div className="scroll-thin min-h-0 flex-1 overflow-auto bg-paper-2/60">{extra.render()}</div>
      ) : (
        <>
          {/* ================= Advanced filter ================= */}
          {filterOpen && filters.length > 0 && (
            <div
              className="anim-fade shrink-0 border-b border-line bg-paper-2 px-4 py-3"
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLElement).tagName !== "BUTTON" && doQuery()}
            >
              <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-6 gap-y-3">
                {filters
                  .filter((f) => f.kind !== "check")
                  .map((f) => (
                    <div
                      key={f.key}
                      className={cn("grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2", f.kind === "date" && "sm:col-span-2")}
                    >
                      <span className="truncate text-[13px] text-ink-600">{f.label}</span>
                      {f.kind === "select" ? (
                        <Select
                          aria-label={f.label}
                          value={(draft[f.key] as string) ?? ALL}
                          onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
                          options={[ALL, ...f.options]}
                        />
                      ) : f.kind === "date" ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            aria-label={`${f.label}起`}
                            className={cn(controlCls, "min-w-0 flex-1")}
                            value={(draft[f.key + "From"] as string) ?? ""}
                            onChange={(e) => setDraft((d) => ({ ...d, [f.key + "From"]: e.target.value }))}
                          />
                          <span className="text-xs text-ink-400">至</span>
                          <input
                            type="date"
                            aria-label={`${f.label}止`}
                            className={cn(controlCls, "min-w-0 flex-1")}
                            value={(draft[f.key + "To"] as string) ?? ""}
                            onChange={(e) => setDraft((d) => ({ ...d, [f.key + "To"]: e.target.value }))}
                          />
                        </div>
                      ) : null}
                    </div>
                  ))}
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  {filters
                    .filter((f) => f.kind === "check")
                    .map((f) => (
                      <Checkbox
                        key={f.key}
                        label={f.label}
                        checked={draft[f.key] === true}
                        onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
                      />
                    ))}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="ghost" onClick={() => setFilterOpen(false)}>
                    收起
                  </Button>
                  <Button icon={RotateCcw} onClick={doReset}>
                    重置
                  </Button>
                  <Button variant="primary" icon={Search} onClick={doQuery}>
                    查询
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* applied-filter summary (only while the panel is collapsed) */}
          {!filterOpen && appliedCount > 0 && (
            <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-line bg-paper-2 px-4 py-1.5 scroll-none">
              <span className="shrink-0 text-xs text-ink-500">已筛选</span>
              {filters
                .filter((f) => isActive(f, applied))
                .map((f) => (
                  <span
                    key={f.key}
                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded-sm border border-line-strong bg-white pl-2 pr-1 text-xs text-ink-700"
                  >
                    {describe(f)}
                    <button
                      aria-label={`移除 ${f.label}`}
                      onClick={() => clearOne(f)}
                      className="grid size-4 place-items-center rounded-sm text-ink-400 hover:bg-wash hover:text-ink-800"
                    >
                      <Icon icon={X} size="xs" />
                    </button>
                  </span>
                ))}
              <button className="shrink-0 text-xs text-brand-600 hover:text-brand-700" onClick={doReset}>
                清除全部
              </button>
            </div>
          )}

          {/* ================= Body — the ONLY scroll region ================= */}
          <div ref={bodyRef} onScroll={measure} className="scroll-thin relative min-h-0 flex-1 overflow-auto">
            {total === 0 ? (
              <Empty
                action={
                  (appliedCount > 0 || q) && (
                    <Button
                      icon={RotateCcw}
                      onClick={() => {
                        doReset();
                        setQ("");
                      }}
                    >
                      清除筛选
                    </Button>
                  )
                }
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
                activeKey={openKey}
                edge={edge}
              />
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] content-start gap-3 bg-paper-2/60 p-4">
                {slice.map((r) => {
                  const k = p.rowKey(r);
                  const tc = cols.find((c) => c.card === "title") ?? cols[0];
                  const bc = cols.find((c) => c.card === "badge");
                  const fields = cols.filter((c) => c !== tc && c !== bc).slice(0, 6);
                  const acts = hasActions ? allActions(r) : [];
                  return (
                    <article
                      key={k}
                      onClick={() => p.renderDetail && setOpenKey(k)}
                      className={cn(
                        "flex flex-col rounded-md border border-line bg-white p-3.5 transition-colors hover:border-ink-300",
                        p.renderDetail && "cursor-pointer",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                        <div className="min-w-0">{tc.render(r)}</div>
                        {bc && <div className="shrink-0">{bc.render(r)}</div>}
                      </div>
                      <dl className="mt-2.5 flex-1 space-y-1.5">
                        {fields.map((c) => (
                          <div key={c.key} className="flex items-center justify-between gap-3 text-xs">
                            <dt className="shrink-0 text-ink-500">{c.title}</dt>
                            <dd className="min-w-0 truncate text-right text-ink-800">{c.render(r)}</dd>
                          </div>
                        ))}
                      </dl>
                      {(acts.length > 0 || withDetail) && (
                        <div
                          className="mt-3 flex items-center justify-end border-t border-line pt-2"
                          style={{ gap: ACTION_GAP }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {acts.map((a) => (
                            <IconButton
                              key={a.key}
                              icon={a.icon}
                              label={a.label}
                              tone={a.tone}
                              disabled={a.disabled}
                              reason={a.reason}
                              onClick={a.onClick}
                            />
                          ))}
                          {withDetail && <IconButton icon={Eye} label="查看详情" onClick={() => setOpenKey(k)} />}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* ================= Pagination (pinned) ================= */}
          <Pagination
            page={cur}
            pageSize={pageSize}
            total={total}
            unit={p.unit}
            onPage={setPage}
            onPageSize={setPageSize}
            leading={
              view === "table" ? (
                <Popover
                  up
                  align="left"
                  trigger={(open, toggle) => (
                    <Button icon={Columns3} variant={open ? "soft" : "ghost"} onClick={toggle} className="-ml-1">
                      <span className="hidden sm:inline">列配置</span>
                    </Button>
                  )}
                >
                  {() => (
                    <div className="w-56 p-2">
                      <div className="px-2 pb-1.5 pt-1 text-xs font-medium text-ink-500">显示列</div>
                      <div className="scroll-thin max-h-64 space-y-0.5 overflow-auto">
                        {p.columns.map((c) => (
                          <div key={c.key} className="flex items-center justify-between rounded-sm px-2 py-1.5 hover:bg-wash">
                            <Checkbox
                              label={c.title}
                              disabled={c.locked || (cols.length <= 2 && !hiddenCols[c.key])}
                              checked={!hiddenCols[c.key]}
                              onChange={(v) => setHiddenCols((h) => ({ ...h, [c.key]: !v }))}
                            />
                            {autoHidden.has(c.key) && <span className="text-[11px] text-ink-400">空间不足</span>}
                          </div>
                        ))}
                      </div>
                      <div className="mt-1 border-t border-line pt-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={RotateCcw}
                          onClick={() => setHiddenCols(Object.fromEntries(p.columns.filter((c) => c.hidden).map((c) => [c.key, true])))}
                        >
                          恢复默认
                        </Button>
                      </div>
                    </div>
                  )}
                </Popover>
              ) : null
            }
          />
        </>
      )}

      {/* ---------------- Detail drawer ---------------- */}
      {detail && (
        <Drawer
          open
          onClose={() => setOpenKey(null)}
          title={detail.title}
          subtitle={detail.subtitle}
          footer={detail.footer}
          width={detail.width}
        >
          {detail.body}
        </Drawer>
      )}

      {/* ---------------- Create / Edit drawer (one form for both) ---------------- */}
      {p.addFields && (
        <FormDrawer
          open={adding || !!editRow}
          mode={editRow ? "edit" : "create"}
          title={editRow ? `编辑${p.addTitle?.replace(/^新增/, "") ?? ""}` : (p.addTitle ?? p.addLabel ?? "新增")}
          fields={p.addFields}
          initial={editRow && p.editValues ? p.editValues(editRow) : undefined}
          onClose={() => {
            setAdding(false);
            setEditKey(null);
          }}
          onSubmit={(v) => {
            if (editRow) {
              p.onUpdate?.(editRow, v);
            } else {
              p.onCreate?.(v);
            }
            setAdding(false);
            setEditKey(null);
          }}
        />
      )}

      {/* ---------------- Delete confirmation ---------------- */}
      <Modal
        open={!!delRow}
        onClose={() => setDelKey(null)}
        title="确认删除"
        width={420}
        footer={
          <>
            <Button onClick={() => setDelKey(null)}>取消</Button>
            <Button
              variant="primary"
              className="!border-danger !bg-danger hover:!border-[#8c2e24] hover:!bg-[#8c2e24]"
              onClick={() => {
                if (delRow) {
                  p.onDelete?.(delRow);
                }
                setDelKey(null);
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-6 text-ink-700">
          将永久删除 <b className="text-ink-900">{delRow ? (p.deleteName?.(delRow) ?? p.rowKey(delRow)) : ""}</b>
          ，并记入系统日志。此操作不可撤销。
        </p>
      </Modal>
    </section>
  );

  if (!p.side) return <div className="h-full min-h-[420px]">{card}</div>;
  return (
    <div className="flex h-full min-h-[420px] flex-col gap-4 lg:flex-row">
      {p.sidePosition === "left" && p.side}
      {card}
      {p.sidePosition !== "left" && p.side}
    </div>
  );
}

/* ------------------------------ Form drawer (create + edit) ------------------------------ */
function FormDrawer({
  open,
  mode,
  title,
  fields,
  initial,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  title: string;
  fields: FormFieldDef[];
  initial?: Record<string, string>;
  onClose: () => void;
  onSubmit: (v: Record<string, string>) => void;
}) {
  const [v, setV] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (open) {
      setV({
        ...Object.fromEntries(fields.map((f) => [f.key, f.type === "select" ? f.options![0] : ""])),
        ...(initial ?? {}),
      });
      setTouched({});
      setSubmitted(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fields, mode]);

  const errorOf = (f: FormFieldDef): string | undefined => {
    const val = (v[f.key] ?? "").trim();
    if (f.required && !val) return `请输入${f.label}`;
    if (mode === "edit" && f.lockOnEdit) return undefined;
    if (val && f.validate) return f.validate(val, v);
    return undefined;
  };
  const show = (f: FormFieldDef) => (submitted || touched[f.key] ? errorOf(f) : undefined);
  const set = (k: string, x: string) => setV((s) => ({ ...s, [k]: x }));
  const blur = (k: string) => setTouched((t) => ({ ...t, [k]: true }));

  const submit = () => {
    setSubmitted(true);
    if (fields.some((f) => errorOf(f))) return;
    onSubmit(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])));
  };
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      width={480}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={submit}>
            {mode === "edit" ? "保存修改" : "确定"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {fields.map((f) => {
          const err = show(f);
          const locked = mode === "edit" && f.lockOnEdit;
          return (
            <Field key={f.key} label={f.label} required={f.required}>
              {f.type === "select" ? (
                <Select value={v[f.key] ?? ""} onChange={(x) => set(f.key, x)} options={f.options!} />
              ) : f.type === "textarea" ? (
                <textarea
                  rows={4}
                  className={cn(controlCls, "h-auto py-2", err && "border-danger")}
                  placeholder={f.placeholder}
                  value={v[f.key] ?? ""}
                  onBlur={() => blur(f.key)}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              ) : (
                <Input
                  type={f.type === "date" ? "date" : "text"}
                  placeholder={f.placeholder ?? `请输入${f.label}`}
                  value={v[f.key] ?? ""}
                  disabled={locked}
                  onBlur={() => blur(f.key)}
                  onChange={(e) => set(f.key, e.target.value)}
                  aria-invalid={!!err}
                  className={cn(err && "border-danger", locked && "bg-wash text-ink-500")}
                />
              )}
              {err && <div className="mt-1 text-xs text-danger">{err}</div>}
            </Field>
          );
        })}
      </form>
    </Drawer>
  );
}
