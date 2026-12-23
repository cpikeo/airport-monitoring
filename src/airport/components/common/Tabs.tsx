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
 * 全站唯一的列表选项卡（下划线式）。
 * - 高度由所在容器（ListToolbar 56px）决定，指示器贴合容器底边，与操作区共用同一视觉基线；
 * - 字重恒定（避免切换时宽度跳动），仅颜色与 2px 指示条表达选中态；
 * - 数量使用等宽数字；选项过多时在自身区域横向滚动，不挤压右侧操作区。
 */
export const Tabs: React.FC<TabsProps> = ({ value, onValueChange, options, ...rest }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const [fadeEnd, setFadeEnd] = useState(false);
  // 选项卡在自身区域内横向滚动时，右缘渐隐提示仍有更多选项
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
    <RadixTabs.Root value={value} onValueChange={onValueChange} className="h-full min-w-0">
      <RadixTabs.List
        ref={listRef}
        onScroll={measure}
        style={fadeEnd ? { maskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)' } : undefined}
        aria-label={rest['aria-label'] ?? '列表分类'}
        className="flex h-full items-stretch gap-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {options.map((opt) => (
          <RadixTabs.Trigger
            key={opt.value}
            value={opt.value}
            className="group relative inline-flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap text-[14px] font-medium text-[#5A6578] transition-colors hover:text-[#141F33] active:text-[#141F33] data-[state=active]:text-[#141F33] focus-visible:outline-offset-[-2px] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-t-full after:bg-transparent after:transition-colors data-[state=active]:after:bg-[#2457B8]"
          >
            <span>{opt.label}</span>
            {opt.count !== undefined ? (
              <span className="inline-flex h-[18px] min-w-[22px] items-center justify-center rounded-full bg-[#F1EFEA] px-1.5 text-[11.5px] font-medium leading-none tabular-nums text-[#5A6578] transition-colors group-hover:bg-[#EBE8E1] group-data-[state=active]:bg-[#EAF0FA] group-data-[state=active]:text-[#2457B8]">
                {opt.count}
              </span>
            ) : null}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
    </RadixTabs.Root>
  );
};

/** 兼容旧引用 */
export const SegmentedTabs = Tabs;
