import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Eye } from "lucide-react";
import { cn } from "../utils/cn";
import { Icon, IconButton, type IconType } from "./ui";

export interface Column<T> {
  key: string;
  title: string;
  width?: number;
  grow?: boolean;
  optional?: boolean;
  render: (row: T) => ReactNode;
  sort?: (a: T, b: T) => number;
  align?: "right" | "center";
  hidden?: boolean;
  locked?: boolean;
  card?: "title" | "badge";
}

export interface RowAction {
  key: string;
  icon: IconType;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  reason?: string;
  tone?: "danger";
  /** 主动作以品牌色强调，其余保持克制的中性色 */
  primary?: boolean;
}

export type SortState = { key: string; dir: "asc" | "desc" } | null;

export const HIT = 28;
export const ACTION_GAP = 6;
export const actionColWidth = (slots: number, withDetail = false) => {
  const count = slots + (withDetail ? 1 : 0);
  return count <= 0 ? 0 : Math.max(60, count * HIT + (count - 1) * ACTION_GAP + 16);
};

/** 列表行内统一图标按钮：28×28 描边小方块、14px 图标、语义色克制（主操作品牌蓝、危险操作红、其余中性） */
export function RowActionButton({ icon, label, onClick, disabled, reason, tone, primary }: Omit<RowAction, "key">) {
  return (
    <IconButton
      icon={icon}
      label={label}
      size="sm"
      iconSize="sm"
      disabled={disabled}
      reason={reason}
      onClick={onClick}
      className={cn(
        "rounded-[7px] border-line bg-white text-ink-600 shadow-[0_1px_2px_rgba(15,35,65,0.04)] hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 active:bg-brand-100 disabled:border-line disabled:bg-paper-2/50 disabled:text-ink-300 disabled:shadow-none",
        primary && !tone && "border-brand-200 bg-brand-50/80 text-brand-700 hover:border-brand-300 hover:bg-brand-100 hover:text-brand-700",
        tone === "danger" && "border-[#efd2d2] text-danger hover:border-danger-line hover:bg-danger-bg hover:text-danger disabled:border-line disabled:bg-paper-2/50 disabled:text-ink-300",
      )}
    />
  );
}

export const colMin = <T,>(c: Column<T>) => c.width ?? 120;
interface Props<T> {
  rows: T[];
  cols: Column<T>[];
  rowKey: (r: T) => string;
  sort: SortState;
  onSort: (c: Column<T>) => void;
  actions?: (r: T) => RowAction[];
  slots: number;
  withDetail: boolean;
  onOpen?: (key: string) => void;
  activeKey?: string | null;
  edge: { left: boolean; right: boolean };
  ariaLabel?: string;
}

export function DataTable<T>({ rows, cols, rowKey, sort, onSort, actions, slots, withDetail, onOpen, activeKey, edge, ariaLabel }: Props<T>) {
  const actionW = actionColWidth(slots, withDetail);
  const hasActions = actionW > 0;

  const growKeys = cols.length
    ? (cols.some((c) => c.grow) ? cols.filter((c) => c.grow) : [cols.reduce((a, b) => (colMin(b) > colMin(a) ? b : a), cols[0])]).map((c) => c.key)
    : [];
  const minWidth = cols.reduce((s, c) => s + colMin(c), 0) + actionW;
  const alignHead = (a?: Column<T>["align"]) => (a === "right" ? "justify-end text-right" : a === "center" ? "justify-center text-center" : "");
  const alignCell = (a?: Column<T>["align"]) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "");

  return (
    <table className="w-full table-fixed border-separate border-spacing-0 text-[13px]" style={{ minWidth }} aria-label={ariaLabel}>
      <colgroup>
        {cols.map((c) => <col key={c.key} style={growKeys.includes(c.key) ? undefined : { width: colMin(c) }} />)}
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
                style={sticky ? { left: 0 } : undefined}
                className={cn(
                  "sticky top-0 z-10 h-[var(--thead-h)] whitespace-nowrap border-b border-line-strong bg-thead px-3 text-left text-xs font-semibold text-ink-700",
                  i === 0 && "pl-4",
                  alignCell(c.align),
                  sticky && "left-0 z-20",
                  sticky && edge.left && "shadow-[8px_0_8px_-8px_rgba(11,31,58,0.14)]",
                )}
              >
                <div className={cn("flex items-center gap-1", alignHead(c.align))}>
                  {c.sort ? (
                    <button
                      type="button"
                      onClick={() => onSort(c)}
                      className={cn("-mx-1.5 inline-flex h-7 items-center gap-1 rounded-sm px-1.5 font-semibold transition-colors hover:bg-brand-50 hover:text-brand-700", sorted && "text-brand-700")}
                    >
                      {c.title}
                      <Icon icon={sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown} size="xs" className={sorted ? "text-brand-600" : "text-ink-400"} />
                    </button>
                  ) : c.title}
                </div>
              </th>
            );
          })}
          {hasActions && (
            <th scope="col" className={cn("sticky right-0 top-0 z-20 h-[var(--thead-h)] whitespace-nowrap border-b border-line-strong bg-thead px-2 text-center text-xs font-semibold text-ink-700", edge.right && "shadow-[-8px_0_8px_-8px_rgba(11,31,58,0.16)]")}>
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
          const rowBg = active ? "bg-[#edf3fc]" : "bg-white";
          const hoverBg = active ? "group-hover:bg-[#e6effc]" : "group-hover:bg-[#f7f9fc]";
          return (
            <tr
              key={k}
              aria-selected={active || undefined}
              onClick={() => onOpen?.(k)}
              className={cn("group transition-colors duration-100", rowBg, hoverBg, onOpen && "cursor-pointer")}
            >
              {cols.map((c, i) => (
                <td
                  key={c.key}
                  style={i === 0 ? { left: 0 } : undefined}
                  className={cn(
                    "h-[var(--row-h)] border-b border-line px-3 align-middle text-ink-800",
                    i === 0 && "sticky z-[5] bg-inherit pl-4",
                    i === 0 && active && "shadow-[inset_3px_0_0_#1f5bb5]",
                    alignCell(c.align),
                  )}
                >
                  <div className={cn("cell min-w-0 leading-5", c.align === "right" && "tnum")}>{c.render(r)}</div>
                </td>
              ))}
              {hasActions && (
                <td
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    "sticky right-0 z-[5] h-[var(--row-h)] border-b border-line bg-inherit px-2 align-middle",
                    edge.right && "shadow-[-8px_0_8px_-8px_rgba(11,31,58,0.14)]",
                  )}
                >
                  <div className="flex items-center justify-center" style={{ gap: ACTION_GAP }}>
                    {Array.from({ length: slots }, (_, i) => {
                      const a = acts[i];
                      return a ? <RowActionButton key={a.key} icon={a.icon} label={a.label} onClick={a.onClick} disabled={a.disabled} reason={a.reason} tone={a.tone} primary={a.primary} /> : <span key={`empty${i}`} className="size-7 shrink-0" aria-hidden />;
                    })}
                    {withDetail && <RowActionButton icon={Eye} label="查看详情" primary onClick={() => onOpen?.(k)} />}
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
