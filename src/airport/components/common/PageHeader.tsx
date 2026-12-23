import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  showDemoDisclosure?: boolean;
  actions?: React.ReactNode;
}

/**
 * 页面标题区（全站唯一）：无背景、无图片、无渐变，直接落在页面底色上。
 * 高度 ≥76px：标题 26px / 600，副标题 13px，二者间距 6px，上下各 12px 留白；
 * 操作区（如有）靠右并与标题块垂直居中，窄屏自然折行。
 */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, meta, actions }) => {
  const sub = meta ?? description;
  return (
    <div className="flex min-h-[76px] shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#141F33] max-sm:text-[22px]">{title}</h1>
        {sub ? <div className="mt-1.5 text-[13px] leading-[1.4] text-[#5A6578] tabular-nums">{sub}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
};
