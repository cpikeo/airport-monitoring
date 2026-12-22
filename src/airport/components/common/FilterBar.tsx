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
    <div className="bg-white rounded-[8px] border border-[#E3E0D8] shrink-0">
      {topTabs ? (
        <div className="flex items-center justify-between gap-3 px-3 pt-2.5 pb-2 border-b border-[#EBE8E1]">
          <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{topTabs}</div>
          {rightActions ? <div className="flex items-center gap-2 shrink-0">{rightActions}</div> : null}
        </div>
      ) : null}
      <div className="px-3 py-2.5 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-[260px] xl:w-[300px] shrink-0">
          <AppIcon
            name="search"
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#828B9B] pointer-events-none"
          />
          <input
            type="search"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full h-[34px] pl-9 pr-3 rounded-[5px] border border-[#D6D2C8] bg-[#FAF9F6] text-[13px] text-[#141F33] placeholder:text-[#828B9B] hover:border-[#C7C2B6] focus:bg-white focus:border-[#2457B8] focus:ring-2 focus:ring-[#2457B8]/12 focus:outline-none transition-all"
          />
        </div>
        {children ? (
          <>
            <span aria-hidden="true" className="hidden sm:block h-5 w-px bg-[#E3E0D8]" />
            <div className="flex flex-wrap items-center gap-2 [&>div.relative.w-full]:w-[156px] [&>div.relative]:shrink-0">{children}</div>
          </>
        ) : null}
        {onReset ? (
          <Button variant="ghost" size="sm" icon="reset" onClick={onReset} className={topTabs || !rightActions ? 'ml-auto' : ''}>
            重置
          </Button>
        ) : null}
        {!topTabs && rightActions ? <div className="ml-auto flex items-center gap-2 shrink-0">{rightActions}</div> : null}
      </div>
    </div>
  );
};

export const FilterToolbar = FilterBar;
