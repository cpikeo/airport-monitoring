import { useState, type ReactNode } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { cn } from '../lib/util';
import { Button, Ico } from './ui';
import { Modal } from './overlay';

const base = 'w-full rounded-ctl border border-line bg-surface px-3 text-[13px] text-ink placeholder:text-ink-4 transition-colors hover:border-ink-4 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-sunken disabled:text-ink-3';

export function Field({ label, required, hint, error, children }: { label: string; required?: boolean; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-medium text-ink-2">{label}{required && <i className="ml-0.5 not-italic text-bad-600">*</i>}</span>
      {children}
      {error ? <span className="mt-1 block text-[12px] text-bad-600">{error}</span> : hint && <span className="mt-1 block text-[12px] text-ink-3">{hint}</span>}
    </label>
  );
}
export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn(base, 'h-[34px]', p.className)} />;
}
export function Textarea(p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cn(base, 'min-h-[84px] resize-y py-2 leading-5', p.className)} />;
}
export type Opt = string | { value: string; label: string };
const optVal = (o: Opt) => (typeof o === 'string' ? o : o.value);
const optLabel = (o: Opt) => (typeof o === 'string' ? o : o.label);
export function Select({ value, onChange, options, placeholder, width, disabled }: { value: string; onChange: (v: string) => void; options: Opt[]; placeholder?: string; width?: number | string; disabled?: boolean }) {
  return (
    <div className="relative" style={{ width }}>
      <select
        value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        className={cn(base, 'h-[34px] cursor-pointer appearance-none pr-8', value === '' && 'text-ink-3')}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={optVal(o)} value={optVal(o)}>{optLabel(o)}</option>)}
      </select>
      <Ico icon={ChevronDown} size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
    </div>
  );
}
export function SearchInput({ value, onChange, placeholder, width = 300 }: { value: string; onChange: (v: string) => void; placeholder: string; width?: number }) {
  return (
    <div className="relative" style={{ width }}>
      <Ico icon={Search} size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn(base, 'h-[34px] pl-8 pr-8')} />
      {value && <button onClick={() => onChange('')} aria-label="清除" className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-4 hover:text-ink"><Ico icon={X} size={14} /></button>}
    </div>
  );
}

/* ───────── 配置化表单弹窗（所有“新增 / 编辑”统一入口） ───────── */
export interface FormField {
  key: string; label: string; type?: 'text' | 'select' | 'textarea' | 'date' | 'tel' | 'number' | 'multi';
  options?: Opt[]; required?: boolean; placeholder?: string; hint?: string; span?: 1 | 2;
}
export function FormModal({ title, description, fields, initial, submitText = '提交', onSubmit, onClose, size = 'md' }: {
  title: string; description?: string; fields: FormField[]; initial?: Record<string, string>; submitText?: string;
  onSubmit: (v: Record<string, string>) => void; onClose: () => void; size?: 'sm' | 'md' | 'lg';
}) {
  const [v, setV] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = {};
    fields.forEach((f) => (o[f.key] = initial?.[f.key] ?? (f.type === 'select' && f.options?.length && f.required ? optVal(f.options[0]) : '')));
    return o;
  });
  const [tried, setTried] = useState(false);
  const missing = fields.filter((f) => f.required && !v[f.key]?.trim());
  const set = (k: string, val: string) => setV((s) => ({ ...s, [k]: val }));
  const submit = () => {
    setTried(true);
    if (missing.length) return;
    onSubmit(v);
    onClose();
  };
  return (
    <Modal title={title} description={description} size={size} onClose={onClose} footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit}>{submitText}</Button></>}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        {fields.map((f) => {
          const err = tried && f.required && !v[f.key]?.trim() ? `请填写${f.label}` : undefined;
          return (
            <div key={f.key} className={f.span === 2 || f.type === 'textarea' || f.type === 'multi' ? 'col-span-2' : ''}>
              {f.type === 'multi' ? (
                <Field label={f.label} required={f.required} hint={f.hint} error={err}>
                  <div className="flex flex-wrap gap-2">
                    {f.options?.map((o) => {
                      const sel = (v[f.key] || '').split(',').filter(Boolean);
                      const on = sel.includes(optVal(o));
                      return (
                        <button type="button" key={optVal(o)} onClick={() => set(f.key, (on ? sel.filter((x) => x !== optVal(o)) : [...sel, optVal(o)]).join(','))}
                          className={cn('h-7 rounded-full border px-3 text-[12.5px] transition-colors', on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-2 hover:border-ink-4')}>{optLabel(o)}</button>
                      );
                    })}
                  </div>
                </Field>
              ) : (
                <Field label={f.label} required={f.required} hint={f.hint} error={err}>
                  {f.type === 'select' ? <Select value={v[f.key]} onChange={(x) => set(f.key, x)} options={f.options ?? []} placeholder={f.required ? undefined : '请选择'} />
                    : f.type === 'textarea' ? <Textarea value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} />
                    : <Input type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : f.type === 'tel' ? 'tel' : 'text'} value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} />}
                </Field>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
