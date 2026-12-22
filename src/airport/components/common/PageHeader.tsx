import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  showDemoDisclosure?: boolean;
  actions?: React.ReactNode;
}

/**
 * 页面标题区：标题与上下文信息处于同一行（标题为唯一视觉锚点，meta 作为次级信息），
 * 操作区靠右，窄屏自然折行。单行高度 36px，把纵向空间让给数据。
 */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, meta, actions }) => {
  const sub = meta ?? description;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 min-h-[36px] shrink-0">
      <div className="flex items-center gap-x-3 gap-y-0.5 min-w-0 flex-wrap">
        <h1 className="text-[20px] font-semibold text-[#141F33] tracking-[-0.015em] leading-[1.2]">{title}</h1>
        {sub ? (
          <>
            <span aria-hidden="true" className="hidden sm:block h-3.5 w-px bg-[#D6D2C8]" />
            <div className="text-[12.5px] text-[#5A6578] tabular-nums leading-snug">{sub}</div>
          </>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
};
