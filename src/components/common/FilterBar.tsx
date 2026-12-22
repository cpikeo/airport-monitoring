import React from 'react';
import { AppIcon } from '../../design-system/icons';
import { Button } from './Button';

interface FilterBarProps {
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  onReset?: () => void;
  topTabs?: React.ReactNode;
  children?: React.ReactNode;
  rightActions?: React.ReactNode;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = '搜索编号、名称或关键词...',
  onReset,
  topTabs,
  children,
  rightActions,
}) => {
  return (
    <div className="bg-white rounded-[10px] border border-[#E6EAF0]">
      {topTabs ? (
        <div className="px-4 py-2 border-b border-[#EDF0F4] bg-[#FAFBFD] rounded-t-[10px] flex flex-wrap items-center justify-between gap-2">
          {topTabs}
        </div>
      ) : null}
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative w-full sm:w-[270px] lg:w-[300px] xl:w-[340px]">
            <AppIcon
              name="search"
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8A94A6] pointer-events-none"
            />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full h-[34px] pl-9 pr-3 rounded-[6px] border border-[#DCE2EC] bg-[#FAFBFD] text-[13px] text-[#202938] placeholder:text-[#8A94A6] hover:border-[#CBD5E1] focus:bg-white focus:border-[#3867C9] focus:ring-2 focus:ring-[#3867C9]/12 focus:outline-none transition-all"
            />
          </div>
          {children}
          {onReset ? (
            <Button variant="ghost" size="sm" icon="reset" onClick={onReset}>
              重置筛选
            </Button>
          ) : null}
        </div>
        {rightActions ? (
          <div className="flex items-center gap-2 shrink-0">{rightActions}</div>
        ) : null}
      </div>
    </div>
  );
};

export const FilterToolbar = FilterBar;
