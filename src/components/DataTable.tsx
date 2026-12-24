"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Eye } from "lucide-react";
import { cn } from "../utils/cn";
import { Icon, IconButton, type IconType } from "./ui";

/* ------------------------------ Types ------------------------------ */
export interface Column<T> {
  key: string;
  title: string;
  /** minimum width (px). Non-growing columns keep exactly this width. */
  width?: number;
  /** takes the leftover space. If no column grows, the widest one does. */
  grow?: boolean;
  /** lowest-priority field: auto-collapsed (right → left) before a horizontal scrollbar is ever shown */
  optional?: boolean;
  render: (row: T) => ReactNode;
  sort?: (a: T, b: T) => number;
  align?: "right" | "center";
  /** hidden until enabled in 列配置 */
  hidden?: boolean;
  /** cannot be hidden from 列配置 */
  locked?: boolean;
  card?: "title" | "badge";
}

export interface RowAction {
  key: string;
  icon: IconType;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  /** tooltip explanation when disabled */
  reason?: string;
  tone?: "danger";
}

export type SortState = { key: string; dir: "asc" | "desc" } | null;

/* Row action column geometry: n × 32px hit areas, 12px apart, 8px inset. */
export const HIT = 32;
export const ACTION_GAP = 12;
export const actionColWidth = (slots: number) =>
  slots <= 0 ? 0 : Math.max(72, slots * HIT + (slots - 1) * ACTION_GAP + 16);
export const colMin = <T,>(c: Column<T>) => c.width ?? 120;

interface Props<T> {
  rows: T[];
  cols: Column<T>[];
  rowKey: (r: T) => string;
  sort: SortState;
  onSort: (c: Column<T>) => void;
  actions?: (r: T) => RowAction[];
  /** number of action slots reserved (stable across rows) */
  slots: number;
  /** add the universal 查看详情 slot */
  withDetail: boolean;
  onOpen?: (key: string) => void;
  activeKey?: string | null;
  edge: { left: boolean; right: boolean };
}

/* ------------------------------ Table ------------------------------ */
export function DataTable<T>({
  rows,
  cols,
  rowKey,
  sort,
  onSort,
  actions,
  slots,
  withDetail,
  onOpen,
  activeKey,
  edge,
}: Props<T>) {
  const total = slots + (withDetail ? 1 : 0);
  const actionW = actionColWidth(total);
  const hasActions = total > 0;

  const growKeys = cols.some((c) => c.grow)
    ? cols.filter((c) => c.grow).map((c) => c.key)
    : [cols.reduce((a, b) => (colMin(b) > colMin(a) ? b : a), cols[0]).key];

  const minWidth = cols.reduce((s, c) => s + colMin(c), 0) + actionW;

  const just = (a?: Column<T>["align"]) => (a === "right" ? "justify-end text-right" : a === "center" ? "justify-center text-center" : "");

  return (
    <table className="w-full table-fixed border-separate border-spacing-0 text-[13px]" style={{ minWidth }}>
      <colgroup>
        {cols.map((c) => (
          <col key={c.key} style={growKeys.includes(c.key) ? undefined : { width: colMin(c) }} />
        ))}
        {hasActions && <col style={{ width: actionW }} />}
      </colgroup>

      <thead>
        <tr>
          {cols.map((c, i) => {
            const sorted = sort?.key === c.key ? sort.dir : null;
            const sticky = i === 0;
            return (
              <th
                key={c.key}
                scope="col"
                aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined}
                className={cn(
                  "sticky top-0 h-[var(--thead-h)] whitespace-nowrap border-b border-line bg-thead px-3 text-left text-[13px] font-semibold text-ink-700",
                  i === 0 && "pl-4",
                  sticky ? "left-0 z-20" : "z-10",
                  sticky && edge.left && "shadow-[8px_0_8px_-8px_rgba(11,31,58,0.14)]",
                )}
              >
                <div className={cn("flex items-center gap-1", just(c.align))}>
                  {c.sort ? (
                    <button
                      onClick={() => onSort(c)}
                      className={cn(
                        "-mx-1.5 inline-flex h-7 items-center gap-1 rounded-sm px-1.5 font-semibold transition-colors hover:bg-black/[0.04] hover:text-ink-900",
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
                </div>
              </th>
            );
          })}
          {hasActions && (
            <th
              scope="col"
              className={cn(
                "sticky right-0 top-0 z-20 h-[var(--thead-h)] whitespace-nowrap border-b border-line bg-thead px-2 text-center text-[13px] font-semibold text-ink-700",
                edge.right && "shadow-[-8px_0_8px_-8px_rgba(11,31,58,0.14)]",
              )}
            >
              操作
            </th>
          )}
        </tr>
      </thead>

      <tbody>
        {rows.map((r) => {
          const k = rowKey(r);
          const active = activeKey === k;
          const acts = actions?.(r) ?? [];
          const stickyBg = active ? "bg-[#f3f6fb]" : "bg-white group-hover:bg-paper-2";
          return (
            <tr
              key={k}
              aria-selected={active || undefined}
              onClick={() => onOpen?.(k)}
              className={cn(
                "group transition-colors hover:bg-paper-2",
                active && "bg-[#f3f6fb]",
                onOpen && "cursor-pointer",
              )}
            >
              {cols.map((c, i) => (
                <td
                  key={c.key}
                  className={cn(
                    "h-[var(--row-h)] border-b border-line px-3 align-middle",
                    i === 0 && "pl-4",
                    i === 0 && cn("sticky left-0 z-[5]", stickyBg, edge.left && "shadow-[8px_0_8px_-8px_rgba(11,31,58,0.14)]"),
                    c.align === "right" && "text-right",
                    c.align === "center" && "text-center",
                  )}
                >
                  <div className="cell min-w-0 truncate leading-5">{c.render(r)}</div>
                </td>
              ))}

              {hasActions && (
                <td
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    "sticky right-0 z-[5] h-[var(--row-h)] border-b border-line px-2 align-middle",
                    stickyBg,
                    edge.right && "shadow-[-8px_0_8px_-8px_rgba(11,31,58,0.14)]",
                  )}
                >
                  <div className="flex items-center justify-center" style={{ gap: ACTION_GAP }}>
                    {Array.from({ length: slots }, (_, i) => {
                      const a = acts[i];
                      return a ? (
                        <IconButton
                          key={a.key}
                          icon={a.icon}
                          label={a.label}
                          tone={a.tone}
                          disabled={a.disabled}
                          reason={a.reason}
                          onClick={a.onClick}
                        />
                      ) : (
                        <span key={`empty${i}`} className="size-8 shrink-0" aria-hidden />
                      );
                    })}
                    {withDetail && <IconButton icon={Eye} label="查看详情" onClick={() => onOpen?.(k)} />}
                  </div>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
