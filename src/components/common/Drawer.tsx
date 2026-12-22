import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AppIcon, AppIconName } from '../../design-system/icons';
import { DESIGN_TOKENS } from '../../design-system/tokens';

interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  headerMeta?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  widthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  open,
  onOpenChange,
  title,
  subtitle,
  headerMeta,
  size = 'md',
  widthClass,
  footer,
  children,
}) => {
  const resolvedWidth = widthClass || DESIGN_TOKENS.overlays.drawerWidths[size];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/35 backdrop-blur-[1px] transition-opacity" />
        <Dialog.Content
          className={`fixed top-0 right-0 z-50 h-full ${resolvedWidth} bg-white border-l border-[#E6EAF0] shadow-[-8px_0_32px_rgba(16,24,40,0.12)] flex flex-col focus:outline-none`}
        >
          <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#EDF0F4] bg-white shrink-0">
            <div className="min-w-0 flex-1">
              {headerMeta ? <div className="flex flex-wrap items-center gap-2 mb-1.5">{headerMeta}</div> : null}
              <Dialog.Title className="text-[16px] font-semibold text-[#202938] leading-snug">
                {title}
              </Dialog.Title>
              {subtitle ? (
                <Dialog.Description className="mt-1 text-[12px] text-[#667085] leading-snug">
                  {subtitle}
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="关闭详情抽屉"
                className="rounded-[6px] p-1.5 text-[#667085] hover:bg-[#F4F6F8] hover:text-[#202938] transition-colors shrink-0"
              >
                <AppIcon name="close" size={18} />
              </button>
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">{children}</div>
          {footer ? (
            <div className="px-6 py-3.5 border-t border-[#EDF0F4] bg-[#FAFBFD] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              {footer}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export const DetailDrawer = Drawer;

export const DetailSection: React.FC<{
  title: string;
  icon?: AppIconName;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, icon, rightAction, children }) => (
  <section className="space-y-2.5">
    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#EDF0F4]">
      <h4 className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#475467] tracking-[0.01em]">
        {icon ? <AppIcon name={icon} size={14} className="text-[#3867C9]" /> : null}
        <span>{title}</span>
      </h4>
      {rightAction}
    </div>
    <div>{children}</div>
  </section>
);

export const DetailFieldGrid: React.FC<{
  columns?: 1 | 2;
  children: React.ReactNode;
}> = ({ columns = 2, children }) => (
  <div
    className={`rounded-[8px] border border-[#E6EAF0] bg-[#FAFBFD] p-3.5 grid gap-x-5 gap-y-3 text-[13px] ${
      columns === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
    }`}
  >
    {children}
  </div>
);

export const DetailField: React.FC<{
  label: string;
  value: React.ReactNode;
  spanFull?: boolean;
}> = ({ label, value, spanFull = false }) => (
  <div className={spanFull ? 'sm:col-span-2' : undefined}>
    <div className="text-[11px] font-medium text-[#8A94A6] mb-0.5">{label}</div>
    <div className="text-[13px] font-medium text-[#202938] break-words">{value}</div>
  </div>
);

export const EntityLinkButton: React.FC<{
  icon: AppIconName;
  label: string;
  sublabel?: string;
  onClick: () => void;
  tone?: 'default' | 'primary';
}> = ({ icon, label, sublabel, onClick, tone = 'default' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`group w-full flex items-center justify-between gap-2.5 rounded-[7px] border px-3 py-2 text-left transition-all ${
      tone === 'primary'
        ? 'border-[#D4E0F7] bg-[#EEF3FC]/65 hover:bg-[#EEF3FC] hover:border-[#3867C9]'
        : 'border-[#E6EAF0] bg-white hover:bg-[#F5F8FD] hover:border-[#B9CCF0]'
    }`}
  >
    <span className="flex items-center gap-2 min-w-0">
      <AppIcon name={icon} size={14} className="text-[#3867C9]" />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-[#202938] group-hover:text-[#3867C9] truncate">
          {label}
        </span>
        {sublabel ? (
          <span className="block text-[11px] text-[#667085] truncate">{sublabel}</span>
        ) : null}
      </span>
    </span>
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3867C9] shrink-0">
      <span>查看详情</span>
      <AppIcon name="chevronRight" size={14} />
    </span>
  </button>
);
