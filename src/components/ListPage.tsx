import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Eye,
  LayoutGrid,
  LayoutList,
  ListFilter,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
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
  Popover,
  SearchInput,
  Segmented,
  Select,
  Tabs,
  controlCls,
} from "./ui";

/* ------------------------------ Types ------------------------------ */
export interface Column<T> {
  key: string;
  title: string;
  width?: number;
  render: (row: T) => ReactNode;
  sort?: (a: T, b: T) => number;
  align?: "right" | "center";
  hidden?: boolean;
  locked?: boolean;
  card?: "title" | "badge";
}
export interface TabDef<T> {
  key: string;
  label: string;
  match: (r: T) => boolean;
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
  addFields?: FormFieldDef[];
  onCreate?: (v: Record<string, string>) => void;
  renderDetail?: (row: T, close: () => void) => DetailView;
  rowActions?: (row: T) => ReactNode;
  density?: "standard" | "compact";
  defaultPageSize?: number;
  focusKey?: string | null;
  onFocusConsumed?: () => void;
  side?: ReactNode;
  sidePosition?: "left" | "right";
  /** externally applied row predicate (e.g. selected department) */
  externalFilter?: (r: T) => boolean;
  unit?: string;
}

type FilterValues = Record<string, string | boolean>;
const pageSizes = [10, 20, 50];

/* ------------------------------ Component ------------------------------ */
export function ListPage<T>(p: Props<T>) {
  const { toast } = useApp();
  const tabs: TabDef<T>[] = p.tabs ?? [{ key: "all", label: "全部", match: () => true }];
  const allTabs = [...tabs.map((t) => t.key), ...(p.extraTabs ?? []).map((t) => t.key)];
  const [tab, setTab] = useState(allTabs[0]);
  const [q, setQ] = useState("");
  const [view, setView] = useState<"table" | "card">("table");
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<FilterValues>({});
  const [applied, setApplied] = useState<FilterValues>({});
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const [pageSize, setPageSize] = useState(p.defaultPageSize ?? 20);
  const [page, setPage] = useState(1);
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>(
    Object.fromEntries(p.columns.filter((c) => c.hidden).map((c) => [c.key, true])),
  );
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (p.focusKey) {
      setOpenKey(p.focusKey);
      p.onFocusConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.focusKey]);

  const extra = p.extraTabs?.find((t) => t.key === tab);
  const activeTab = tabs.find((t) => t.key === tab);

  const base = useMemo(
    () => (p.externalFilter ? p.data.filter(p.externalFilter) : p.data),
    [p.data, p.externalFilter],
  );

  const rows = useMemo(() => {
    let r = activeTab ? base.filter(activeTab.match) : base;
    for (const f of p.filters ?? []) {
      if (f.kind === "select") {
        const v = applied[f.key] as string | undefined;
        if (v && v !== "全部") r = r.filter((x) => f.match(x, v));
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

  useEffect(() => setPage(1), [tab, applied, q, pageSize, sort, p.externalFilter]);

  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(page, pages);
  const start = (cur - 1) * pageSize;
  const slice = rows.slice(start, start + pageSize);
  const cols = p.columns.filter((c) => !hiddenCols[c.key]);
  const appliedCount = Object.values(applied).filter((v) => v && v !== "全部").length;
  const compact = p.density === "compact";
  const rowH = compact ? "h-10" : "h-14";
  const detailRow = openKey ? p.data.find((r) => p.rowKey(r) === openKey) : undefined;
  const detail = detailRow && p.renderDetail ? p.renderDetail(detailRow, () => setOpenKey(null)) : null;
  const hasActions = !!(p.renderDetail || p.rowActions);
  const actionW = (p.renderDetail ? 32 : 0) + (p.rowActions ? 64 : 0) + 24;

  const tableMin =
    cols.reduce((s, c) => s + (c.width ?? 160), 0) + (hasActions ? actionW : 0);

  const doQuery = () => setApplied({ ...draft });
  const doReset = () => {
    setDraft({});
    setApplied({});
  };
  const toggleSort = (c: Column<T>) => {
    if (!c.sort) return;
    setSort((s) =>
      !s || s.key !== c.key ? { key: c.key, dir: "asc" } : s.dir === "asc" ? { key: c.key, dir: "desc" } : null,
    );
  };

  const card = (
    <section className="flex h-full min-h-[560px] min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-white">
      {/* ---------------- Operation bar ---------------- */}
      <div className="flex flex-wrap items-stretch justify-between gap-x-4 border-b border-line px-3">
        <Tabs
          className="h-[52px]"
          value={tab}
          onChange={setTab}
          items={[
            ...tabs.map((t) => ({
              key: t.key,
              label: t.label,
              count: (p.externalFilter ? p.data.filter(p.externalFilter) : p.data).filter(t.match).length,
            })),
            ...(p.extraTabs ?? []).map((t) => ({ key: t.key, label: t.label })),
          ]}
        />
        {!extra && (
          <div className="flex flex-wrap items-center gap-2 py-2">
            <SearchInput
              value={q}
              onChange={setQ}
              placeholder={p.searchPlaceholder ?? "搜索…"}
              className="w-[200px] lg:w-[240px] xl:w-[300px]"
            />
            {(p.filters?.length ?? 0) > 0 && (
              <Button
                variant={filterOpen || appliedCount > 0 ? "soft" : "secondary"}
                icon={ListFilter}
                onClick={() => setFilterOpen((o) => !o)}
                aria-expanded={filterOpen}
              >
                筛选
                {appliedCount > 0 && (
                  <span className="num grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] text-white">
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
            {p.addLabel && (
              <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
                {p.addLabel}
              </Button>
            )}
          </div>
        )}
      </div>

      {extra ? (
        <div className="scroll-thin min-h-0 flex-1 overflow-auto bg-paper-2/60">{extra.render()}</div>
      ) : (
        <>
          {/* ---------------- Filter panel ---------------- */}
          {filterOpen && (p.filters?.length ?? 0) > 0 && (
            <div className="anim-fade border-b border-line bg-paper-2 px-4 py-3.5">
              <div className="grid gap-x-8 gap-y-3 [grid-auto-flow:row_dense] md:grid-cols-2 xl:grid-cols-3">
                {p.filters!
                  .filter((f) => f.kind !== "check")
                  .map((f) => (
                    <div
                      key={f.key}
                      className={cn(
                        "grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2",
                        f.kind === "date" && "md:col-span-2 xl:col-span-2",
                      )}
                    >
                      <span className="text-xs text-ink-500">{f.label}</span>
                      {f.kind === "select" ? (
                        <Select
                          value={(draft[f.key] as string) ?? "全部"}
                          onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
                          options={["全部", ...f.options]}
                        />
                      ) : f.kind === "date" ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            className={controlCls}
                            value={(draft[f.key + "From"] as string) ?? ""}
                            onChange={(e) => setDraft((d) => ({ ...d, [f.key + "From"]: e.target.value }))}
                          />
                          <span className="text-xs text-ink-400">至</span>
                          <input
                            type="date"
                            className={controlCls}
                            value={(draft[f.key + "To"] as string) ?? ""}
                            onChange={(e) => setDraft((d) => ({ ...d, [f.key + "To"]: e.target.value }))}
                          />
                        </div>
                      ) : null}
                    </div>
                  ))}
              </div>
              <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-line pt-3">
                <div className="flex flex-wrap items-center gap-5">
                  {p.filters!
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
                <div className="flex items-center gap-2">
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

          {/* ---------------- Body ---------------- */}
          <div className="scroll-thin min-h-0 flex-1 overflow-auto">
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
              <table
                className="w-full table-fixed border-separate border-spacing-0 text-[13px]"
                style={{ minWidth: tableMin }}
              >
                <colgroup>
                  {cols.map((c) => (
                    <col key={c.key} style={c.width ? { width: c.width } : undefined} />
                  ))}
                  {hasActions && <col style={{ width: actionW }} />}
                </colgroup>
                <thead>
                  <tr>
                    {cols.map((c, i) => {
                      const sorted = sort?.key === c.key ? sort.dir : null;
                      return (
                        <th
                          key={c.key}
                          aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined}
                          className={cn(
                            "sticky top-0 z-10 h-10 whitespace-nowrap border-b border-line bg-paper-2 px-3 text-left text-xs font-medium text-ink-500",
                            i === 0 && "pl-4",
                            c.align === "right" && "text-right",
                            c.align === "center" && "text-center",
                          )}
                        >
                          {c.sort ? (
                            <button
                              onClick={() => toggleSort(c)}
                              className={cn(
                                "inline-flex items-center gap-1 transition-colors hover:text-ink-900",
                                sorted && "text-ink-900",
                              )}
                            >
                              {c.title}
                              <Icon
                                icon={sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown}
                                size="xs"
                                className={sorted ? "text-brand-600" : "text-ink-300"}
                              />
                            </button>
                          ) : (
                            c.title
                          )}
                        </th>
                      );
                    })}
                    {hasActions && (
                      <th className="sticky right-0 top-0 z-20 h-10 whitespace-nowrap border-b border-line bg-paper-2 px-3 text-right text-xs font-medium text-ink-500">
                        操作
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {slice.map((r) => {
                    const k = p.rowKey(r);
                    return (
                      <tr
                        key={k}
                        onClick={() => p.renderDetail && setOpenKey(k)}
                        className={cn("group transition-colors hover:bg-paper-2", p.renderDetail && "cursor-pointer")}
                      >
                        {cols.map((c, i) => (
                          <td
                            key={c.key}
                            className={cn(
                              "border-b border-line px-3 align-middle",
                              rowH,
                              i === 0 && "pl-4",
                              c.align === "right" && "text-right",
                              c.align === "center" && "text-center",
                            )}
                          >
                            <div className="min-w-0">{c.render(r)}</div>
                          </td>
                        ))}
                        {hasActions && (
                          <td
                            onClick={(e) => e.stopPropagation()}
                            className={cn(
                              "sticky right-0 border-b border-l border-line bg-white px-2 text-right align-middle group-hover:bg-paper-2",
                              rowH,
                            )}
                          >
                            <div className="flex items-center justify-end gap-0.5">
                              {p.rowActions?.(r)}
                              {p.renderDetail && (
                                <IconButton icon={Eye} label="查看详情" size="sm" onClick={() => setOpenKey(k)} />
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3 bg-paper-2/60 p-4">
                {slice.map((r) => {
                  const k = p.rowKey(r);
                  const tc = cols.find((c) => c.card === "title") ?? cols[0];
                  const bc = cols.find((c) => c.card === "badge");
                  const fields = cols.filter((c) => c !== tc && c !== bc).slice(0, 6);
                  return (
                    <article
                      key={k}
                      onClick={() => p.renderDetail && setOpenKey(k)}
                      className={cn(
                        "rounded-md border border-line bg-white p-3.5 transition-colors hover:border-ink-300",
                        p.renderDetail && "cursor-pointer",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                        <div className="min-w-0">{tc.render(r)}</div>
                        {bc && <div className="shrink-0">{bc.render(r)}</div>}
                      </div>
                      <dl className="mt-2.5 space-y-1.5">
                        {fields.map((c) => (
                          <div key={c.key} className="flex items-center justify-between gap-3 text-xs">
                            <dt className="shrink-0 text-ink-500">{c.title}</dt>
                            <dd className="min-w-0 truncate text-right text-ink-800">{c.render(r)}</dd>
                          </div>
                        ))}
                      </dl>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* ---------------- Pagination (pinned) ---------------- */}
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line bg-white px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-3 text-xs text-ink-500">
              <span className="whitespace-nowrap">
                显示第 <b className="num font-semibold text-ink-900">{total ? start + 1 : 0}–{Math.min(total, start + pageSize)}</b> 条，共{" "}
                <b className="num font-semibold text-ink-900">{total}</b> {p.unit ?? "条记录"}
              </span>
              <span className="hidden items-center gap-2 sm:flex">
                每页
                <Select
                  className="w-[84px]"
                  value={String(pageSize)}
                  onChange={(v) => setPageSize(Number(v))}
                  options={pageSizes.map((n) => ({ value: String(n), label: `${n} 条` }))}
                />
              </span>
              <Popover
                up
                align="left"
                trigger={(open, toggle) => (
                  <Button icon={Columns3} variant={open ? "soft" : "secondary"} onClick={toggle}>
                    列配置
                  </Button>
                )}
              >
                {() => (
                  <div className="w-52 p-2">
                    <div className="px-2 pb-1.5 pt-1 text-xs font-medium text-ink-500">显示列</div>
                    <div className="scroll-thin max-h-64 space-y-0.5 overflow-auto">
                      {p.columns.map((c) => (
                        <div key={c.key} className="rounded-sm px-2 py-1.5 hover:bg-wash">
                          <Checkbox
                            label={c.title}
                            disabled={c.locked || cols.length <= 2}
                            checked={!hiddenCols[c.key]}
                            onChange={(v) => setHiddenCols((h) => ({ ...h, [c.key]: !v }))}
                          />
                        </div>
                      ))}
                    </div>
                    <div className="mt-1 border-t border-line pt-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={RotateCcw}
                        onClick={() =>
                          setHiddenCols(Object.fromEntries(p.columns.filter((c) => c.hidden).map((c) => [c.key, true])))
                        }
                      >
                        恢复默认
                      </Button>
                    </div>
                  </div>
                )}
              </Popover>
            </div>
            <Pager page={cur} pages={pages} onChange={setPage} />
          </footer>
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

      {/* ---------------- Create drawer ---------------- */}
      {p.addFields && (
        <CreateDrawer
          open={adding}
          title={p.addTitle ?? p.addLabel ?? "新增"}
          fields={p.addFields}
          onClose={() => setAdding(false)}
          onSubmit={(v) => {
            p.onCreate?.(v);
            setAdding(false);
            toast("已新增记录（演示数据，刷新后恢复）");
          }}
        />
      )}
    </section>
  );

  if (!p.side) return <div className="h-full">{card}</div>;
  return (
    <div className="flex h-full min-h-[560px] flex-col gap-4 lg:flex-row">
      {p.sidePosition === "left" && p.side}
      {card}
      {p.sidePosition !== "left" && p.side}
    </div>
  );
}

/* ------------------------------ Pager ------------------------------ */
function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (n: number) => void }) {
  const nums: (number | "…")[] = [];
  const add = (n: number | "…") => nums.push(n);
  if (pages <= 7) for (let i = 1; i <= pages; i++) add(i);
  else {
    add(1);
    if (page > 3) add("…");
    for (let i = Math.max(2, page - 1); i <= Math.min(pages - 1, page + 1); i++) add(i);
    if (page < pages - 2) add("…");
    add(pages);
  }
  const base =
    "grid h-8 min-w-8 place-items-center rounded-md border px-2 text-[13px] transition-colors disabled:cursor-not-allowed disabled:text-ink-300 disabled:hover:bg-white";
  const plain = "border-line-strong bg-white text-ink-700 hover:bg-paper-2";
  return (
    <nav aria-label="分页" className="flex items-center gap-1.5">
      <button className={cn(base, plain)} disabled={page === 1} onClick={() => onChange(1)} aria-label="首页">
        <Icon icon={ChevronsLeft} size="md" />
      </button>
      <button
        className={cn(base, plain, "flex items-center gap-1")}
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        <Icon icon={ChevronLeft} size="md" />
        <span className="hidden md:inline">上一页</span>
      </button>
      {nums.map((n, i) =>
        n === "…" ? (
          <span key={`e${i}`} className="w-6 text-center text-ink-400">
            …
          </span>
        ) : (
          <button
            key={n}
            onClick={() => onChange(n)}
            aria-current={n === page ? "page" : undefined}
            className={cn(
              base,
              "num",
              n === page ? "border-brand-600 bg-brand-600 font-medium text-white" : plain,
            )}
          >
            {n}
          </button>
        ),
      )}
      <button
        className={cn(base, plain, "flex items-center gap-1")}
        disabled={page === pages}
        onClick={() => onChange(page + 1)}
      >
        <span className="hidden md:inline">下一页</span>
        <Icon icon={ChevronRight} size="md" />
      </button>
      <button className={cn(base, plain)} disabled={page === pages} onClick={() => onChange(pages)} aria-label="末页">
        <Icon icon={ChevronsRight} size="md" />
      </button>
    </nav>
  );
}

/* ------------------------------ Create drawer ------------------------------ */
function CreateDrawer({
  open,
  title,
  fields,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  fields: FormFieldDef[];
  onClose: () => void;
  onSubmit: (v: Record<string, string>) => void;
}) {
  const [v, setV] = useState<Record<string, string>>({});
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (open) {
      setV(Object.fromEntries(fields.map((f) => [f.key, f.type === "select" ? f.options![0] : ""])));
      setErr(false);
    }
  }, [open, fields]);
  const submit = () => {
    if (fields.some((f) => f.required && !v[f.key]?.trim())) return setErr(true);
    onSubmit(v);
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
            确定
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {fields.map((f) => (
          <Field key={f.key} label={f.label} required={f.required}>
            {f.type === "select" ? (
              <Select value={v[f.key] ?? ""} onChange={(x) => setV((s) => ({ ...s, [f.key]: x }))} options={f.options!} />
            ) : f.type === "textarea" ? (
              <textarea
                rows={4}
                className={cn(controlCls, "h-auto py-2")}
                placeholder={f.placeholder}
                value={v[f.key] ?? ""}
                onChange={(e) => setV((s) => ({ ...s, [f.key]: e.target.value }))}
              />
            ) : (
              <Input
                type={f.type === "date" ? "date" : "text"}
                placeholder={f.placeholder ?? `请输入${f.label}`}
                value={v[f.key] ?? ""}
                onChange={(e) => setV((s) => ({ ...s, [f.key]: e.target.value }))}
                aria-invalid={err && f.required && !v[f.key]?.trim()}
                className={err && f.required && !v[f.key]?.trim() ? "border-danger" : ""}
              />
            )}
          </Field>
        ))}
        {err && <div className="text-xs text-danger">请完善必填项</div>}
      </div>
    </Drawer>
  );
}
