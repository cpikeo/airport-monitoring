import React from 'react';
import * as Checkbox from '@radix-ui/react-checkbox';
import { AppIcon } from '../../design-system/icons';
import { Select, type SelectOption } from './Select';

interface FormFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  required,
  hint,
  error,
  htmlFor,
  children,
}) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={htmlFor} className="text-[13px] font-medium text-[#141F33]">
      {label}
      {required ? <span className="ml-1 text-[#C13A3A]">*</span> : null}
    </label>
    {children}
    {error ? (
      <span className="text-[12px] text-[#C13A3A]">{error}</span>
    ) : hint ? (
      <span className="text-[12px] text-[#828B9B]">{hint}</span>
    ) : null}
  </div>
);

export const TextInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className = '',
  ...props
}) => (
  <input
    {...props}
    className={`h-[34px] w-full rounded-[5px] border border-[#D6D2C8] bg-white px-3 text-[13px] text-[#141F33] placeholder:text-[#828B9B] hover:border-[#C7C2B6] focus:border-[#2457B8] focus:ring-2 focus:ring-[#2457B8]/12 focus:outline-none disabled:bg-[#F3F2EE] disabled:text-[#828B9B] transition-all ${className}`}
  />
);

/** 从 <option> 子节点抽取纯文本 */
function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

function collectOptions(children: React.ReactNode, group?: string, out: SelectOption[] = []): SelectOption[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const el = child as React.ReactElement<{ value?: string | number; disabled?: boolean; label?: string; children?: React.ReactNode }>;
    if (el.type === 'option') {
      const label = textOf(el.props.children);
      out.push({ value: String(el.props.value ?? label), label, disabled: el.props.disabled, group });
    } else if (el.type === 'optgroup') {
      collectOptions(el.props.children, el.props.label, out);
    } else if (el.type === React.Fragment) {
      collectOptions(el.props.children, group, out);
    }
  });
  return out;
}

type SelectInputProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value' | 'size'> & {
  value?: string | number | readonly string[];
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  invalid?: boolean;
  clearable?: boolean;
  searchable?: boolean;
  placeholder?: string;
  size?: 'sm' | 'md';
};

/**
 * 兼容封装：保留 <SelectInput><option/></SelectInput> 的调用方式与 e.target.value 语义，
 * 内部统一渲染为设计系统的 Select（搜索 / 键盘 / 碰撞检测 / 统一状态），全站下拉因此一致。
 * 新代码请直接使用 ./Select 的 options 形式以获得图标、说明、多选等能力。
 */
export const SelectInput: React.FC<SelectInputProps> = ({
  className = '',
  children,
  value,
  onChange,
  disabled,
  id,
  invalid,
  clearable,
  searchable,
  placeholder,
  size,
  ...rest
}) => {
  const options = React.useMemo(() => collectOptions(children), [children]);
  const current = value == null ? '' : String(value);
  const emptyOpt = options.find((o) => o.value === '');
  return (
    <Select
      id={id}
      className={className}
      options={options}
      value={current}
      disabled={disabled}
      invalid={invalid || rest['aria-invalid'] === true || rest['aria-invalid'] === 'true'}
      clearable={clearable}
      searchable={searchable}
      size={size}
      aria-label={rest['aria-label']}
      placeholder={placeholder ?? emptyOpt?.label ?? '请选择'}
      onChange={(v) => {
        const target = { value: v, name: rest.name ?? '', id: id ?? '' } as unknown as HTMLSelectElement;
        onChange?.({ target, currentTarget: target, type: 'change' } as unknown as React.ChangeEvent<HTMLSelectElement>);
      }}
    />
  );
};

export { DateInput, DateTimeInput } from './DatePicker';

/**
 * 附件选择：校验类型与大小，展示已选文件并可移除。
 * 注意：平台尚未接入对象存储，仅记录文件名与大小用于留痕，不上传文件内容。
 */
export const FilePicker: React.FC<{
  files: Array<{ name: string; size: number }>;
  onChange: (files: Array<{ name: string; size: number }>) => void;
  accept?: string;
  maxFiles?: number;
  maxSizeMB?: number;
  onReject?: (msg: string) => void;
}> = ({ files, onChange, accept = 'image/*,video/*,.pdf', maxFiles = 5, maxSizeMB = 20, onReject }) => {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      if (next.length >= maxFiles) return onReject?.(`最多添加 ${maxFiles} 个附件`);
      if (f.size > maxSizeMB * 1024 * 1024) {
        onReject?.(`「${f.name}」超过 ${maxSizeMB}MB`);
        continue;
      }
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue;
      next.push({ name: f.name, size: f.size });
    }
    onChange(next);
    if (inputRef.current) inputRef.current.value = '';
  };
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[5px] border border-dashed border-[#C7C2B6] bg-[#FAF9F6] text-[13px] text-[#5A6578] transition-colors hover:border-[#2457B8] hover:bg-[#EAF0FA] hover:text-[#1B4698] focus-visible:outline-2 focus-visible:outline-[#2457B8]"
      >
        <AppIcon name="upload" size={16} />
        选择现场照片 / 视频 / 文档（最多 {maxFiles} 个，单个 ≤ {maxSizeMB}MB）
      </button>
      <input ref={inputRef} type="file" multiple accept={accept} className="sr-only" tabIndex={-1} onChange={(e) => add(e.target.files)} />
      {files.length > 0 ? (
        <ul className="space-y-1">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center gap-2 rounded-[5px] border border-[#E3E0D8] bg-white px-2.5 py-1.5 text-[12.5px]">
              <AppIcon name="paperclip" size={14} className="text-[#828B9B]" />
              <span className="min-w-0 flex-1 truncate text-[#141F33]">{f.name}</span>
              <span className="tabular-nums text-[#828B9B]">{f.size >= 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`}</span>
              <button
                type="button"
                aria-label={`移除 ${f.name}`}
                onClick={() => onChange(files.filter((x) => x !== f))}
                className="rounded p-0.5 text-[#828B9B] hover:bg-[#F3F2EE] hover:text-[#C13A3A]"
              >
                <AppIcon name="close" size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-[11.5px] text-[#828B9B]">平台暂未接入对象存储：仅记录文件名与大小用于留痕，不保存文件内容。</p>
    </div>
  );
};

export const TextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className = '',
  ...props
}) => (
  <textarea
    {...props}
    className={`w-full rounded-[5px] border border-[#D6D2C8] bg-white px-3 py-2 text-[13px] text-[#141F33] placeholder:text-[#828B9B] hover:border-[#C7C2B6] focus:border-[#2457B8] focus:ring-2 focus:ring-[#2457B8]/12 focus:outline-none disabled:bg-[#F3F2EE] transition-all ${className}`}
  />
);

/** 复选项：Radix Checkbox + 线性对勾图标，与全站下拉多选的选中标识一致 */
export const CheckboxField: React.FC<{
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: React.ReactNode;
  disabled?: boolean;
  id?: string;
}> = ({ checked, onCheckedChange, label, disabled, id }) => {
  const autoId = React.useId();
  const cid = id ?? autoId;
  return (
    <label htmlFor={cid} className={`inline-flex select-none items-center gap-2 text-[13px] ${disabled ? 'cursor-not-allowed text-[#A9AFBB]' : 'cursor-pointer text-[#5A6578] hover:text-[#141F33]'}`}>
      <Checkbox.Root
        id={cid}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        className="grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border border-[#C7C2B6] bg-white text-white transition-colors hover:border-[#2457B8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2457B8] data-[state=checked]:border-[#2457B8] data-[state=checked]:bg-[#2457B8]"
      >
        <Checkbox.Indicator>
          <AppIcon name="check" size={14} />
        </Checkbox.Indicator>
      </Checkbox.Root>
      <span>{label}</span>
    </label>
  );
};
