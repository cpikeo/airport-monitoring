import React, { useState } from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';
import { ViewMode } from '../../hooks/useViewMode';
import { Button, ButtonVariant } from './Button';
import { AppTooltip } from './Tooltip';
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
      className={`shrink-0 rounded-[8px] border border-[#E3E8F0] bg-white ${className}`}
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
        <div className="anim-fade flex flex-col gap-3 rounded-b-[8px] bg-[#FAFBFD] px-5 py-3.5 md:flex-row md:items-end md:gap-6">
          {/* 字段区：统一网格，标签列等宽、控件列等宽，跨行左右对齐 */}
          <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(244px,1fr))] gap-x-6 gap-y-3">
            {filters}
          </div>
          {/* 操作区：固定在行尾，与最后一行字段共用同一基线 */}
          <div className="flex shrink-0 items-center gap-2 md:justify-end">
            <Button variant="outline" icon="reset" onClick={onResetFilters} disabled={!onResetFilters || activeFilterCount === 0}>
              重置
            </Button>
            <Button variant="primary" icon="search" onClick={handleQuery}>
              查询
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
};

/**
 * 筛选字段：固定宽度的标签列（64px）+ 自适应控件列。
 * 同一筛选区内所有字段落在同一网格，标签左对齐、控件左右边缘对齐；
 * 日期范围等复合控件通过 wide（或传入大于 200 的 width，兼容旧用法）横跨两列。
 */
export const FilterField: React.FC<{
  label: string;
  /** 兼容旧用法：>200 视为复合控件，横跨两列 */
  width?: number;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ label, width, wide, children }) => {
  const span = wide || (width !== undefined && width > 200);
  return (
    <div className={`grid min-w-0 grid-cols-[64px_minmax(0,1fr)] items-center gap-x-2 ${span ? 'md:col-span-2' : ''}`}>
      <span className="whitespace-nowrap text-[13px] text-[#5A6578]">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
};

/** 筛选区内的布尔条件（如「仅看未闭环」）：与字段同高同网格，复选框与标签列对齐 */
export const FilterToggle: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({
  label,
  checked,
  onChange,
}) => (
  <label className="inline-flex h-[34px] cursor-pointer select-none items-center gap-2 text-[13px] text-[#5A6578] hover:text-[#141F33]">
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 rounded-[4px] accent-[#1A5FD0]"
    />
    {label}
  </label>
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
 * 工具栏业务操作按钮：
 * - 主操作（primary）：图标 + 文字，每页至多一个，固定在最右；
 * - 次要操作：始终为 34×34 图标按钮 + 悬浮说明，不挤压选项卡与搜索框，所有页面表现一致。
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
  const tip = disabled && disabledReason ? disabledReason : label;
  if (primary) {
    return (
      <AppTooltip content={disabled && disabledReason ? disabledReason : ''}>
        <Button variant="primary" icon={icon} onClick={onClick} disabled={disabled} loading={loading} aria-label={label}>
          <span className="max-sm:hidden">{label}</span>
        </Button>
      </AppTooltip>
    );
  }
  return (
    <AppTooltip content={tip}>
      <Button
        variant="outline"
        icon={icon}
        onClick={onClick}
        disabled={disabled}
        loading={loading}
        aria-label={label}
        className="!w-[34px] !px-0"
      />
    </AppTooltip>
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
