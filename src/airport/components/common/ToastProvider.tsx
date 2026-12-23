import React, { createContext, useCallback, useContext, useState } from 'react';
import { AppIcon } from '../../design-system/icons';

export type ToastVariant = 'success' | 'warning' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  notify: (params: { title: string; description?: string; variant?: ToastVariant }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ title, description, variant = 'info' }: { title: string; description?: string; variant?: ToastVariant }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ id, title, description, variant }, ...prev].slice(0, 4));
      setTimeout(() => {
        dismiss(id);
      }, 3600);
    },
    [dismiss]
  );

  const variantConfig: Record<ToastVariant, { icon: 'checkCircle' | 'alertCircle' | 'xCircle' | 'info'; cls: string }> = {
    success: { icon: 'checkCircle', cls: 'border-[#1D7A5C]/30 bg-white text-[#141F33]' },
    warning: { icon: 'alertCircle', cls: 'border-[#B97A16]/40 bg-white text-[#141F33]' },
    error: { icon: 'xCircle', cls: 'border-[#C13A3A]/40 bg-white text-[#141F33]' },
    info: { icon: 'info', cls: 'border-[#1A5FD0]/30 bg-white text-[#141F33]' },
  };

  const iconColor: Record<ToastVariant, string> = {
    success: 'text-[#1D7A5C]',
    warning: 'text-[#B97A16]',
    error: 'text-[#C13A3A]',
    info: 'text-[#1A5FD0]',
  };

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-[74px] right-5 z-[100] flex flex-col gap-2 w-[340px] max-w-[calc(100vw-2rem)] pointer-events-none"
      >
        {toasts.map((toast) => {
          const cfg = variantConfig[toast.variant];
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-2.5 rounded-[8px] border px-3.5 py-2.5 shadow-[0_8px_24px_-4px_rgba(16,24,40,0.12)] transition-all duration-150 ${cfg.cls}`}
            >
              <AppIcon name={cfg.icon} size={18} className={`mt-0.5 ${iconColor[toast.variant]}`} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#141F33] leading-snug">{toast.title}</p>
                {toast.description ? (
                  <p className="mt-0.5 text-[12px] text-[#5A6578] leading-snug">{toast.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="关闭通知"
                className="rounded p-0.5 text-[#828B9B] hover:bg-[#F4F6FA] hover:text-[#141F33] transition-colors"
              >
                <AppIcon name="close" size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
