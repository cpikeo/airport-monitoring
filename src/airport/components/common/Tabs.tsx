import React from 'react';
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
 * - 高度由所在容器（ListToolbar 48px）决定，指示器贴合容器底边，与操作区共用同一视觉基线；
 * - 字重恒定（避免切换时宽度跳动），仅颜色与 2px 指示条表达选中态；
 * - 数量使用等宽数字；选项过多时在自身区域横向滚动，不挤压右侧操作区。
 */
export const Tabs: React.FC<TabsProps> = ({ value, onValueChange, options, ...rest }) => {
  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange} className="h-full min-w-0">
      <RadixTabs.List
        aria-label={rest['aria-label'] ?? '列表分类'}
        className="flex h-full items-stretch gap-5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {options.map((opt) => (
          <RadixTabs.Trigger
            key={opt.value}
            value={opt.value}
            className="group relative inline-flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-[#5A6578] transition-colors hover:text-[#141F33] data-[state=active]:text-[#141F33] focus-visible:outline-offset-[-2px] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-transparent after:transition-colors data-[state=active]:after:bg-[#2457B8]"
          >
            <span>{opt.label}</span>
            {opt.count !== undefined ? (
              <span className="tabular-nums text-[12px] font-normal text-[#828B9B] group-data-[state=active]:text-[#2457B8]">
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
