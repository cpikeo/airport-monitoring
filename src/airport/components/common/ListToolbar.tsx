import React, { useState } from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';
import { ViewMode } from '../../hooks/useViewMode';
import { Button, ButtonVariant } from './Button';
import { TabOption, Tabs } from './Tabs';
import { ViewModeSwitch } from './ViewModeSwitch';

/**
 * 统一列表工具栏（全站所有列表页面唯一的「选项卡 + 操作区」布局）
 *
 *   ┌──────────────────────────────────────────────────────────────────────────┐
 *   │ 全部 12 │ 待处理 3 │ 处理中 2 │ 已完成 7        [搜索] [筛选] [视图] │ [导出] [+ 新增] │
 *   ├──────────────────────────────────────────────────────────────────────────┤
 *   │ （按需）筛选条件：下拉选择器 …                                      重置 │
 *   └──────────────────────────────────────────────────────────────────────────┘
 *
 * 规则：
 * 1. 选项卡固定在左，操作区固定在右，二者同处一行、同一基线（行高 56px，控件 34px）；
 * 2. 操作区顺序固定：搜索 → 筛选 → 视图切换 → 业务操作（次要在前、主操作最右）；
 * 3. 宽度不足时：搜索框收窄、次要操作收纳为图标；<768px 才整体折为两行（选项卡在上、操作在下）；
 * 4. 筛选条件收纳在同一卡片的筛选面板中，存在生效条件时自动展开并显示数量。
 */

export interface ListToolbarTabs {
  value: string;
  onChange: (value: string) => void;
  options: TabOption[];
  ariaLabel?: string;
}

export interface ListToolbarProps {
  tabs?: ListToolbarTabs;
  /** 无选项卡时左侧展示的摘要文字 */
  summary?: React.ReactNode;
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
  };
  /** 筛选面板内容（下拉选择器等）；不传则不显示「筛选」按钮 */
  filters?: React.ReactNode;
  /** 已生效的筛选条件数量（不含选项卡与搜索） */
  activeFilterCount?: number;
  onResetFilters?: () => void;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  /** 业务操作：次要操作在前，主操作最右 */
  actions?: React.ReactNode;
  className?: string;
}

export const ListToolbar: React.FC<ListToolbarProps> = ({
  tabs,
  summary,
  search,
  filters,
  activeFilterCount = 0,
  onResetFilters,
  viewMode,
  onViewModeChange,
  actions,
  className = '',
}) => {
  const [panelOpen, setPanelOpen] = useState(activeFilterCount > 0);
  const showPanel = Boolean(filters) && panelOpen;

  return (
    <div className={`shrink-0 rounded-[8px] border border-[#E3E0D8] bg-white ${className}`}>
      <div className="flex flex-col md:flex-row md:items-stretch md:justify-between">
        {/* 左：选项卡 */}
        <div className="flex h-[56px] min-w-0 items-stretch px-5 max-md:border-b max-md:border-[#EBE8E1] md:flex-1">
          {tabs ? (
            <Tabs value={tabs.value} onValueChange={tabs.onChange} options={tabs.options} aria-label={tabs.ariaLabel} />
          ) : (
            <div className="flex items-center text-[13px] font-medium text-[#141F33] tabular-nums">{summary}</div>
          )}
        </div>

        {/* 右：搜索 · 筛选 · 视图 · 业务操作 */}
        <div className="flex shrink-0 items-center gap-2 px-4 py-[10px] max-md:flex-wrap md:h-[56px] md:py-0">
          {search ? (
            <div className="relative min-w-[140px] flex-1 md:w-[156px] md:flex-none lg:w-[200px] xl:w-[260px]">
              <AppIcon
                name="search"
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#828B9B]"
              />
              <input
                type="search"
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder ?? '搜索…'}
                aria-label={search.placeholder ?? '搜索'}
                className="h-[34px] w-full rounded-[5px] border border-[#D6D2C8] bg-[#FAF9F6] pl-9 pr-8 text-[13px] text-[#141F33] transition-colors placeholder:text-[#828B9B] hover:border-[#C7C2B6] focus:border-[#2457B8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2457B8]/12"
              />
              {search.value ? (
                <button
                  type="button"
                  aria-label="清除搜索"
                  onClick={() => search.onChange('')}
                  className="absolute right-1.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-[4px] text-[#828B9B] hover:bg-[#EBE8E1] hover:text-[#141F33]"
                >
                  <AppIcon name="close" size={14} />
                </button>
              ) : null}
            </div>
          ) : null}

          {filters ? (
            <Button
              variant={panelOpen || activeFilterCount > 0 ? 'secondary' : 'outline'}
              icon="filter"
              aria-expanded={panelOpen}
              aria-label="筛选"
              onClick={() => setPanelOpen((v) => !v)}
            >
              <span className="hidden lg:inline">筛选</span>
              {activeFilterCount > 0 ? (
                <span className="tabular-nums rounded-full bg-[#2457B8] px-1.5 text-[11px] leading-[16px] text-white">
                  {activeFilterCount}
                </span>
              ) : null}
            </Button>
          ) : null}

          {viewMode && onViewModeChange ? <ViewModeSwitch value={viewMode} onChange={onViewModeChange} /> : null}

          {actions ? (
            <>
              {search || filters || viewMode ? <span aria-hidden className="mx-0.5 hidden h-4 w-px bg-[#E3E0D8] sm:block" /> : null}
              <div className="flex items-center gap-2">{actions}</div>
            </>
          ) : null}
        </div>
      </div>

      {showPanel ? (
        <div className="anim-fade flex flex-wrap items-center gap-2.5 rounded-b-[8px] border-t border-[#EBE8E1] bg-[#FAF9F6] px-5 py-3">
          {filters}
          {onResetFilters && activeFilterCount > 0 ? (
            <Button variant="ghost" size="sm" icon="reset" onClick={onResetFilters}>
              重置
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

interface ToolbarActionProps {
  label: string;
  icon?: AppIconName;
  onClick?: () => void;
  /** primary 为页面主操作（每页至多一个，置于最右） */
  variant?: Extract<ButtonVariant, 'primary' | 'outline'>;
  disabled?: boolean;
  /** 禁用原因（权限不足等），作为悬浮说明 */
  disabledReason?: string;
  loading?: boolean;
}

/**
 * 工具栏业务操作按钮：主操作始终显示文字（≥640px），次要操作在 <1280px 收纳为图标，避免挤压选项卡。
 */
export const ToolbarAction: React.FC<ToolbarActionProps> = ({
  label,
  icon,
  onClick,
  variant = 'outline',
  disabled,
  disabledReason,
  loading,
}) => {
  const primary = variant === 'primary';
  return (
    <Button
      variant={variant}
      icon={icon}
      onClick={onClick}
      disabled={disabled}
      loading={loading}
      aria-label={label}
      title={disabled && disabledReason ? disabledReason : primary ? undefined : label}
    >
      <span className={primary ? 'max-sm:hidden' : 'hidden xl:inline'}>{label}</span>
    </Button>
  );
};

/**
 * 主从布局（角色、部门等）的列表面板标题栏：与 ListToolbar 同为 56px 行高，
 * 左侧为列表名称与数量，右侧为该列表的业务操作，保证新建入口位置全站一致。
 */
export const PanelToolbar: React.FC<{ title: string; count?: number; actions?: React.ReactNode }> = ({
  title,
  count,
  actions,
}) => (
  <div className="flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[#EBE8E1] px-5">
    <div className="flex items-baseline gap-1.5 text-[13px] font-medium text-[#141F33]">
      <span>{title}</span>
      {count !== undefined ? <span className="tabular-nums text-[12px] font-normal text-[#828B9B]">{count}</span> : null}
    </div>
    {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
  </div>
);
