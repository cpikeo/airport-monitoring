import React from 'react';
import { AppIcon } from '../../design-system/icons';
import { Button } from './Button';

interface FilterBarProps {
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  /** 重置：始终位于筛选行最右侧；不传则不显示 */
  onReset?: () => void;
  /** 列表分类 Tab：位于工具栏第一行左侧 */
  tabs?: React.ReactNode;
  /** 兼容旧属性名 */
  topTabs?: React.ReactNode;
  /** 第一行右侧：视图切换器等（全站固定位置） */
  rightActions?: React.ReactNode;
  /** 第二行：下拉筛选器 */
  children?: React.ReactNode;
  /** 展开的高级筛选区（位于同一张工具栏卡片内） */
  extra?: React.ReactNode;
  /** 仅显示 Tab 行（例如统计视图下不需要搜索与筛选） */
  tabsOnly?: boolean;
}

/**
 * 全站统一列表工具栏骨架（所有列表页必须使用）：
 *   第 1 行  Tab 分类（左） ………………………… 视图切换（右）
 *   第 2 行  搜索（固定宽度） │ 筛选器… ………………… 重置（右）
 *   高级筛选（可选，同卡片内展开）
 * 高度、间距、分隔线、对齐方式在此处唯一定义。
 */
export const FilterBar: React.FC<FilterBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = '搜索编号、名称或关键词...',
  onReset,
  tabs,
  topTabs,
  rightActions,
  children,
  extra,
  tabsOnly = false,
}) => {
  const tabNode = tabs ?? topTabs;
  return (
    <div className="shrink-0 rounded-[8px] border border-[#E3E0D8] bg-white">
      {tabNode ? (
        <div className={`flex h-[41px] items-stretch justify-between gap-4 px-4 ${tabsOnly ? '' : 'border-b border-[#EBE8E1]'}`}>
          <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{tabNode}</div>
          {rightActions ? <div className="flex shrink-0 items-center gap-2">{rightActions}</div> : null}
        </div>
      ) : null}
      {tabsOnly ? null : (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
          <div className="relative w-full shrink-0 sm:w-[280px] xl:w-[320px]">
            <AppIcon
              name="search"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#828B9B]"
            />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-[34px] w-full rounded-[5px] border border-[#D6D2C8] bg-white pl-9 pr-8 text-[13px] text-[#141F33] transition-[border-color,box-shadow] placeholder:text-[#828B9B] hover:border-[#B8B3A5] focus:border-[#2457B8] focus:outline-none focus:ring-2 focus:ring-[#2457B8]/12"
            />
            {searchValue ? (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[4px] p-0.5 text-[#828B9B] transition-colors hover:bg-[#EBE8E1] hover:text-[#141F33] focus-visible:outline-2 focus-visible:outline-[#2457B8]"
              >
                <AppIcon name="close" size={14} />
              </button>
            ) : null}
          </div>
          {children ? (
            <>
              <span aria-hidden="true" className="hidden h-5 w-px bg-[#E3E0D8] sm:block" />
              <div className="flex flex-wrap items-center gap-2 [&>div.relative.w-full]:w-[168px] [&>div.relative]:shrink-0">{children}</div>
            </>
          ) : null}
          {!tabNode && rightActions ? <div className="ml-auto flex shrink-0 items-center gap-2">{rightActions}</div> : null}
          {onReset ? (
            <Button variant="ghost" size="md" icon="reset" onClick={onReset} className={tabNode || !rightActions ? 'ml-auto' : ''}>
              重置
            </Button>
          ) : null}
        </div>
      )}
      {!tabsOnly && extra ? <div className="border-t border-[#EBE8E1] px-4 py-3 anim-fade">{extra}</div> : null}
    </div>
  );
};

export const FilterToolbar = FilterBar;
