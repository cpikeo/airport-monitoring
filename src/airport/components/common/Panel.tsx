import React from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';

interface PanelProps {
  title: string;
  icon?: AppIconName;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

/** 通用数据面板：标题行 + 细分隔线 + 内容区。仅 1px 边框，不叠加阴影。 */
export const Panel: React.FC<PanelProps> = ({
  title,
  icon,
  subtitle,
  action,
  className = '',
  bodyClassName = '',
  children,
}) => (
  <section className={`bg-white rounded-[10px] border border-[#E3E8F0] flex flex-col min-w-0 ${className}`}>
    <header className="flex items-center justify-between gap-3 px-4 h-[46px] border-b border-[#EBEFF5] shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        {icon ? <AppIcon name={icon} size={16} className="text-[#0F2A47]" /> : null}
        <h2 className="text-[14px] font-semibold text-[#141F33] truncate">{title}</h2>
        {subtitle ? <span className="text-[12px] text-[#828B9B] truncate">{subtitle}</span> : null}
      </div>
      {action ? <div className="shrink-0 flex items-center gap-2">{action}</div> : null}
    </header>
    <div className={`flex-1 min-h-0 ${bodyClassName}`}>{children}</div>
  </section>
);

export const PanelLink: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex items-center gap-0.5 text-[12.5px] font-medium text-[#1A5FD0] hover:text-[#144EB0] whitespace-nowrap group"
  >
    {children}
    <AppIcon name="chevronRight" size={14} className="transition-transform group-hover:translate-x-0.5" />
  </button>
);
