import React, { useMemo } from 'react';
import { AppIcon } from '../../design-system/icons';
import { AppTooltip } from './Tooltip';

export interface PaginationBarProps {
  total: number;
  page: number;
  pageSize: number;
  rangeStart: number;
  rangeEnd: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  pageSizeOptions?: number[];
  leftSlot?: React.ReactNode;
  standalone?: boolean;
  className?: string;
}

export function buildPaginationTokens(safePage: number, totalPages: number): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const tokens: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  const left = Math.max(2, safePage - 1);
  const right = Math.min(totalPages - 1, safePage + 1);

  if (left > 2) tokens.push('ellipsis-left');
  for (let p = left; p <= right; p++) {
    tokens.push(p);
  }
  if (right < totalPages - 1) tokens.push('ellipsis-right');
  tokens.push(totalPages);
  return tokens;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  total,
  page,
  pageSize,
  rangeStart,
  rangeEnd,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [8, 10, 12, 20, 50],
  leftSlot,
  standalone = false,
  className = '',
}) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const normalizedPageSizeOptions = useMemo(() => {
    const set = new Set<number>([...pageSizeOptions, pageSize]);
    return Array.from(set).sort((a, b) => a - b);
  }, [pageSizeOptions, pageSize]);

  const tokens = useMemo(() => buildPaginationTokens(safePage, totalPages), [safePage, totalPages]);

  return (
    <div
      data-testid="pagination-bar"
      className={`mt-auto shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[12px] text-[#667085] ${
        standalone
          ? 'rounded-[10px] border border-[#E6EAF0] bg-[#FAFBFD]'
          : 'border-t border-[#EDF0F4] bg-[#FAFBFD]'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3 tabular-nums">
        <span>
          显示第 <strong className="font-semibold text-[#202938]">{rangeStart}</strong>–
          <strong className="font-semibold text-[#202938]">{rangeEnd}</strong> 条，共{' '}
          <strong className="font-semibold text-[#202938]">{total}</strong> 条记录
        </span>

        <label className="inline-flex items-center gap-1.5 text-[#667085]">
          <span>每页</span>
          <select
            aria-label="每页显示条数"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-7 px-2 rounded-[6px] border border-[#DCE2EC] bg-white text-[12px] text-[#202938] hover:border-[#CBD5E1] focus:border-[#3867C9] focus:outline-none transition-colors"
          >
            {normalizedPageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} 条
              </option>
            ))}
          </select>
        </label>

        {leftSlot}
      </div>

      <div className="flex items-center gap-1">
        <AppTooltip content="第一页">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(1)}
            aria-label="第一页"
            className="h-7 w-7 rounded-[6px] border border-[#DCE2EC] bg-white text-[#202938] hover:bg-[#F4F6F8] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
          >
            <AppIcon name="chevronsLeft" size={14} />
          </button>
        </AppTooltip>

        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          aria-label="上一页"
          className="h-7 px-2.5 rounded-[6px] border border-[#DCE2EC] bg-white text-[#202938] hover:bg-[#F4F6F8] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap transition-colors"
        >
          <AppIcon name="chevronLeft" size={14} />
          <span>上一页</span>
        </button>

        {tokens.map((token) =>
          typeof token === 'number' ? (
            <button
              key={token}
              type="button"
              onClick={() => onPageChange(token)}
              aria-current={token === safePage ? 'page' : undefined}
              className={`h-7 min-w-[28px] px-2 rounded-[6px] border text-[12px] font-mono-data transition-colors ${
                token === safePage
                  ? 'border-[#3867C9] bg-[#3867C9] text-white font-semibold'
                  : 'border-[#DCE2EC] bg-white text-[#202938] hover:bg-[#F4F6F8]'
              }`}
            >
              {token}
            </button>
          ) : (
            <span
              key={token}
              aria-hidden="true"
              className="h-7 px-1.5 inline-flex items-center justify-center text-[#8A94A6] font-mono-data select-none"
            >
              ···
            </span>
          )
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          aria-label="下一页"
          className="h-7 px-2.5 rounded-[6px] border border-[#DCE2EC] bg-white text-[#202938] hover:bg-[#F4F6F8] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap transition-colors"
        >
          <span>下一页</span>
          <AppIcon name="chevronRight" size={14} />
        </button>

        <AppTooltip content="最后一页">
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(totalPages)}
            aria-label="最后一页"
            className="h-7 w-7 rounded-[6px] border border-[#DCE2EC] bg-white text-[#202938] hover:bg-[#F4F6F8] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
          >
            <AppIcon name="chevronsRight" size={14} />
          </button>
        </AppTooltip>
      </div>
    </div>
  );
};
