import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AppIcon } from '../../design-system/icons';
import { DESIGN_TOKENS } from '../../design-system/tokens';
import { Button } from './Button';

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

export const Modal: React.FC<ModalProps> = ({
  open,
  onOpenChange,
  title,
  description,
  size = 'md',
  widthClass,
  footer,
  children,
}) => {
  const resolvedWidth = widthClass || DESIGN_TOKENS.overlays.modalWidths[size];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[1px]" />
        <Dialog.Content
          className={`fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 ${resolvedWidth} max-h-[88vh] bg-white rounded-[10px] border border-[#E6EAF0] shadow-[0_20px_44px_-8px_rgba(16,24,40,0.18)] flex flex-col focus:outline-none`}
        >
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#EDF0F4] bg-white rounded-t-[10px] shrink-0">
            <div className="min-w-0">
              <Dialog.Title className="text-[16px] font-semibold text-[#202938]">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-1 text-[12px] text-[#667085]">
                  {description}
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="关闭弹窗"
                className="rounded-[6px] p-1 text-[#667085] hover:bg-[#F4F6F8] hover:text-[#202938] transition-colors shrink-0"
              >
                <AppIcon name="close" size={18} />
              </button>
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? (
            <div className="px-5 py-3.5 border-t border-[#EDF0F4] bg-[#FAFBFD] rounded-b-[10px] flex items-center justify-end gap-2.5 shrink-0">
              {footer}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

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
  open,
  onOpenChange,
  title,
  description,
  size = 'md',
  widthClass,
  submitLabel = '保存提交',
  cancelLabel = '取消',
  submitting = false,
  validationError,
  onSubmit,
  children,
}) => {
  const resolvedWidth = widthClass || DESIGN_TOKENS.overlays.modalWidths[size];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[1px]" />
        <Dialog.Content
          className={`fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 ${resolvedWidth} max-h-[88vh] bg-white rounded-[10px] border border-[#E6EAF0] shadow-[0_20px_44px_-8px_rgba(16,24,40,0.18)] flex flex-col focus:outline-none`}
        >
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#EDF0F4] bg-white rounded-t-[10px] shrink-0">
            <div className="min-w-0">
              <Dialog.Title className="text-[16px] font-semibold text-[#202938]">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-1 text-[12px] text-[#667085]">
                  {description}
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="关闭弹窗"
                className="rounded-[6px] p-1 text-[#667085] hover:bg-[#F4F6F8] hover:text-[#202938] transition-colors shrink-0"
              >
                <AppIcon name="close" size={18} />
              </button>
            </Dialog.Close>
          </div>
          <form onSubmit={onSubmit} noValidate className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
              {validationError ? (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-[7px] border border-[#F4CECE] bg-[#FCEEEE] px-3 py-2 text-[12px] text-[#D14B4B]"
                >
                  <AppIcon name="alertTriangle" size={14} />
                  <span>{validationError}</span>
                </div>
              ) : null}
              {children}
            </div>
            <div className="px-5 py-3.5 border-t border-[#EDF0F4] bg-[#FAFBFD] rounded-b-[10px] flex items-center justify-end gap-2.5 shrink-0">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {cancelLabel}
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                {submitLabel}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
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
            danger ? 'bg-[#FCEEEE] text-[#D14B4B]' : 'bg-[#FBF4E8] text-[#C68D32]'
          }`}
        >
          <AppIcon name={danger ? 'alertTriangle' : 'alertCircle'} size={18} />
        </div>
        <p className="text-[13px] text-[#202938] leading-relaxed">{message}</p>
      </div>
    </Modal>
  );
};
