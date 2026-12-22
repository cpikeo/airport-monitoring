import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AppIcon } from '../../design-system/icons';
import { DESIGN_TOKENS } from '../../design-system/tokens';
import { Button } from './Button';

/** 统一的弹窗外壳：标题区 / 可滚动内容区 / 固定底部操作区；窄屏留边、限高、Esc 与焦点陷阱由 Radix 保证 */
const ModalShell: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  width: string;
  children: React.ReactNode;
}> = ({ open, onOpenChange, title, description, width, children }) => (
  <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0A1626]/40 anim-fade" />
      <Dialog.Content
        className={`fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 ${width} max-w-[calc(100vw-24px)] max-h-[min(88vh,860px)] bg-white rounded-[10px] border border-[#E3E0D8] shadow-[0_24px_48px_-12px_rgba(16,24,40,0.22)] flex flex-col focus:outline-none anim-pop`}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3.5 border-b border-[#EBE8E1] shrink-0">
          <div className="min-w-0">
            <Dialog.Title className="text-[16px] font-semibold leading-6 tracking-[-0.005em] text-[#141F33]">{title}</Dialog.Title>
            {description ? (
              <Dialog.Description className="mt-0.5 text-[12.5px] leading-5 text-[#5A6578]">{description}</Dialog.Description>
            ) : (
              <Dialog.Description className="sr-only">{title}</Dialog.Description>
            )}
          </div>
          <Dialog.Close asChild>
            <button
              type="button"
              aria-label="关闭弹窗"
              className="-mr-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-[6px] text-[#5A6578] transition-colors hover:bg-[#F3F2EE] hover:text-[#141F33] focus-visible:outline-2 focus-visible:outline-[#2457B8]"
            >
              <AppIcon name="close" size={16} />
            </button>
          </Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
);

const FOOTER_CLS = 'px-5 py-3 border-t border-[#EBE8E1] bg-white rounded-b-[10px] flex flex-wrap items-center justify-end gap-2 shrink-0';

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  widthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ open, onOpenChange, title, description, size = 'md', widthClass, footer, children }) => (
  <ModalShell open={open} onOpenChange={onOpenChange} title={title} description={description} width={widthClass || DESIGN_TOKENS.overlays.modalWidths[size]}>
    <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">{children}</div>
    {footer ? <div className={FOOTER_CLS}>{footer}</div> : null}
  </ModalShell>
);

interface FormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  widthClass?: string;
  submitLabel?: string;
  cancelLabel?: string;
  submitting?: boolean;
  validationError?: string | null;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  children: React.ReactNode;
}

export const FormModal: React.FC<FormModalProps> = ({
  open, onOpenChange, title, description, size = 'md', widthClass, submitLabel = '保存提交', cancelLabel = '取消', submitting = false, validationError, onSubmit, children,
}) => {
  const errRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (validationError) errRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [validationError]);
  return (
    <ModalShell open={open} onOpenChange={onOpenChange} title={title} description={description} width={widthClass || DESIGN_TOKENS.overlays.modalWidths[size]}>
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex-1 flex flex-col min-h-0"
        onKeyDown={(e) => {
          // Ctrl/⌘ + Enter 快捷提交（文本域内同样可用）
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !submitting) {
            e.preventDefault();
            e.currentTarget.requestSubmit();
          }
        }}
      >
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5">
          {validationError ? (
            <div ref={errRef} role="alert" className="flex items-start gap-2 rounded-[7px] border border-[#F0C6C0] bg-[#FBEBE8] px-3 py-2 text-[12.5px] text-[#C13A3A]">
              <AppIcon name="alertTriangle" size={14} className="mt-[3px] shrink-0" />
              <span>{validationError}</span>
            </div>
          ) : null}
          {children}
        </div>
        <div className={FOOTER_CLS}>
          <span className="mr-auto hidden text-[11.5px] text-[#828B9B] sm:inline">Esc 取消 · Ctrl/⌘ + Enter 提交</span>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>{cancelLabel}</Button>
          <Button type="submit" variant="primary" loading={submitting}>{submitLabel}</Button>
        </div>
      </form>
    </ModalShell>
  );
};

interface ConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  onOpenChange,
  title,
  message,
  confirmLabel = '确认执行',
  danger = false,
  onConfirm,
}) => {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      widthClass="w-[420px] max-w-[92vw]"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 rounded-full p-2 shrink-0 ${
            danger ? 'bg-[#FBEBE8] text-[#C13A3A]' : 'bg-[#FAF1DF] text-[#B97A16]'
          }`}
        >
          <AppIcon name={danger ? 'alertTriangle' : 'alertCircle'} size={18} />
        </div>
        <p className="text-[13px] text-[#141F33] leading-relaxed">{message}</p>
      </div>
    </Modal>
  );
};
