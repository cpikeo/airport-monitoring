import { useState, type ReactNode } from "react";
import { Button, Checkbox, Field, Input, Modal, Select, controlCls } from "./ui";

export interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "select" | "textarea" | "date" | "time" | "password" | "number" | "checks" | "radio" | "check";
  options?: (string | { value: string; label: string })[];
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
  wide?: boolean;
  show?: (v: Values) => boolean;
}
export type Values = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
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

/** 后台统一的表单 / 二次确认对话框 */
export function FormDialog({ spec, onClose }: { spec: DialogSpec | null; onClose: () => void }) {
  if (!spec) return null;
  return <Body key={spec.title} spec={spec} onClose={onClose} />;
}

function Body({ spec, onClose }: { spec: DialogSpec; onClose: () => void }) {
  const fields = spec.fields ?? [];
  const [v, setV] = useState<Values>(() => ({
    ...Object.fromEntries(fields.map((f) => [f.key, f.type === "checks" ? [] : f.type === "check" ? false : ""])),
    ...spec.initial,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: string, x: unknown) => setV((o) => ({ ...o, [k]: x }));
  const visible = fields.filter((f) => !f.show || f.show(v));

  const submit = async () => {
    const missing = visible.find((f) => f.required && (Array.isArray(v[f.key]) ? !v[f.key].length : !String(v[f.key] ?? "").trim()));
    if (missing) return setError(`请填写或选择「${missing.label}」`);
    setError("");
    setBusy(true);
    const ok = await spec.onSubmit(v);
    setBusy(false);
    if (ok !== false) onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={spec.title}
      width={spec.width ?? (fields.length > 4 ? 620 : 440)}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" disabled={busy} onClick={() => void submit()} className={spec.danger ? "!bg-danger !border-danger" : ""}>
            {busy ? "提交中…" : (spec.submitLabel ?? "确定")}
          </Button>
        </>
      }
    >
      <div className="max-h-[68vh] overflow-auto pr-1">
        {spec.note && <div className="mb-3 text-[13px] leading-6 text-ink-600">{spec.note}</div>}
        <div className={fields.length > 4 ? "grid gap-x-4 gap-y-3 sm:grid-cols-2" : "space-y-3"}>
          {visible.map((f) => {
            const wide = f.wide || f.type === "textarea" || f.type === "checks" ? "sm:col-span-2" : "";
            let control: ReactNode;
            if (f.type === "select")
              control = <Select options={f.options ?? []} value={v[f.key]} onChange={(x) => set(f.key, x)} placeholder="请选择" disabled={f.disabled} />;
            else if (f.type === "textarea")
              control = <textarea className={`${controlCls} !h-20 py-2`} maxLength={200} value={v[f.key]} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />;
            else if (f.type === "check")
              return (
                <div key={f.key} className={`${wide} self-end pb-1.5`}>
                  <Checkbox checked={!!v[f.key]} onChange={(x) => set(f.key, x)} label={f.placeholder ?? f.label} />
                </div>
              );
            else if (f.type === "checks" || f.type === "radio")
              return (
                <fieldset key={f.key} className={wide}>
                  <legend className="mb-1.5 text-xs font-medium text-ink-600">
                    {f.label}
                    {f.required && <span className="text-danger"> *</span>}
                  </legend>
                  <div className="flex max-h-44 flex-wrap gap-x-4 gap-y-2 overflow-auto">
                    {(f.options ?? []).map((o) => {
                      const value = typeof o === "string" ? o : o.value;
                      const on = f.type === "radio" ? v[f.key] === value : (v[f.key] as string[]).includes(value);
                      return <Checkbox key={value} checked={on} label={typeof o === "string" ? o : o.label} onChange={(x) => set(f.key, f.type === "radio" ? value : x ? [...v[f.key], value] : (v[f.key] as string[]).filter((i) => i !== value))} />;
                    })}
                  </div>
                </fieldset>
              );
            else control = <Input type={f.type ?? "text"} value={v[f.key]} placeholder={f.placeholder} disabled={f.disabled} onChange={(e) => set(f.key, e.target.value)} />;
            return (
              <div key={f.key} className={wide}>
                <Field label={f.label} required={f.required}>
                  {control}
                </Field>
              </div>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-xs text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

/** 一次性初始密码展示 */
export function secretDialog(account: string, password: string): DialogSpec {
  return {
    title: "一次性初始密码",
    submitLabel: "我已记录",
    note: (
      <>
        账号 <b className="num">{account}</b> 的初始密码为 <b className="num select-all text-ink-900">{password}</b>。仅显示这一次，24 小时内有效，首次登录须修改。
      </>
    ),
    onSubmit: () => true,
  };
}

/** 抽屉内的简表 */
export function MiniTable({ head, rows, empty = "暂无记录" }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) return <div className="rounded-md border border-line py-6 text-center text-xs text-ink-400">{empty}</div>;
  return (
    <div className="scroll-thin overflow-auto rounded-md border border-line">
      <table className="w-full text-left text-xs">
        <thead className="bg-thead text-ink-600">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-2.5 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((c, j) => <td key={j} className="px-2.5 py-2 align-top text-ink-800">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
