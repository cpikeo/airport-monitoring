/* 移动端办理表单：未提交内容按「业务+动作」保存在会话内，切换节点 / 页面不丢失 */
import { useEffect, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useApp } from "../store";
import { command } from "../lib/runway";
import { actions, checks, codes, emptyForm, earliestEntry, entryConfirmation, guidance, last, patrolReasons, positions, questions, reasons, species, units, display, type Action, type Bird, type Form, type Job, type Member } from "@/domain/runway";

const drafts = new Map<string, Form>();
const input = "block h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-base text-ink-900 outline-none focus:border-brand-500";

function Row({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-[13px] text-ink-600">{label}{required && <span className="text-danger"> *</span>}</div>
      {children}
    </div>
  );
}
function Chips({ options, value, onChange, multi }: { options: (string | [string, string])[]; value: string | string[]; onChange: (v: never) => void; multi?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const [v, label] = Array.isArray(o) ? o : [o, o];
        const on = multi ? (value as string[]).includes(v) : value === v;
        return (
          <button key={v} type="button" aria-pressed={on} onClick={() => onChange((multi ? (on ? (value as string[]).filter((x) => x !== v) : [...(value as string[]), v]) : v) as never)} className={`min-h-11 rounded-lg border px-4 text-sm ${on ? "border-brand-600 bg-brand-50 font-medium text-brand-700" : "border-line-strong bg-white text-ink-700"}`}>{label}</button>
        );
      })}
    </div>
  );
}
function Roster({ list, value, onChange, label }: { list: Member[]; value: string[]; onChange: (v: string[]) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const chosen = list.filter((m) => value.includes(m.id));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${input} !h-auto min-h-11 py-2.5 text-left`}>{chosen.length ? `已选 ${chosen.length}：${chosen.map((m) => m.name).join("、")}` : <span className="text-ink-400">请选择{label}</span>}</button>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-navy-950/45" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label={label} className="anim-pop mx-auto flex max-h-[75dvh] w-full max-w-[480px] flex-col rounded-t-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <input className={input} placeholder="按名称、单位、设备编号搜索" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="my-2 min-h-0 flex-1 overflow-auto">
              {list.filter((m) => `${m.name} ${m.unit ?? ""} ${m.device ?? ""}`.toLowerCase().includes(q.toLowerCase())).map((m) => (
                <label key={m.id} className="flex min-h-12 items-center gap-3 border-b border-line">
                  <input type="checkbox" className="size-5 accent-[#1f5bb5]" checked={value.includes(m.id)} onChange={(e) => onChange(e.target.checked ? [...value, m.id] : value.filter((x) => x !== m.id))} />
                  <span className="flex-1"><span className="block text-sm">{m.name}</span><span className="text-xs text-ink-500">{m.unit} · {m.device ?? "未绑定设备"}</span></span>
                </label>
              ))}
            </div>
            <button type="button" className="h-12 rounded-lg bg-brand-600 text-white" onClick={() => setOpen(false)}>确定（已选 {value.length}）</button>
          </div>
        </div>
      )}
    </>
  );
}
function Birds({ rows, onChange, label }: { rows: Bird[]; onChange: (v: Bird[]) => void; label: string }) {
  const set = (i: number, p: Partial<Bird>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <Row label={label}>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_72px_40px] gap-2 rounded-lg border border-line p-2">
            <select aria-label="鸟类名称" className={input} value={r.name} onChange={(e) => set(i, { name: e.target.value })}>{species.map((s) => <option key={s}>{s}</option>)}</select>
            <input aria-label="数量（只）" type="number" min={0} className={input} value={r.count} onChange={(e) => set(i, { count: e.target.value === "" ? "" : Number(e.target.value) })} />
            <button type="button" aria-label="删除" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="grid place-items-center text-danger"><Trash2 size={18} /></button>
            <input aria-label="说明" placeholder="说明" className={`${input} col-span-3`} value={r.note} onChange={(e) => set(i, { note: e.target.value })} />
          </div>
        ))}
        <button type="button" onClick={() => onChange([...rows, { name: species[0], count: 1, note: "" }])} className="flex h-11 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-sm text-brand-600"><Plus size={16} />添加明细</button>
      </div>
    </Row>
  );
}

export function ActionForm({ job, action, onDone }: { job?: Job; action: Action; onDone: (id?: string) => void }) {
  const { board, op } = useApp();
  const key = `${job?.id ?? "new"}:${action}`;
  const [f, setF] = useState<Form>(() => {
    const saved = drafts.get(key);
    if (saved) return saved;
    const base = emptyForm();
    if (job && ["pre", "direct"].includes(action)) {
      // 重提时带出原申请内容
      const prev = last(job, action)?.data;
      if (prev) Object.assign(base, prev, { start: "", end: "", people: job.people.map((p) => p.id), vehicles: job.vehicles.map((v) => v.id) });
    }
    if (["actual", "instruction", "exit", "handover"].includes(action)) base.time = board.now.slice(0, 16);
    return base;
  });
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => void drafts.set(key, f), [key, f]);
  const set = (p: Partial<Form>) => setF((o) => ({ ...o, ...p }));
  const now = board.now.slice(0, 16);
  const patrol = job?.patrol;
  const tower = job ? entryConfirmation(job) : undefined;
  const send = async () => {
    setConfirming(false);
    setBusy(true);
    const r = await op<{ id: string }>("runway.command", command(job, action, f), "已提交");
    setBusy(false);
    if (r !== false) {
      drafts.delete(key);
      onDone(typeof r === "object" ? r.id : undefined);
    }
  };
  const time = (label: string, k: "start" | "end" | "time", min?: string, max?: string) => (
    <Row label={label} required>
      <input aria-label={label} type="datetime-local" className={input} min={min} max={max} value={f[k]} onChange={(e) => set({ [k]: e.target.value.slice(0, 16) })} />
      {min && f[k] && f[k] < min && <p className="mt-1 text-xs text-danger">不能早于 {display(min)}</p>}
    </Row>
  );
  const note = (required?: boolean) => (
    <Row label="备注" required={required}><textarea className={`${input} !h-20 py-2`} maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} /></Row>
  );

  return (
    <div className="space-y-4">
      {action === "prep" && (
        <>
          <p className="rounded-lg bg-wash p-3 text-xs leading-5 text-ink-600">{guidance}</p>
          {questions.map((q, i) => <Row key={q} label={q} required><Chips options={["是", "否"]} value={f.answers[i]} onChange={(v: string) => set({ answers: f.answers.map((a, j) => (j === i ? v : a)) })} /></Row>)}
          {note()}
        </>
      )}
      {(action === "pre" || action === "direct") && (
        <>
          <Row label="申请单位" required><Chips options={units} value={f.unit} onChange={(v: string) => set({ unit: v })} /></Row>
          {f.unit === "其他" && <input className={input} placeholder="请填写单位" value={f.otherUnit} onChange={(e) => set({ otherUnit: e.target.value })} />}
          {patrol ? (
            <Row label="巡检原因（多选）" required><Chips multi options={patrolReasons} value={f.causes} onChange={(v: string[]) => set({ causes: v })} /></Row>
          ) : (
            <>
              <Row label="申请原因" required><Chips options={reasons} value={f.reason} onChange={(v: string) => set({ reason: v })} /></Row>
              {f.reason === "其他" && <input className={input} placeholder="请填写原因" value={f.otherReason} onChange={(e) => set({ otherReason: e.target.value })} />}
            </>
          )}
          {time("开始时间", "start", now)}
          {time("结束时间", "end", f.start || now)}
          <Row label="作业人员" required><Roster label="作业人员" list={board.people} value={f.people} onChange={(v) => set({ people: v })} /></Row>
          <Row label="作业车辆（选填）"><Roster label="作业车辆" list={board.vehicles} value={f.vehicles} onChange={(v) => set({ vehicles: v })} /></Row>
          {note()}
        </>
      )}
      {action === "linked" && job && (
        <>
          <p className="rounded-lg bg-wash p-3 text-xs leading-5 text-ink-600">已批准预申请：{job.unit} · {job.reason}<br />{display(job.start)} 至 {display(job.end)}</p>
          {time("申请进入时间", "time", now > job.start ? now : job.start, job.end)}
          {note()}
        </>
      )}
      {(action === "actual" || action === "instruction") && job && (
        <>
          <div className="rounded-lg border border-ok-line bg-ok-bg p-3 text-[13px] text-ok">塔台指令（只读）：{tower?.data.result === "同意" ? "同意进入跑道" : "—"}<div className="text-xs">{tower?.data.items?.join("、")} · {display(tower?.at)} {tower?.by}</div></div>
          {patrol && !last(job, "direction") && (
            <>
              <Row label="运行方向" required><Chips options={["19", "01"]} value={f.direction} onChange={(v: string) => set({ direction: v })} /></Row>
              <Row label="等待位置" required><Chips options={positions} value={f.position} onChange={(v: string) => set({ position: v })} /></Row>
            </>
          )}
          {time("实际进入时间", "time", earliestEntry(job), now)}
          {note()}
        </>
      )}
      {(action === "first" || action === "second") && <Row label="是否报告" required><Chips options={["是", "否"]} value={f.result} onChange={(v: string) => set({ result: v })} /></Row>}
      {(action === "birds" || action === "drive") && (
        <>
          <Birds label="发现鸟类（选填）" rows={f.seen} onChange={(v) => set({ seen: v })} />
          <Birds label="击杀鸟类（选填）" rows={f.killed} onChange={(v) => set({ killed: v })} />
          <Row label="是否将鸟类驱赶出飞行区（选填）"><Chips options={["是", "否"]} value={f.result} onChange={(v: string) => set({ result: f.result === v ? "" : v })} /></Row>
          {note()}
        </>
      )}
      {action === "exit" && job && (
        <>
          <Row label="检查结果" required><Chips multi options={checks} value={f.items} onChange={(v: string[]) => set({ items: v })} /></Row>
          {f.items.includes("其他") && <input className={input} placeholder="其他检查结果说明" value={f.detail} onChange={(e) => set({ detail: e.target.value })} />}
          <Row label="适航情况" required><Chips options={["是", "否"]} value={f.result} onChange={(v: string) => set({ result: v })} /></Row>
          {f.result === "否" && <Row label="不适航原因" required><input className={input} value={f.unsafe} onChange={(e) => set({ unsafe: e.target.value })} /></Row>}
          <Row label="跑道状况代码" required><Chips options={codes} value={f.code} onChange={(v: string) => set({ code: v })} /></Row>
          {time("实际退出时间", "time", job.entered, now)}
          {note()}
          <p className="text-xs text-warn">塔台确认退出前跑道保持锁定；超时不会自动续权。</p>
        </>
      )}
      {action === "handover" && job && (
        <>
          <Row label="移交或接收" required><Chips options={["移交", "接收"]} value={f.result} onChange={(v: string) => set({ result: v })} /></Row>
          {time("移交时间", "time", job.released, now)}
          {note()}
        </>
      )}
      <button type="button" disabled={busy} onClick={() => (action === "exit" ? setConfirming(true) : void send())} className="h-12 w-full rounded-lg bg-brand-600 text-base font-medium text-white disabled:opacity-50">{busy ? "提交中…" : `提交${actions[action]}`}</button>
      {confirming && job && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/50 p-6">
          <div role="alertdialog" aria-label="确认退出" className="w-full max-w-sm rounded-2xl bg-white p-5">
            <h3 className="text-base font-semibold">确认整批退出？</h3>
            <p className="mt-2 text-sm leading-6 text-ink-600">请确认全部 {job.people.length} 名人员、{job.vehicles.length} 台车辆已退出跑道。提交后等待塔台确认，确认前跑道保持锁定。</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" className="h-11 rounded-lg border border-line-strong" onClick={() => setConfirming(false)}>返回核对</button>
              <button type="button" className="h-11 rounded-lg bg-brand-600 text-white" onClick={() => void send()}>确认提交</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
