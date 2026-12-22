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

/**
 * 详情抽屉：头部 = 状态/风险元信息 → 标题 → 说明；主体按 Section 分段；
 * 底部固定主操作，保证“看明白 → 做决定”在同一视线路径内完成。
 */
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
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0A1626]/40 anim-fade" />
        <Dialog.Content
          className={`fixed top-0 right-0 z-50 h-full ${resolvedWidth} bg-white border-l border-[#E3E0D8] shadow-[-12px_0_32px_rgba(10,22,38,0.12)] flex flex-col focus:outline-none anim-drawer`}
        >
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-[#E3E0D8] bg-white shrink-0">
            <div className="min-w-0 flex-1">
              {headerMeta ? (
                <div className="flex flex-wrap items-center gap-2 mb-2">{headerMeta}</div>
              ) : null}
              <Dialog.Title className="text-[17px] font-semibold text-[#141F33] leading-snug tracking-[-0.01em]">
                {title}
              </Dialog.Title>
              {subtitle ? (
                <Dialog.Description className="mt-1 text-[12.5px] text-[#5A6578] leading-snug">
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
                className="-mr-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-[6px] text-[#5A6578] transition-colors hover:bg-[#F3F2EE] hover:text-[#141F33] focus-visible:outline-2 focus-visible:outline-[#2457B8]"
              >
                <AppIcon name="close" size={16} />
              </button>
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">{children}</div>
          {footer ? (
            <div className="px-6 py-3.5 border-t border-[#E3E0D8] bg-white flex flex-wrap items-center justify-end gap-2.5 shrink-0">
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
  <section className="space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h4 className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#141F33]">
        {icon ? <AppIcon name={icon} size={16} className="text-[#2457B8]" /> : null}
        <span>{title}</span>
      </h4>
      {rightAction}
    </div>
    <div>{children}</div>
  </section>
);

/** 字段栅格：白底 + 细分隔线，类似工程图纸的参数表，比灰色底盒更利于扫描 */
export const DetailFieldGrid: React.FC<{
  columns?: 1 | 2;
  children: React.ReactNode;
}> = ({ columns = 2, children }) => (
  <div
    className={`rounded-[8px] border border-[#E3E0D8] bg-white px-4 py-3.5 grid gap-x-8 gap-y-3.5 text-[13px] ${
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
    <div className="text-[11.5px] font-medium text-[#828B9B] mb-1">{label}</div>
    <div className="text-[13px] font-medium text-[#141F33] break-words leading-relaxed">{value}</div>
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
    className={`group w-full flex items-center justify-between gap-3 rounded-[6px] border px-3.5 py-2.5 text-left transition-colors ${
      tone === 'primary'
        ? 'border-[#C9D9F1] bg-[#EAF0FA]/60 hover:bg-[#EAF0FA] hover:border-[#2457B8]'
        : 'border-[#E3E0D8] bg-white hover:bg-[#F5F8FD] hover:border-[#B9CCF0]'
    }`}
  >
    <span className="flex items-center gap-3 min-w-0">
      <span className="w-8 h-8 rounded-[6px] bg-white border border-[#E3E0D8] flex items-center justify-center shrink-0">
        <AppIcon name={icon} size={16} className="text-[#2457B8]" />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-[#141F33] group-hover:text-[#2457B8] truncate">
          {label}
        </span>
        {sublabel ? <span className="block text-[11.5px] text-[#5A6578] truncate">{sublabel}</span> : null}
      </span>
    </span>
    <span className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[#2457B8] shrink-0">
      <span>查看</span>
      <AppIcon name="chevronRight" size={14} className="transition-transform group-hover:translate-x-0.5" />
    </span>
  </button>
);
