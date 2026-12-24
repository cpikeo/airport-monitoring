"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import type { ReactNode } from "react";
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
  /** left-aligned slot, e.g. column configuration */
  leading?: ReactNode;
}

/** Page window: always at most 7 slots so the control width never jumps. */
function windowOf(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "…", pages];
  if (page >= pages - 3) return [1, "…", pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, "…", page - 1, page, page + 1, "…", pages];
}

const btn =
  "inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md border border-transparent px-1.5 text-[13px] text-ink-700 transition-colors hover:bg-wash disabled:pointer-events-none disabled:text-ink-200";

/**
 * Pinned list footer. Fixed 48px height, never wraps, sits flush on the list
 * surface (hairline top border only) so it cannot jump when content changes.
 */
export function Pagination({ page, pageSize, total, unit = "条记录", onPage, onPageSize, leading }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(page, pages);
  const from = total ? (cur - 1) * pageSize + 1 : 0;
  const to = Math.min(total, cur * pageSize);

  return (
    <footer className="flex h-[var(--pager-h)] shrink-0 items-center justify-between gap-4 border-t border-line bg-white px-3">
      <div className="flex min-w-0 items-center gap-3 text-xs text-ink-500">
        {leading}
        <span className="whitespace-nowrap">
          第 <b className="num font-semibold text-ink-900">{from}–{to}</b> 条，共{" "}
          <b className="num font-semibold text-ink-900">{total}</b> {unit}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <label className="hidden items-center gap-2 text-xs text-ink-500 md:flex">
          每页
          <Select
            aria-label="每页条数"
            className="w-[88px]"
            value={String(pageSize)}
            onChange={(v) => onPageSize(Number(v))}
            options={PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} 条` }))}
          />
        </label>

        <nav aria-label="分页" className="flex items-center gap-0.5">
          <Tip label="首页">
            <button className={btn} disabled={cur === 1} onClick={() => onPage(1)} aria-label="首页">
              <Icon icon={ChevronsLeft} size="md" />
            </button>
          </Tip>
          <Tip label="上一页">
            <button className={btn} disabled={cur === 1} onClick={() => onPage(cur - 1)} aria-label="上一页">
              <Icon icon={ChevronLeft} size="md" />
            </button>
          </Tip>

          {windowOf(cur, pages).map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="w-6 select-none text-center text-ink-300">
                …
              </span>
            ) : (
              <button
                key={n}
                onClick={() => onPage(n)}
                aria-current={n === cur ? "page" : undefined}
                className={cn(
                  btn,
                  "num",
                  n === cur && "border-brand-200 bg-brand-50 font-semibold text-brand-700 hover:bg-brand-50",
                )}
              >
                {n}
              </button>
            ),
          )}

          <Tip label="下一页">
            <button className={btn} disabled={cur === pages} onClick={() => onPage(cur + 1)} aria-label="下一页">
              <Icon icon={ChevronRight} size="md" />
            </button>
          </Tip>
          <Tip label="末页">
            <button className={btn} disabled={cur === pages} onClick={() => onPage(pages)} aria-label="末页">
              <Icon icon={ChevronsRight} size="md" />
            </button>
          </Tip>
        </nav>
      </div>
    </footer>
  );
}
