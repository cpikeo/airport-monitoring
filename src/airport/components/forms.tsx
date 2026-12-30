import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Search } from "lucide-react";
import { Button, Checkbox, Field, Icon, Input, Modal, SearchInput, Select, controlCls } from "./ui";
import { cn } from "../utils/cn";

export interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "tel" | "select" | "textarea" | "date" | "time" | "password" | "number" | "checks" | "radio" | "check";
  options?: (string | { value: string; label: string })[];
  required?: boolean;
  placeholder?: string;
  hint?: string;
  disabled?: boolean;
  wide?: boolean;
  maxLength?: number;
  show?: (v: Values) => boolean;
  /** 与 blur/提交触发的自定义校验，返回错误文案 */
  validate?: (value: unknown, all: Values) => string | undefined;
}
export interface Values { [key: string]: any }
export interface DialogSpec {
  title: string;
  fields?: FieldDef[];
  initial?: Values;
  submitLabel?: string;
  danger?: boolean;
  width?: number;
  note?: ReactNode;
  /** 返回 false 表示失败，对话框保持打开、输入保留 */
  onSubmit: (v: Values) => unknown;
}

export const phoneValidator = (v: unknown) => (!v || /^1\d{10}$/.test(String(v)) ? undefined : "请输入 11 位手机号");

export function FormDialog({ spec, onClose }: { spec: DialogSpec | null; onClose: () => void }) {
  if (!spec) return null;
  return <Body key={spec.title} spec={spec} onClose={onClose} />;
}

function Body({ spec, onClose }: { spec: DialogSpec; onClose: () => void }) {
  const formId = useId();
  const fields = spec.fields ?? [];
  const formRef = useRef<HTMLFormElement>(null);
  const [initialVals] = useState<Values>(() => ({
    ...Object.fromEntries(fields.map((f) => [f.key, f.type === "checks" ? [] : f.type === "check" ? false : ""])),
    ...spec.initial,
  }));
  const [v, setV] = useState<Values>(() => ({ ...initialVals }));
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const dirty = fields.length > 0 && JSON.stringify(v) !== JSON.stringify(initialVals);

  const visible = fields.filter((f) => !f.show || f.show(v));
  const fieldError = (f: FieldDef): string | undefined => {
    if (f.disabled) return undefined;
    const val = v[f.key];
    const empty = Array.isArray(val) ? !val.length : typeof val === "boolean" ? !val : !String(val ?? "").trim();
    if (f.required && empty) return `${f.type === "select" || f.type === "radio" || f.type === "checks" ? "请选择" : "请填写"}「${f.label}」`;
    if (empty) return undefined;
    return f.validate?.(val, v);
  };
  const hasErrors = visible.some((f) => fieldError(f));

  const submit = async () => {
    if (busy) return;
    setSubmitted(true);
    const firstBad = visible.find((f) => fieldError(f));
    if (firstBad) {
      window.setTimeout(() => {
        const target = formRef.current?.querySelector<HTMLElement>(`[data-field="${firstBad.key}"]`);
        const focusable = target?.querySelector<HTMLElement>("input, select, textarea, button") ?? target;
        focusable?.focus({ preventScroll: false });
        focusable?.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 0);
      return;
    }
    setBusy(true);
    try {
      const ok = await spec.onSubmit(v);
      if (ok !== false) onClose();
    } finally {
      setBusy(false);
    }
  };
  const closeSafe = () => {
    if (busy) return;
    if (dirty && !confirmDiscard) { setConfirmDiscard(true); return; }
    onClose();
  };

  return (
    <Modal
      open
      onClose={closeSafe}
      title={spec.title}
      width={spec.width ?? (fields.length > 4 ? 640 : 460)}
      footer={
        <>
          <Button onClick={closeSafe} disabled={busy}>取消</Button>
          <Button type="submit" form={formId} variant={spec.danger ? "dangerSolid" : "primary"} loading={busy}>
            {busy ? "提交中…" : (spec.submitLabel ?? "确定")}
          </Button>
        </>
      }
    >
      <form id={formId} ref={formRef} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {spec.note && (
          <div className={cn("mb-4 rounded-md border px-3.5 py-2.5 text-[13px] leading-6", spec.danger ? "border-danger-line bg-danger-bg text-ink-800" : "border-line bg-paper-2 text-ink-700")}>
            {spec.note}
          </div>
        )}
        {confirmDiscard && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-line bg-warn-bg px-3 py-2 text-xs text-warn">
            <span>表单有未保存的修改，放弃后不会保留。</span>
            <span className="flex gap-2">
              <Button size="sm" onClick={() => setConfirmDiscard(false)}>继续编辑</Button>
              <Button size="sm" variant="danger" onClick={onClose}>放弃修改</Button>
            </span>
          </div>
        )}
        {submitted && hasErrors && (
          <div role="alert" className="mb-3.5 flex items-center gap-2 rounded-md border border-danger-line bg-danger-bg px-3 py-2 text-xs font-medium text-danger">
            <Icon icon={AlertCircle} size="sm" />
            表单中还有未完成或格式不正确的必填项，请检查标红字段。
          </div>
        )}
        <div className={fields.length > 4 ? "grid gap-x-4 gap-y-3.5 sm:grid-cols-2" : "space-y-3.5"}>
          {visible.map((f) => {
            const wide = f.wide || f.type === "textarea" || f.type === "checks" || f.type === "radio" ? "sm:col-span-2" : "";
            const err = submitted || touched[f.key] ? fieldError(f) : undefined;
            let control: ReactNode;
            if (f.type === "select")
              control = <Select aria-label={f.label} options={f.options ?? []} value={v[f.key]} onChange={(x) => set(f.key, x, true)} placeholder="请选择" disabled={f.disabled} aria-invalid={!!err} />;
            else if (f.type === "textarea")
              control = <textarea aria-label={f.label} className={cn(controlCls, "!h-20 py-2")} maxLength={f.maxLength ?? 200} value={v[f.key]} placeholder={f.placeholder} aria-invalid={!!err} onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))} onChange={(e) => set(f.key, e.target.value)} />;
            else if (f.type === "check")
              return (
                <div key={f.key} className={`${wide} self-end pb-1`} data-field={f.key}>
                  <Checkbox checked={!!v[f.key]} onChange={(x) => set(f.key, x)} label={f.placeholder ?? f.label} />
                  {err && <p className="mt-1 text-xs text-danger" role="alert">{err}</p>}
                </div>
              );
            else if (f.type === "checks" || f.type === "radio")
              return <ChoiceGroup key={f.key} field={f} value={v[f.key]} error={err} wide={wide} onChange={(x) => set(f.key, x)} />;
            else
              control = <Input aria-label={f.label} type={f.type === "tel" ? "tel" : f.type ?? "text"} inputMode={f.type === "tel" ? "tel" : f.type === "number" ? "numeric" : undefined} maxLength={f.maxLength} value={v[f.key]} placeholder={f.placeholder ?? `请输入${f.label}`} disabled={f.disabled} aria-invalid={!!err} onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))} onChange={(e) => set(f.key, e.target.value)} />;
            return (
              <div key={f.key} className={wide} data-field={f.key}>
                <Field label={f.label} required={f.required} hint={f.hint} error={err}>
                  {control}
                </Field>
              </div>
            );
          })}
        </div>
      </form>
    </Modal>
  );

  function set(k: string, x: unknown, fromSelect = false) {
    setV((o) => ({ ...o, [k]: x }));
    setConfirmDiscard(false);
    if (fromSelect) setTouched((t) => ({ ...t, [k]: true }));
  }
}

/** 多选/单选字段：选项多于 12 项时提供检索；含「域·名称」结构时按业务域分组并支持组内全选 */
function ChoiceGroup({ field, value, error, wide, onChange }: { field: FieldDef; value: unknown; error?: string; wide: string; onChange: (x: unknown) => void }) {
  const [kw, setKw] = useState("");
  const opts = (field.options ?? []).map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  const sep = opts.filter((o) => o.label.includes("·")).length > opts.length * 0.4 ? "·" : null;
  const groups = useMemo(() => {
    if (!sep) return [{ name: "", items: opts }];
    const map = new Map<string, typeof opts>();
    for (const o of opts) {
      const g = o.label.split(sep)[0];
      map.set(g, [...(map.get(g) ?? []), o]);
    }
    return [...map.entries()].map(([name, items]) => ({ name, items }));
  }, [opts, sep]);

  const curArr: string[] = field.type === "radio" ? [] : (Array.isArray(value) ? value : []);
  const showSearch = opts.length > 12;
  const kwLower = kw.trim().toLowerCase();
  const match = (label: string) => !kwLower || label.toLowerCase().includes(kwLower);

  return (
    <fieldset className={cn(wide, "min-w-0 rounded-md", error && "rounded-md border border-danger-line bg-danger-bg/30 p-2.5")} data-field={field.key}>
      <legend className="mb-2 flex w-full items-center justify-between gap-3 px-1 text-xs font-medium text-ink-800">
        <span>{field.label}{field.required && <span className="text-danger"> *</span>}</span>
        {field.type === "checks" && <span className="num font-normal text-ink-500">已选 {curArr.length} / {opts.length}</span>}
      </legend>
      {showSearch && (
        <div className="mb-2.5">
          <SearchInput value={kw} onChange={setKw} placeholder="搜索权限或选项名称…" label={`搜索${field.label}`} />
        </div>
      )}
      <div className={cn("scroll-thin space-y-2.5 overflow-auto rounded-md", sep ? "max-h-72 border border-line bg-paper-2 p-2" : "max-h-48")}>
        {groups.map((g) => {
          const gVisible = g.items.filter((o) => match(o.label) || match(g.name));
          if (!gVisible.length) return null;
          if (field.type === "radio") {
            return (
              <div key={g.name || "all"} className="flex flex-wrap gap-x-5 gap-y-2 rounded-md bg-white px-2.5 py-2">
                {gVisible.map((o) => (
                  <label key={o.value} className="inline-flex min-h-6 cursor-pointer items-center gap-2 text-[13px] text-ink-800">
                    <input type="radio" name={field.key} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="size-4 accent-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500" />
                    <span>{o.label}</span>
                  </label>
                ))}
              </div>
            );
          }
          const allChecked = gVisible.every((o) => curArr.includes(o.value));
          const someChecked = gVisible.some((o) => curArr.includes(o.value));
          const toggleGroup = (on: boolean) => {
            const vals = new Set(g.items.map((o) => o.value));
            const next = on ? [...new Set([...curArr, ...vals])] : curArr.filter((x) => !vals.has(x));
            onChange(next);
          };
          return (
            <section key={g.name || "all"} className="rounded-md border border-line bg-white">
              {g.name && (
                <header className="flex items-center justify-between gap-2 border-b border-line bg-thead px-2.5 py-1.5">
                  <span className="text-xs font-semibold text-ink-700">{g.name} <span className="num font-normal text-ink-500">({g.items.filter((o) => curArr.includes(o.value)).length}/{g.items.length})</span></span>
                  <Checkbox ariaLabel={`全选${g.name}`} checked={allChecked} indeterminate={!allChecked && someChecked} onChange={toggleGroup} />
                </header>
              )}
              <div className="grid grid-cols-1 gap-x-3 gap-y-1.5 p-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {gVisible.map((o) => {
                  const shortLabel = sep && o.label.includes(sep) ? o.label.slice(o.label.indexOf(sep) + 1) : o.label;
                  return (
                    <div key={o.value} className="min-w-0" title={o.label}>
                      <Checkbox checked={curArr.includes(o.value)} label={<span className="block truncate text-xs">{shortLabel}</span>} onChange={(x) => onChange(x ? [...curArr, o.value] : curArr.filter((i) => i !== o.value))} />
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        {!groups.some((g) => g.items.some((o) => match(o.label) || match(g.name))) && (
          <div className="py-6 text-center text-xs text-ink-500"><Icon icon={Search} size="sm" className="mr-1 inline" />没有匹配的选项</div>
        )}
      </div>
      {field.hint && !error && <p className="mt-1.5 text-xs text-ink-500">{field.hint}</p>}
      {error && <p role="alert" className="mt-1.5 text-xs text-danger">{error}</p>}
    </fieldset>
  );
}

export function secretDialog(account: string, password: string): DialogSpec {
  return {
    title: "一次性初始密码",
    submitLabel: "我已记录",
    fields: [],
    note: (
      <>
        账号 <b className="num">{account}</b> 的初始密码为 <b className="num select-all rounded-sm bg-white px-1.5 py-0.5 text-ink-900">{password}</b>。仅显示这一次，24 小时内有效，首次登录须修改。
      </>
    ),
    onSubmit: () => true,
  };
}

export function MiniTable({ head, rows, empty = "暂无记录" }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) return <div className="rounded-md border border-dashed border-line-strong bg-paper-2 py-6 text-center text-xs text-ink-500">{empty}</div>;
  return (
    <div className="scroll-thin overflow-x-auto rounded-md border border-line">
      <table className="w-full text-left text-xs">
        <thead className="bg-thead text-ink-600">
          <tr>{head.map((h) => <th key={h} scope="col" className="whitespace-nowrap border-b border-line-strong px-2.5 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line hover:bg-paper-2">
              {r.map((c, j) => <td key={j} className="px-2.5 py-2 align-top leading-5 text-ink-800">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
