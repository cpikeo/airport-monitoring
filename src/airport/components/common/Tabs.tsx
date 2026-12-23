import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as RadixTabs from '@radix-ui/react-tabs';

export interface TabOption {
  value: string;
  label: string;
  count?: number;
}

interface TabsProps {
  value: string;
  onValueChange: (val: string) => void;
  options: TabOption[];
  'aria-label'?: string;
}

/**
 * 全站唯一的列表选项卡（胶囊 + 底部指示器）。
 * - 触发器占满所在行高（ListToolbar 的 56px），内部胶囊固定 34px 高，项间距固定 8px；
 * - 选中态：浅蓝底 + 蓝字 + 蓝色数量徽标，并在行底边出现 2px 短指示条（与分隔线重合）；
 * - 字重恒定 500，避免切换时宽度跳动；数量使用等宽数字；
 * - 选项过多时在自身区域内横向滚动，右缘渐隐提示，不挤压右侧操作区。
 */
export const Tabs: React.FC<TabsProps> = ({ value, onValueChange, options, ...rest }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const [fadeEnd, setFadeEnd] = useState(false);
  const measure = useCallback(() => {
    const el = listRef.current;
    if (el) setFadeEnd(el.scrollWidth - el.clientWidth - el.scrollLeft > 2);
  }, []);
  useEffect(() => {
    measure();
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, options]);

  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange} className="h-[calc(100%+1px)] min-w-0">
      <RadixTabs.List
        ref={listRef}
        onScroll={measure}
        style={fadeEnd ? { maskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)' } : undefined}
        aria-label={rest['aria-label'] ?? '列表分类'}
        className="flex h-full items-stretch gap-2 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {options.map((opt) => (
          <RadixTabs.Trigger
            key={opt.value}
            value={opt.value}
            className="group relative inline-flex h-full shrink-0 items-center whitespace-nowrap rounded-[8px] px-0.5 text-[14px] font-medium text-[#5A6578] outline-none transition-colors hover:text-[#141F33] data-[state=active]:text-[#1A5FD0] focus-visible:[&>span:first-child]:ring-2 focus-visible:[&>span:first-child]:ring-[#1A5FD0]/40 after:pointer-events-none after:absolute after:bottom-0 after:left-1/2 after:h-[2px] after:w-0 after:-translate-x-1/2 after:rounded-full after:bg-[#1A5FD0] after:transition-[width] after:duration-200 data-[state=active]:after:w-[calc(100%-28px)]"
          >
            <span className="inline-flex h-[34px] items-center gap-1.5 rounded-[10px] px-3.5 transition-colors group-hover:bg-[#F4F6FA] group-data-[state=active]:bg-[#EAF2FE]">
              <span>{opt.label}</span>
              {opt.count !== undefined ? (
                <span className="inline-flex h-[20px] min-w-[24px] items-center justify-center rounded-full bg-[#EEF2F7] px-1.5 text-[12px] font-medium leading-none tabular-nums text-[#5A6578] transition-colors group-hover:bg-[#E3E8F0] group-data-[state=active]:bg-[#D8E7FC] group-data-[state=active]:text-[#1A5FD0]">
                  {opt.count}
                </span>
              ) : null}
            </span>
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
    </RadixTabs.Root>
  );
};

/** 兼容旧引用 */
export const SegmentedTabs = Tabs;
