import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  showDemoDisclosure?: boolean;
  actions?: React.ReactNode;
}

/**
 * 页面标题区：标题为唯一视觉锚点；meta 作为同一基线上的次要上下文，
 * 与右侧操作区在桌面端同排，窄屏自然折行。
 */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, meta, actions }) => {
  const sub = meta ?? description;
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 min-h-[40px]">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold text-[#141F33] tracking-[-0.02em] leading-[1.2]">{title}</h1>
        {sub ? <div className="mt-1 text-[12.5px] text-[#5A6578] tabular-nums leading-snug">{sub}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
};
