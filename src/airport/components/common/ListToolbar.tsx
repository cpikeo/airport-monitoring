import React, { useState } from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';
import { ViewMode } from '../../hooks/useViewMode';
import { Button, ButtonVariant } from './Button';
import { TabOption, Tabs } from './Tabs';
import { useToast } from './ToastProvider';
import { ViewModeSwitch } from './ViewModeSwitch';

/**
 * 统一列表工具栏（全站所有列表页面唯一的「选项卡 + 操作栏 + 筛选区」）
 *
 *   ┌────────────────────────────────────────────────────────────────────────────────┐
 *   │ [全部 124] 待处理 18  处理中 27  已完成 79      [🔍 搜索…] [筛选] [▦|☰] [+ 新增] │  56px
 *   │ ▔▔▔▔▔                                                                           │
 *   ├────────────────────────────────────────────────────────────────────────────────┤
 *   │ 告警类型 [全部 ▾]  严重等级 [全部 ▾]  发生时间 [请选择 ▾]            [重置] [查询] │  自适应
 *   └────────────────────────────────────────────────────────────────────────────────┘
 *
 * 规则：
 * 1. 选项卡固定在左，操作区固定在右，同处一行、同一基线（行高 56px，控件 34px）；
 * 2. 操作区顺序固定：搜索 → 筛选 → 视图切换 → 业务操作（次要在前、主操作最右）；
 * 3. 筛选区字段统一「标签 + 控件」横向排列、控件等宽对齐，重置 / 查询固定在行尾；
 * 4. 宽度不足时：搜索框收窄、次要操作收纳为图标；<768px 整体折为两行（选项卡在上、操作在下）。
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
  /** 筛选区内容：使用 <FilterField> 排布；不传则不显示「筛选」按钮 */
  filters?: React.ReactNode;
  /** 已生效的筛选条件数量（不含选项卡与搜索） */
  activeFilterCount?: number;
  onResetFilters?: () => void;
  /** 点击「查询」：筛选条件为实时生效，该回调用于收起键盘焦点、回到列表顶部或触发额外查询 */
  onQuery?: () => void;
  /** 当前结果数量，用于「查询」后的反馈 */
  resultCount?: number;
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
  onQuery,
  resultCount,
  viewMode,
  onViewModeChange,
  actions,
  className = '',
}) => {
  const [panelOpen, setPanelOpen] = useState(true);
  const { notify } = useToast();
  const showPanel = Boolean(filters) && panelOpen;

  const handleQuery = () => {
    onQuery?.();
    notify({
      title: '已按当前条件查询',
      description: resultCount !== undefined ? `共 ${resultCount} 条匹配记录` : undefined,
      variant: 'success',
    });
  };

  return (
    <section
      className={`shrink-0 rounded-[10px] border border-[#E3E8F0] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}
    >
      <div className={`flex flex-col md:flex-row md:items-stretch md:justify-between ${showPanel ? 'border-b border-[#EBEFF5]' : ''}`}>
        {/* 左：选项卡 */}
        <div className="flex h-[56px] min-w-0 items-stretch px-3 max-md:border-b max-md:border-[#EBEFF5] md:flex-1">
          {tabs ? (
            <Tabs value={tabs.value} onValueChange={tabs.onChange} options={tabs.options} aria-label={tabs.ariaLabel} />
          ) : (
            <div className="flex items-center px-2 text-[14px] font-medium text-[#141F33] tabular-nums">{summary}</div>
          )}
        </div>

        {/* 右：搜索 · 筛选 · 视图 · 业务操作 */}
        <div className="flex shrink-0 items-center gap-2 px-4 py-[11px] max-md:flex-wrap md:h-[56px] md:py-0">
          {search ? (
            <div className="relative min-w-[140px] flex-1 md:w-[180px] md:flex-none lg:w-[220px] xl:w-[280px]">
              <AppIcon
                name="search"
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#828B9B]"
              />
              <input
                type="search"
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder ?? '请输入关键词…'}
                aria-label={search.placeholder ?? '搜索'}
                className="h-[34px] w-full rounded-[6px] border border-[#D5DCE8] bg-white pl-9 pr-8 text-[13px] text-[#141F33] transition-colors placeholder:text-[#828B9B] hover:border-[#BEC7D6] focus:border-[#1A5FD0] focus:outline-none focus:ring-2 focus:ring-[#1A5FD0]/12"
              />
              {search.value ? (
                <button
                  type="button"
                  aria-label="清除搜索"
                  onClick={() => search.onChange('')}
                  className="absolute right-1.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-[4px] text-[#828B9B] hover:bg-[#EBEFF5] hover:text-[#141F33]"
                >
                  <AppIcon name="close" size={14} />
                </button>
              ) : null}
            </div>
          ) : null}

          {filters ? (
            <Button
              variant={panelOpen ? 'secondary' : 'outline'}
              icon="filter"
              aria-expanded={panelOpen}
              aria-label="筛选"
              onClick={() => setPanelOpen((v) => !v)}
            >
              <span className="hidden lg:inline">筛选</span>
              {activeFilterCount > 0 ? (
                <span className="tabular-nums rounded-full bg-[#1A5FD0] px-1.5 text-[11px] leading-[16px] text-white">
                  {activeFilterCount}
                </span>
              ) : null}
            </Button>
          ) : null}

          {viewMode && onViewModeChange ? <ViewModeSwitch value={viewMode} onChange={onViewModeChange} /> : null}

          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      </div>

      {showPanel ? (
        <div className="anim-fade flex flex-wrap items-center gap-x-6 gap-y-3 rounded-b-[10px] bg-[#FAFBFD] px-5 py-3">
          {filters}
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" onClick={onResetFilters} disabled={!onResetFilters || activeFilterCount === 0}>
              重置
            </Button>
            <Button variant="primary" onClick={handleQuery}>
              查询
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
};

/**
 * 筛选字段：左侧标签 + 右侧等宽控件。同一筛选区内所有字段使用相同控件宽度（默认 168px），
 * 标签与控件间距 10px，使字段在行内左右对齐、跨页面一致。
 */
export const FilterField: React.FC<{
  label: string;
  /** 控件宽度，默认 168；日期范围等复合控件可加宽 */
  width?: number;
  children: React.ReactNode;
}> = ({ label, width = 168, children }) => (
  <div className="flex items-center gap-2.5">
    <span className="shrink-0 whitespace-nowrap text-[13px] text-[#5A6578]">{label}</span>
    <div style={{ width }} className="max-w-full">
      {children}
    </div>
  </div>
);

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
  <div className="flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[#EBEFF5] px-5">
    <div className="flex items-center gap-2 text-[14px] font-medium text-[#141F33]">
      <span>{title}</span>
      {count !== undefined ? (
        <span className="inline-flex h-[20px] min-w-[24px] items-center justify-center rounded-full bg-[#EEF2F7] px-1.5 text-[12px] font-medium tabular-nums text-[#5A6578]">
          {count}
        </span>
      ) : null}
    </div>
    {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
  </div>
);
