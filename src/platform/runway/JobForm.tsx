import { useState, type FormEvent, type ReactNode } from "react";
import {
  actions, checks, codes, earliestEntry, emptyForm, entryChecks, exitChecks, guidance, last, minute,
  patrolReasons, positions, questions, reasons, species, units,
  type Action, type Bird, type Form, type Job,
} from "../lib/runway-domain";
import { useApp } from "../store";
import { Button, controlCls } from "../components/ui";
import { cn } from "../utils/cn";

export const demoMinute = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const offset = (s: string, m: number) => minute(Date.parse(s + "Z") + m * 60000 - 28800000);
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function Group({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-medium text-ink-600">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </legend>
      {children}
      {hint && <p className="mt-1 text-[11px] leading-4 text-ink-400">{hint}</p>}
    </fieldset>
  );
}

export function Choices({ options, value, onChange, multi }: {
  options: readonly string[] | { id: string; label: string; sub?: string }[];
  value: string | string[];
  onChange: (v: string & string[]) => void;
  multi?: boolean;
}) {
  const list = (options as (string | { id: string; label: string; sub?: string })[]).map((o) =>
    typeof o === "string" ? { id: o, label: o, sub: undefined } : o,
  );
  const selected = Array.isArray(value) ? value : [value];
  return (
    <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
      {list.map((o) => {
        const on = selected.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange((multi ? (on ? selected.filter((x) => x !== o.id) : [...selected.filter(Boolean), o.id]) : o.id) as string & string[])
            }
            className={cn(
              "min-h-9 rounded-md border px-3 py-1 text-[13px] transition-colors",
              on ? "border-brand-500 bg-brand-50 font-medium text-brand-700" : "border-line-strong bg-white text-ink-700",
            )}
          >
            {o.label}
            {o.sub && <span className="ml-1 text-[11px] text-ink-400">{o.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

function BirdRows({ label, rows, onChange }: { label: string; rows: Bird[]; onChange: (r: Bird[]) => void }) {
  const set = (i: number, patch: Partial<Bird>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <Group label={`${label}（选填）`}>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_80px_1fr_auto] gap-1.5">
            <select aria-label="鸟类" className={controlCls} value={r.name} onChange={(e) => set(i, { name: e.target.value })}>
              {species.map((s) => <option key={s}>{s}</option>)}
            </select>
            <input aria-label="数量" type="number" min={0} className={controlCls} value={r.count} onChange={(e) => set(i, { count: e.target.value === "" ? "" : Number(e.target.value) })} />
            <input aria-label="说明" placeholder="说明" maxLength={200} className={controlCls} value={r.note} onChange={(e) => set(i, { note: e.target.value })} />
            <Button size="sm" variant="ghost" onClick={() => onChange(rows.filter((_, k) => k !== i))}>删除</Button>
          </div>
        ))}
        <Button size="sm" onClick={() => onChange([...rows, { name: species[0], count: 1, note: "" }])}>添加鸟类</Button>
      </div>
    </Group>
  );
}

export function JobForm({ action, job, onDone, onCancel, initialResult }: {
  action: Action;
  job?: Job;
  onDone: (id: string) => void;
  onCancel: () => void;
  initialResult?: string;
}) {
  const { board, now, runwayCommand, user } = useApp();
  const nowMin = demoMinute(now);
  const [key] = useState(uid);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<Form>(() => {
    const base = emptyForm();
    const start = offset(nowMin, 5);
    const own = board.people.filter((p) => p.id === user.personId).map((p) => p.id);
    // 重提时带入原表单；已过期的计划时间需重新选择
    const prev = job && (action === "pre" || action === "direct") ? last(job, action)?.data : undefined;
    if (prev) return { ...base, ...prev, start: prev.start && prev.start >= start ? prev.start : start, end: prev.end && prev.end > start ? prev.end : offset(start, 60) };
    const earliest = job && (action === "instruction" || action === "actual") ? earliestEntry(job) : "";
    return {
      ...base,
      start,
      end: offset(start, 60),
      people: action === "review" || action === "linked" ? (job?.people.map((p) => p.id) ?? []) : own,
      vehicles: job?.vehicles.map((v) => v.id) ?? [],
      time: action === "linked" ? (job && job.start > start ? job.start : start) : earliest > nowMin ? earliest : nowMin,
      result: initialResult ?? "",
    };
  });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));

  const reviewKind = action === "review" && job ? (job.state === "待预申请审批" ? "pre" : job.state === "待进入审批" ? "entry" : "exit") : undefined;
  const needItems = reviewKind === "entry" ? entryChecks : reviewKind === "exit" ? exitChecks : undefined;
  const rejected = f.result === "不同意";
  const patrol = job?.patrol;
  const people = board.people.map((p) => ({ id: p.id, label: p.name, sub: p.device ?? "无工牌" }));
  const vehicles = board.vehicles.map((v) => ({ id: v.id, label: v.name, sub: v.device }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const id = await runwayCommand({ id: job?.id, version: job?.history.length, action, form: f, key });
    setBusy(false);
    if (id) onDone(id);
  }

  const datetime = (k: "start" | "end" | "time", label: string) => (
    <Group label={label} required>
      <input type="datetime-local" required className={cn(controlCls, "!h-10")} value={f[k]} onChange={(e) => set(k, e.target.value)} />
    </Group>
  );
  const text = (k: "note" | "otherUnit" | "otherReason" | "detail" | "unsafe", label: string, required = false) => (
    <Group label={label} required={required}>
      <textarea rows={2} maxLength={200} required={required} className={cn(controlCls, "!h-auto py-2")} value={f[k]} onChange={(e) => set(k, e.target.value)} />
    </Group>
  );
  const choice = (label: string, k: "unit" | "reason" | "result" | "code" | "direction" | "position", options: readonly string[], required = true) => (
    <Group label={label} required={required}>
      <Choices options={options} value={f[k]} onChange={(v) => set(k, v)} />
    </Group>
  );
  const multi = (label: string, k: "causes" | "items" | "people" | "vehicles", options: Parameters<typeof Choices>[0]["options"], required = true) => (
    <Group label={label} required={required}>
      <Choices multi options={options} value={f[k]} onChange={(v) => set(k, v)} />
    </Group>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <h3 className="text-[15px] font-semibold text-ink-900">{action === "review" && reviewKind === "exit" ? "退出跑道确认" : actions[action]}</h3>
      {action === "create" && <p className="text-[13px] text-ink-600">新建一条场务巡检任务，随后依次完成准备、申请、进入、检查、退出与移交。</p>}
      {action === "prep" && (
        <>
          {questions.map((q, i) => (
            <Group key={q} label={q} required>
              <Choices options={["是", "否"]} value={f.answers[i]} onChange={(v) => set("answers", f.answers.map((a, k) => (k === i ? v : a)))} />
            </Group>
          ))}
          <details className="rounded-md border border-line p-2.5 text-xs leading-5 text-ink-600"><summary className="cursor-pointer font-medium">检查说明</summary>{guidance}</details>
        </>
      )}
      {(action === "pre" || action === "direct") && (
        <>
          {choice("申请单位", "unit", units)}
          {f.unit === "其他" && text("otherUnit", "单位名称", true)}
          {patrol ? multi("巡检原因（多选）", "causes", patrolReasons) : choice("申请原因", "reason", reasons)}
          {!patrol && f.reason === "其他" && text("otherReason", "其他原因", true)}
          <div className="grid gap-3 sm:grid-cols-2">{datetime("start", "开始时间")}{datetime("end", "结束时间")}</div>
          {multi("作业人员", "people", people)}
          {multi("作业车辆", "vehicles", vehicles, false)}
          {text("note", "备注")}
        </>
      )}
      {action === "linked" && (
        <>
          <p className="text-[13px] text-ink-600">批准时段 {job!.start.replace("T", " ")} 至 {job!.end.replace("T", " ")}</p>
          {datetime("time", "申请进入时间")}
          {text("note", "备注")}
        </>
      )}
      {action === "review" && (
        <>
          {choice("审批结果", "result", reviewKind === "exit" ? ["确认退出", "不同意"] : ["同意", "不同意"])}
          {!rejected && needItems && multi("人工确认事项（须逐项）", "items", needItems)}
          {!rejected && needItems && multi("通报人员", "people", people)}
          {text("note", rejected ? "不同意原因" : "备注", rejected)}
        </>
      )}
      {(action === "instruction" || action === "actual") && job && (
        <>
          <p className="rounded-md bg-wash p-2.5 text-xs leading-5 text-ink-600">塔台进入指令同步自进入跑道申请确认。请在实际进入跑道后填写时间。系统记录不能替代现场塔台指令。</p>
          {patrol && !last(job, "direction") && choice("运行方向", "direction", ["19", "01"])}
          {patrol && !last(job, "direction") && choice("等待位置", "position", positions)}
          {datetime("time", "实际进入时间")}
          {text("note", "备注")}
        </>
      )}
      {(action === "first" || action === "second") && <>{choice("中心圆报告结果（已通报）", "result", ["是", "否"])}{text("note", "备注")}</>}
      {(action === "birds" || action === "drive") && (
        <>
          <BirdRows label="发现鸟类" rows={f.seen} onChange={(v) => set("seen", v)} />
          <BirdRows label="击杀鸟类" rows={f.killed} onChange={(v) => set("killed", v)} />
          {choice("是否将鸟类驱赶出飞行区（选填）", "result", ["是", "否"], false)}
          {text("note", "备注")}
        </>
      )}
      {action === "exit" && (
        <>
          <p className="text-[13px] text-ink-600">请确认全部人员和车辆已退出跑道。塔台确认前跑道保持锁定。</p>
          {patrol && multi("检查结果", "items", checks)}
          {patrol && f.items.includes("其他") && text("detail", "其他情况说明", true)}
          {patrol && choice("是否适航", "result", ["是", "否"])}
          {patrol && f.result === "否" && text("unsafe", "不适航原因", true)}
          {patrol && choice("跑道状况代码", "code", codes)}
          {datetime("time", "实际退出时间")}
          {text("note", "备注")}
        </>
      )}
      {action === "handover" && <>{choice("地面保护区", "result", ["移交", "接收"])}{datetime("time", "移交时间")}{text("note", "备注")}</>}
      {action === "terminate" && <>{choice("核实结果", "result", ["已核实未进入"])}{text("note", "终止原因", true)}</>}
      {(action === "withdraw" || action === "acknowledge") && (
        <>
          <p className="text-[13px] text-ink-600">{action === "withdraw" ? "撤回后可修改重提。退出申请撤回不会释放跑道占用。" : "确认结束该被拒绝的申请。"}</p>
          {text("note", "备注")}
        </>
      )}
      <div className="flex justify-end gap-2 border-t border-line pt-3">
        <Button onClick={onCancel} className="!h-10">取消</Button>
        <Button type="submit" variant="primary" className="!h-10 min-w-24" disabled={busy}>{busy ? "提交中…" : "确认提交"}</Button>
      </div>
    </form>
  );
}
