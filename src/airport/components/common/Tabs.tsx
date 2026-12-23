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
  children?: React.ReactNode;
}

export const SegmentedTabs: React.FC<TabsProps> = ({
  value,
  onValueChange,
  options,
  children,
}) => {
  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange}>
      <RadixTabs.List className="inline-flex items-center gap-1 p-1 rounded-[8px] bg-[#EBE8E1] border border-[#E3E0D8]">
        {options.map((opt) => (
          <RadixTabs.Trigger
            key={opt.value}
            value={opt.value}
            className="px-3 py-1.5 rounded-[6px] text-[13px] font-medium whitespace-nowrap shrink-0 transition-all text-[#5A6578] hover:text-[#141F33] data-[state=active]:bg-white data-[state=active]:text-[#2457B8] data-[state=active]:shadow-xs"
          >
            <span>{opt.label}</span>
            {opt.count !== undefined ? (
              <span className="ml-1.5 font-mono-data text-[12px] opacity-80">{opt.count}</span>
            ) : null}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {children}
    </RadixTabs.Root>
  );
};
