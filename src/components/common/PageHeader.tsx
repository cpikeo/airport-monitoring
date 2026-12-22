import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  showDemoDisclosure?: boolean;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  meta,
  actions,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 min-h-[34px]">
      <div className="flex flex-wrap items-baseline gap-3 min-w-0">
        <h1 className="text-[19px] font-semibold text-[#202938] tracking-[-0.015em] leading-tight">
          {title}
        </h1>
        {meta ? <div className="text-[12px] text-[#667085] tabular-nums">{meta}</div> : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      ) : null}
    </div>
  );
};
