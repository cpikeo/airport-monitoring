import React from 'react';
import * as RadixTabs from '@radix-ui/react-tabs';

export interface TabOption {
  value: string;
  label: string;
  count?: number;
  disabled?: boolean;
}

interface TabsProps {
  value: string;
  onValueChange: (val: string) => void;
  options: TabOption[];
  /** 无障碍名称，默认“列表分类” */
  ariaLabel?: string;
  children?: React.ReactNode;
}

/**
 * 全站唯一的 Tab 组件（线性）：
 * - 高度 40px，字号 13px；未选中 Medium / 选中 Semibold
 * - 选中态仅使用 2px 底部指示线 + 深色文字，无背景、无胶囊、无卡片边框
 * - 数量采用等宽数字，弱化为次要信息
 * 工具栏（FilterBar）内的 Tab 与页面其他位置的 Tab 使用同一实现，禁止另起样式。
 */
export const Tabs: React.FC<TabsProps> = ({ value, onValueChange, options, ariaLabel = '列表分类', children }) => (
  <RadixTabs.Root value={value} onValueChange={onValueChange}>
    <RadixTabs.List aria-label={ariaLabel} className="flex h-10 items-stretch gap-6">
      {options.map((opt) => (
        <RadixTabs.Trigger
          key={opt.value}
          value={opt.value}
          disabled={opt.disabled}
          className="group relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-0.5 text-[13px] font-medium text-[#5A6578] transition-colors duration-150 hover:text-[#141F33] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2457B8] disabled:cursor-not-allowed disabled:opacity-40 data-[state=active]:font-semibold data-[state=active]:text-[#0F2A47]"
        >
          <span>{opt.label}</span>
          {opt.count !== undefined ? (
            <span className="font-mono-data text-[12px] font-normal text-[#828B9B] group-data-[state=active]:text-[#2457B8]">{opt.count}</span>
          ) : null}
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[2px] origin-center scale-x-0 rounded-full bg-[#2457B8] transition-transform duration-200 group-data-[state=active]:scale-x-100"
          />
        </RadixTabs.Trigger>
      ))}
    </RadixTabs.List>
    {children}
  </RadixTabs.Root>
);

/** 向后兼容旧名称：所有调用点自动获得统一的线性样式 */
export const SegmentedTabs = Tabs;
