import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "../utils/cn";
import { Icon, Select, Tip } from "./ui";

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;

interface Props {
  page: number;
  pageSize: number;
  total: number;
  unit?: string;
  onPage: (n: number) => void;
  onPageSize: (n: number) => void;
  leading?: ReactNode;
}

function windowOf(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "…", pages];
  if (page >= pages - 3) return [1, "…", pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, "…", page - 1, page, page + 1, "…", pages];
}

const btn = "inline-flex size-8 min-w-8 shrink-0 items-center justify-center rounded-md border border-transparent px-1.5 text-[13px] text-ink-700 transition-colors hover:bg-wash disabled:pointer-events-none disabled:text-ink-300";

export function Pagination({ page, pageSize, total, unit = "条记录", onPage, onPageSize, leading }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(Math.max(1, page), pages);
  const from = total ? (cur - 1) * pageSize + 1 : 0;
  const to = Math.min(total, cur * pageSize);
  const [jump, setJump] = useState("");

  const goJump = () => {
    const n = Number(jump);
    if (Number.isInteger(n) && n >= 1) onPage(Math.min(pages, n));
    setJump("");
  };

  return (
    <footer className="flex min-h-[var(--pager-h)] shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line bg-white px-3 py-2 sm:px-4 xl:flex-nowrap xl:py-0">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
        {leading}
        <span className="whitespace-nowrap">
          共 <b className="num font-semibold text-ink-900">{total}</b> {unit}
          {total > 0 && <span className="ml-1.5 hidden text-ink-500 sm:inline">（当前 {from}–{to}）</span>}
        </span>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <label className="hidden items-center gap-1.5 text-xs text-ink-500 md:flex">
          每页
          <Select aria-label="每页条数" className="w-[78px]" value={String(pageSize)} onChange={(v) => onPageSize(Number(v))} options={PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} 条` }))} />
        </label>

        {pages > 1 && (
        <nav aria-label="分页" className="flex items-center gap-0.5">
          <Tip label="首页">
            <button type="button" className={cn(btn, "hidden sm:inline-flex")} disabled={cur === 1} onClick={() => onPage(1)} aria-label="首页">
              <Icon icon={ChevronsLeft} size="md" />
            </button>
          </Tip>
          <Tip label="上一页">
            <button type="button" className={btn} disabled={cur === 1} onClick={() => onPage(cur - 1)} aria-label="上一页">
              <Icon icon={ChevronLeft} size="md" />
            </button>
          </Tip>

          <span className="num px-1.5 text-xs text-ink-500 min-[480px]:hidden">{cur}/{pages}</span>
          <div className="hidden items-center gap-0.5 min-[480px]:flex">
            {windowOf(cur, pages).map((n, i) =>
              n === "…" ? (
                <span key={`e${i}`} className="w-5 select-none text-center text-xs text-ink-400">…</span>
              ) : (
                <button type="button" key={n} onClick={() => onPage(n)} aria-current={n === cur ? "page" : undefined} className={cn(btn, "num", n === cur && "border-brand-200 bg-brand-50 font-semibold text-brand-700 hover:bg-brand-50")}>
                  {n}
                </button>
              ),
            )}
          </div>

          <Tip label="下一页">
            <button type="button" className={btn} disabled={cur === pages} onClick={() => onPage(cur + 1)} aria-label="下一页">
              <Icon icon={ChevronRight} size="md" />
            </button>
          </Tip>
          <Tip label="末页">
            <button type="button" className={cn(btn, "hidden sm:inline-flex")} disabled={cur === pages} onClick={() => onPage(pages)} aria-label="末页">
              <Icon icon={ChevronsRight} size="md" />
            </button>
          </Tip>
        </nav>
        )}

        {pages > 10 && (
          <label className="hidden items-center gap-1 text-xs text-ink-500 2xl:flex">
            跳至
            <input
              type="number"
              min={1}
              max={pages}
              aria-label="跳转页码"
              value={jump}
              onChange={(e) => setJump(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), goJump())}
              onBlur={() => jump && goJump()}
              className="num h-8 w-14 rounded-md border border-ctl-line px-1.5 text-center text-xs focus:border-brand-600 focus:outline-none"
            />
          </label>
        )}
      </div>
    </footer>
  );
}
