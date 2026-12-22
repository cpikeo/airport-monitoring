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
      <RadixTabs.List className="inline-flex items-center gap-0.5 p-0.5 rounded-[7px] bg-[#EFEDE7]">
        {options.map((opt) => (
          <RadixTabs.Trigger
            key={opt.value}
            value={opt.value}
            className="h-[30px] px-3 rounded-[5px] text-[13px] font-medium whitespace-nowrap shrink-0 transition-all text-[#5A6578] hover:text-[#141F33] data-[state=active]:bg-white data-[state=active]:text-[#0F2A47] data-[state=active]:font-semibold data-[state=active]:shadow-[0_0_0_1px_#E3E0D8,0_1px_2px_rgba(16,24,40,0.06)] focus-visible:outline-2 focus-visible:outline-[#2457B8]"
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
