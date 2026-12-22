import { Select } from './Select';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Checkbox from '@radix-ui/react-checkbox';
import * as Popover from '@radix-ui/react-popover';
import { AppIcon } from '../../design-system/icons';
import { resolveSortAndPaginate, ViewMode } from '../../hooks/useViewMode';
import { TableColumn } from './DataTable';
import { CardView } from './CardView';
import { PaginationBar } from './PaginationBar';
import { EmptyState, LoadingTableSkeleton } from './StateViews';
import { AppTooltip } from './Tooltip';

export interface DataViewProps<T> {
  viewMode: ViewMode;
  columns: TableColumn<T>[];
  renderCard: (row: T) => React.ReactNode;
  data: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  selectable?: boolean;
  selectedKeys?: string[];
  onSelectionChange?: (keys: string[]) => void;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  enableColumnConfig?: boolean;
  cardGridClassName?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  batchActions?: React.ReactNode;
}

export function DataView<T>({
  viewMode,
  columns,
  renderCard,
  data,
  rowKey,
  loading = false,
  selectable = false,
  selectedKeys = [],
  onSelectionChange,
  onRowClick,
  pageSize: initialPageSize = 20,
  enableColumnConfig = true,
  cardGridClassName,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
  onEmptyAction,
  batchActions,
}: DataViewProps<T>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [sortState, setSortState] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [hiddenKeys, setHiddenKeys] = useState<string[]>(() =>
    columns.filter((c) => c.defaultHidden).map((c) => c.key)
  );

  useEffect(() => {
    setPage(1);
  }, [data.length]);

  const scrollToContentTop = () => {
    if (typeof window === 'undefined' || !rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const topOffset = 68;
    if (rect.top < topOffset) {
      window.scrollBy({ top: rect.top - topOffset, behavior: 'smooth' });
    }
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    scrollToContentTop();
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    scrollToContentTop();
  };

  const visibleColumns = useMemo(() => {
    return columns.filter((col) => col.key === 'actions' || !hiddenKeys.includes(col.key));
  }, [columns, hiddenKeys]);

  const configurableColumns = useMemo(
    () => columns.filter((col) => col.key !== 'actions' && col.hideable !== false),
    [columns]
  );

  const sortableColumns = useMemo(
    () => columns.filter((col) => col.sortable && col.sortValue),
    [columns]
  );

  const toggleColumnVisibility = useCallback((key: string) => {
    setHiddenKeys((prev) => {
      const isHidden = prev.includes(key);
      if (isHidden) {
        return prev.filter((k) => k !== key);
      }
      const remainingVisible = visibleColumns.filter((c) => c.key !== 'actions' && c.key !== key);
      if (remainingVisible.length < 2) return prev;
      return [...prev, key];
    });
  }, [visibleColumns]);

  const activeSortGetter = useMemo(() => {
    if (!sortState) return undefined;
    return columns.find((c) => c.key === sortState.key)?.sortValue;
  }, [columns, sortState]);

  const { sortedData, pagedData, safePage, rangeStart, rangeEnd } = useMemo(
    () =>
      resolveSortAndPaginate({
        data,
        sortDir: sortState?.dir ?? null,
        sortGetter: activeSortGetter,
        page,
        pageSize,
      }),
    [data, sortState, activeSortGetter, page, pageSize]
  );

  const pageRowIds = pagedData.map(rowKey);
  const allPageSelected =
    pageRowIds.length > 0 && pageRowIds.every((id) => selectedKeys.includes(id));

  const toggleAllPage = () => {
    if (!onSelectionChange) return;
    if (allPageSelected) {
      onSelectionChange(selectedKeys.filter((k) => !pageRowIds.includes(k)));
    } else {
      onSelectionChange(Array.from(new Set([...selectedKeys, ...pageRowIds])));
    }
  };

  const toggleRow = (id: string) => {
    if (!onSelectionChange) return;
    if (selectedKeys.includes(id)) {
      onSelectionChange(selectedKeys.filter((k) => k !== id));
    } else {
      onSelectionChange([...selectedKeys, id]);
    }
  };

  const toggleSort = (key: string) => {
    setSortState((prev) => {
      if (!prev || prev.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return null;
    });
  };

  const paginationLeftSlot = useMemo(() => {
    if (viewMode === 'list' && enableColumnConfig && configurableColumns.length > 2) {
      return (
        <Popover.Root>
          <AppTooltip content="配置表格显示列">
            <Popover.Trigger asChild>
              <button
                type="button"
                aria-label="配置表格显示列"
                className="h-7 px-2 rounded-[6px] border border-[#D6D2C8] bg-white text-[#5A6578] hover:text-[#141F33] hover:border-[#C7C2B6] inline-flex items-center gap-1 transition-colors"
              >
                <AppIcon name="columns" size={14} />
                <span className="hidden sm:inline">列配置</span>
              </button>
            </Popover.Trigger>
          </AppTooltip>
          <Popover.Portal>
            <Popover.Content
              side="top"
              align="start"
              sideOffset={8}
              className="z-[90] w-[210px] rounded-[8px] border border-[#E3E0D8] bg-white p-2 shadow-[0_8px_24px_-4px_rgba(16,24,40,0.14)]"
            >
              <div className="flex items-center justify-between px-2 py-1.5 border-b border-[#EBE8E1] mb-1">
                <span className="text-[12px] font-semibold text-[#141F33]">显示列设置</span>
                {hiddenKeys.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setHiddenKeys([])}
                    className="text-[11px] text-[#2457B8] hover:underline"
                  >
                    恢复默认
                  </button>
                ) : null}
              </div>
              <div className="space-y-0.5 max-h-[220px] overflow-y-auto">
                {configurableColumns.map((col) => {
                  const visible = !hiddenKeys.includes(col.key);
                  return (
                    <label
                      key={col.key}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-[5px] text-[12px] text-[#141F33] hover:bg-[#F3F2EE] cursor-pointer"
                    >
                      <Checkbox.Root
                        checked={visible}
                        onCheckedChange={() => toggleColumnVisibility(col.key)}
                        className="w-3.5 h-3.5 rounded-[3px] border border-[#C7C2B6] bg-white flex items-center justify-center data-[state=checked]:bg-[#2457B8] data-[state=checked]:border-[#2457B8] text-white shrink-0"
                      >
                        <Checkbox.Indicator>
                          <AppIcon name="check" size={14} />
                        </Checkbox.Indicator>
                      </Checkbox.Root>
                      <span className="truncate">{col.title}</span>
                    </label>
                  );
                })}
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      );
    }

    if (viewMode === 'card' && sortableColumns.length > 0) {
      return (
        <div className="inline-flex items-center gap-1.5 text-[#5A6578]">
          <span>排序</span>
          <Select
            size="sm"
            className="w-[168px]"
            aria-label="卡片排序字段"
            value={sortState ? `${sortState.key}:${sortState.dir}` : 'default'}
            options={[
              { value: 'default', label: '默认顺序' },
              ...sortableColumns.flatMap((col) => [
                { value: `${col.key}:desc`, label: `${col.title} 降序` },
                { value: `${col.key}:asc`, label: `${col.title} 升序` },
              ]),
            ]}
            onChange={(v) => {
              if (v === 'default') {
                setSortState(null);
              } else {
                const [key, dir] = v.split(':') as [string, 'asc' | 'desc'];
                setSortState({ key, dir });
              }
              setPage(1);
            }}
          />
        </div>
      );
    }

    return null;
  }, [
    viewMode,
    enableColumnConfig,
    configurableColumns,
    hiddenKeys,
    sortableColumns,
    sortState,
    toggleColumnVisibility,
  ]);

  if (loading) {
    return (
      <div
        ref={rootRef}
        data-dataview
        className="flex-1 flex flex-col bg-white rounded-[8px] border border-[#E3E0D8] overflow-hidden min-h-0"
      >
        <div className="flex-1 min-h-0 overflow-hidden">
          <LoadingTableSkeleton rows={6} cols={visibleColumns.length} />
        </div>
        <PaginationBar
          total={0}
          page={1}
          pageSize={pageSize}
          rangeStart={0}
          rangeEnd={0}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          leftSlot={paginationLeftSlot}
        />
      </div>
    );
  }

  if (sortedData.length === 0) {
    return (
      <div
        ref={rootRef}
        data-dataview
        className="flex-1 flex flex-col bg-white rounded-[8px] border border-[#E3E0D8] overflow-hidden min-h-0"
      >
        <div className="flex-1 flex items-center justify-center">
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={emptyActionLabel}
            onAction={onEmptyAction}
          />
        </div>
        <PaginationBar
          total={0}
          page={1}
          pageSize={pageSize}
          rangeStart={0}
          rangeEnd={0}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          leftSlot={paginationLeftSlot}
        />
      </div>
    );
  }

  if (viewMode === 'card') {
    return (
      <div ref={rootRef} data-dataview className="flex-1 flex flex-col gap-3 min-h-0">
        <div className="flex-1 min-h-0 overflow-y-auto -mr-1 pr-1">
          <CardView
            items={pagedData}
            rowKey={rowKey}
            renderCard={renderCard}
            gridClassName={cardGridClassName}
          />
        </div>
        <PaginationBar
          standalone
          total={sortedData.length}
          page={safePage}
          pageSize={pageSize}
          rangeStart={rangeStart}
          rangeEnd={rangeEnd}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          leftSlot={paginationLeftSlot}
        />
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      data-dataview
      className="flex-1 flex flex-col bg-white rounded-[8px] border border-[#E3E0D8] overflow-hidden min-h-0"
    >
      {selectable && selectedKeys.length > 0 && batchActions ? (
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#EAF0FA] border-b border-[#C9D9F1] text-[13px] shrink-0">
          <span className="font-medium text-[#141F33]">
            已选择 <span className="font-mono-data text-[#2457B8]">{selectedKeys.length}</span> 项
          </span>
          <div className="flex items-center gap-2">{batchActions}</div>
        </div>
      ) : null}

      <div className="data-scroll flex-1 min-h-0 overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="text-[12px] font-semibold text-[#5A6578]">
              {selectable ? (
                <th className="w-10 pl-4 pr-0 py-2.5">
                  <Checkbox.Root
                    checked={allPageSelected}
                    onCheckedChange={toggleAllPage}
                    aria-label="全选当前页"
                    className="w-4 h-4 rounded-[4px] border border-[#C7C2B6] bg-white flex items-center justify-center data-[state=checked]:bg-[#2457B8] data-[state=checked]:border-[#2457B8] text-white"
                  >
                    <Checkbox.Indicator>
                      <AppIcon name="check" size={14} />
                    </Checkbox.Indicator>
                  </Checkbox.Root>
                </th>
              ) : null}
              {visibleColumns.map((col) => {
                const alignCls =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left';
                return (
                  <th
                    key={col.key}
                    style={{ width: col.width }}
                    className={`px-4 h-[38px] whitespace-nowrap tracking-[0.01em] ${alignCls} ${col.key === 'actions' || col.title === '操作' ? 'sticky right-0 bg-inherit shadow-[-6px_0_6px_-6px_rgba(16,24,40,0.14)]' : ''}`}
                  >
                    {col.sortable && col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`inline-flex items-center gap-1 hover:text-[#141F33] transition-colors ${
                          sortState?.key === col.key ? 'text-[#2457B8]' : ''
                        }`}
                      >
                        <span>{col.title}</span>
                        <AppIcon
                          name="sort"
                          size={14}
                          className={
                            sortState?.key === col.key ? 'text-[#2457B8]' : 'text-[#828B9B]'
                          }
                        />
                      </button>
                    ) : (
                      col.title
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBE8E1] text-[13px] text-[#141F33]">
            {pagedData.map((row) => {
              const id = rowKey(row);
              const isChecked = selectedKeys.includes(id);
              return (
                <tr
                  key={id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`bg-white transition-colors duration-100 ${
                    onRowClick ? 'cursor-pointer hover:bg-[#F5F8FD]' : 'hover:bg-[#FAF9F6]'
                  } ${isChecked ? 'bg-[#EAF0FA]/60' : ''}`}
                >
                  {selectable ? (
                    <td className="w-10 pl-4 pr-0 py-[11px]" onClick={(e) => e.stopPropagation()}>
                      <Checkbox.Root
                        checked={isChecked}
                        onCheckedChange={() => toggleRow(id)}
                        aria-label={`选择行 ${id}`}
                        className="w-4 h-4 rounded-[4px] border border-[#C7C2B6] bg-white flex items-center justify-center data-[state=checked]:bg-[#2457B8] data-[state=checked]:border-[#2457B8] text-white"
                      >
                        <Checkbox.Indicator>
                          <AppIcon name="check" size={14} />
                        </Checkbox.Indicator>
                      </Checkbox.Root>
                    </td>
                  ) : null}
                  {visibleColumns.map((col) => {
                    const alignCls =
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left';
                    return (
                      <td
                        key={col.key}
                        style={{ width: col.width }}
                        className={`px-4 py-[11px] align-middle ${alignCls} ${col.key === 'actions' || col.title === '操作' ? 'sticky right-0 bg-inherit shadow-[-6px_0_6px_-6px_rgba(16,24,40,0.14)]' : ''}`}
                      >
                        {col.render(row)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <PaginationBar
        total={sortedData.length}
        page={safePage}
        pageSize={pageSize}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        leftSlot={paginationLeftSlot}
      />
    </div>
  );
}
