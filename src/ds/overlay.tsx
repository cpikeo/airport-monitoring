import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Info, TriangleAlert, X, XCircle } from 'lucide-react';
import { cn } from '../lib/util';
import { Button, Ico } from './ui';
import { useStore } from '../store';

function useEsc(on: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') on(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [on]);
}

const MODAL_W = { sm: 'w-[440px]', md: 'w-[560px]', lg: 'w-[720px]' };
const DRAWER_W = { sm: 'w-[480px]', md: 'w-[600px]', lg: 'w-[760px]' };

/** Modal：标题区 / 滚动内容区 / 固定底部（取消 + 主操作最右） */
export function Modal({ title, description, size = 'md', onClose, children, footer }: {
  title: string; description?: string; size?: 'sm' | 'md' | 'lg'; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  useEsc(onClose);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="anim-fade absolute inset-0 bg-navy-950/45 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal className={cn('anim-pop relative flex max-h-[88vh] max-w-full flex-col rounded-xl bg-surface shadow-pop', MODAL_W[size])}>
        <header className="flex items-start gap-3 border-b border-line-soft px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-[12.5px] text-ink-3">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="关闭" className="-mr-2 flex h-8 w-8 items-center justify-center rounded-ctl text-ink-3 hover:bg-slate-100 hover:text-ink"><Ico icon={X} size={18} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="flex items-center justify-end gap-2 rounded-b-xl border-t border-line-soft bg-sunken px-6 py-3">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/** Drawer：头部（元信息→标题→说明）/ 分段内容 / 固定底部操作 */
export function Drawer({ eyebrow, title, description, status, size = 'md', onClose, children, footer }: {
  eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; status?: ReactNode; size?: 'sm' | 'md' | 'lg'; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  useEsc(onClose);
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="anim-fade absolute inset-0 bg-navy-950/40" onClick={onClose} />
      <aside role="dialog" aria-modal className={cn('anim-drawer absolute inset-y-0 right-0 flex max-w-[96vw] flex-col bg-surface shadow-drawer', DRAWER_W[size])}>
        <header className="flex items-start gap-3 border-b border-line px-6 py-4">
          <div className="min-w-0 flex-1">
            {eyebrow && <div className="num mb-1 text-[11.5px] text-ink-3">{eyebrow}</div>}
            <div className="flex items-center gap-2.5">
              <h2 className="truncate text-[17px] font-semibold text-ink">{title}</h2>
              {status}
            </div>
            {description && <p className="mt-1 text-[12.5px] leading-5 text-ink-2">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="关闭" className="-mr-2 flex h-8 w-8 items-center justify-center rounded-ctl text-ink-3 hover:bg-slate-100 hover:text-ink"><Ico icon={X} size={18} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="flex items-center justify-end gap-2 border-t border-line bg-sunken px-6 py-3">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({ title, body, confirmText = '确认', danger, onConfirm, onClose }: { title: string; body: ReactNode; confirmText?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title={title} size="sm" onClose={onClose} footer={<>
      <Button onClick={onClose}>取消</Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmText}</Button>
    </>}>
      <div className="text-[13px] leading-6 text-ink-2">{body}</div>
    </Modal>
  );
}

export function ToastHost() {
  const { toasts, dismissToast } = useStore();
  const icon = { success: CheckCircle2, error: XCircle, info: Info, warn: TriangleAlert };
  const color = { success: 'text-ok-600', error: 'text-bad-600', info: 'text-brand-600', warn: 'text-warn-600' };
  return createPortal(
    <div className="pointer-events-none fixed right-5 top-16 z-[90] flex w-[340px] flex-col gap-2">
      {toasts.map((t) => (
        <div key={t.id} className="anim-drawer pointer-events-auto flex items-start gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-3 shadow-pop">
          <Ico icon={icon[t.tone]} size={18} className={cn('mt-px', color[t.tone])} />
          <p className="flex-1 text-[13px] leading-5 text-ink">{t.text}</p>
          <button onClick={() => dismissToast(t.id)} className="text-ink-4 hover:text-ink"><Ico icon={X} size={14} /></button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
