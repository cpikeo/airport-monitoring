/* 移动端办理表单：未提交内容按「业务+动作」保存在会话内（内存 + sessionStorage），切换节点 / 刷新页面不丢失 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Plus, Trash2, X } from "lucide-react";
import { useApp } from "../store";
import { command } from "../lib/runway";
import { actions, checks, codes, emptyForm, earliestEntry, entryConfirmation, guidance, last, patrolReasons, positions, questions, reasons, species, units, display, type Action, type Bird, type Form, type Job, type Member } from "@/domain/runway";
import { cn } from "../utils/cn";

const drafts = new Map<string, Form>();
const SS_PREFIX = "am-m-draft:";

function readDraft(key: string): Form | undefined {
  const mem = drafts.get(key);
  if (mem) return mem;
  try {
    const raw = window.sessionStorage.getItem(SS_PREFIX + key);
    if (raw) return { ...emptyForm(), ...(JSON.parse(raw) as Partial<Form>) };
  } catch {
    // sessionStorage 不可用时退化为内存草稿
  }
  return undefined;
}

function writeDraft(key: string, f: Form) {
  drafts.set(key, f);
  try {
    window.sessionStorage.setItem(SS_PREFIX + key, JSON.stringify(f));
  } catch {
    // 忽略配额/隐私模式写入异常
  }
}

function clearDraft(key: string) {
  drafts.delete(key);
  try {
    window.sessionStorage.removeItem(SS_PREFIX + key);
  } catch {
    // 忽略异常
  }
}

const input = "block h-11 w-full rounded-lg border border-ctl-line bg-white px-3 text-base text-ink-900 outline-none transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-100";
const inputErr = "border-danger focus:border-danger focus:ring-danger-bg";

function Row({ label, required, error, fieldKey, children }: { label: string; required?: boolean; error?: string; fieldKey?: string; children: ReactNode }) {
  return (
    <div data-field={fieldKey ?? label} className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium text-ink-700">
        <span>{label}{required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}</span>
      </div>
      <div className={cn(error && fieldKey && !["start", "end", "time", "otherUnit", "otherReason", "detail", "unsafe"].includes(fieldKey) && "rounded-lg ring-1 ring-danger ring-offset-2")}>{children}</div>
      {error && (
        <p role="alert" className="mt-1.5 flex items-start gap-1 text-xs leading-4 text-danger">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

function Chips({ options, value, onChange, multi, label }: { options: (string | [string, string])[]; value: string | string[]; onChange: (v: never) => void; multi?: boolean; label?: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const [v, text] = Array.isArray(o) ? o : [o, o];
        const on = multi ? (value as string[]).includes(v) : value === v;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onChange((multi ? (on ? (value as string[]).filter((x) => x !== v) : [...(value as string[]), v]) : v) as never)}
            className={`min-h-11 rounded-lg border px-4 text-sm transition-colors active:scale-[0.99] ${on ? "border-brand-600 bg-brand-50 font-medium text-brand-700" : "border-ctl-line bg-white text-ink-700 hover:bg-wash"}`}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

function Roster({ list, value, onChange, label }: { list: Member[]; value: string[]; onChange: (v: string[]) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const chosen = list.filter((m) => value.includes(m.id));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${input} !h-auto min-h-11 py-2.5 text-left`}>
        {chosen.length ? <span>{`已选 ${chosen.length}：${chosen.map((m) => m.name).join("、")}`}</span> : <span className="text-ink-500">请选择{label}</span>}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-navy-950/45" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label={label} className="mx-auto flex max-h-[80dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-2xl bg-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h3 className="text-[15px] font-semibold text-ink-900">选择{label}</h3>
                <p className="text-xs text-ink-500">已选 {value.length} 人/台</p>
              </div>
              <button type="button" aria-label="关闭" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-md text-ink-500 hover:bg-wash"><X size={18} /></button>
            </div>
            <div className="shrink-0 px-4 pt-3">
              <input aria-label={`搜索${label}`} className={input} placeholder="按名称、单位、设备编号搜索" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="mx-4 my-2 min-h-0 flex-1 overflow-auto rounded-md border border-line">
              {list.filter((m) => `${m.name} ${m.unit ?? ""} ${m.device ?? ""}`.toLowerCase().includes(q.toLowerCase())).map((m) => (
                <label key={m.id} className="flex min-h-12 items-center gap-3 border-b border-line px-3 last:border-b-0 hover:bg-wash">
                  <input type="checkbox" className="size-5 shrink-0 accent-[#1b4b95]" checked={value.includes(m.id)} onChange={(e) => onChange(e.target.checked ? [...value, m.id] : value.filter((x) => x !== m.id))} />
                  <span className="min-w-0 flex-1 py-2"><span className="block text-sm font-medium text-ink-900">{m.name}</span><span className="block truncate text-xs text-ink-500">{m.unit} · {m.device ?? "未绑定设备"}</span></span>
                </label>
              ))}
              {!list.length && <p className="py-8 text-center text-xs text-ink-500">暂无可选名单</p>}
            </div>
            <div className="flex shrink-0 gap-2.5 border-t border-line px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              {value.length > 0 && <button type="button" className="h-11 shrink-0 rounded-lg border border-ctl-line px-4 text-sm text-ink-700" onClick={() => onChange([])}>清空</button>}
              <button type="button" className="h-11 flex-1 rounded-lg bg-brand-600 text-[15px] font-medium text-white active:bg-brand-700" onClick={() => setOpen(false)}>确定（已选 {value.length}）</button>
            </div>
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
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_72px_40px] gap-2 rounded-lg border border-line bg-paper-2 p-2">
            <select aria-label="鸟类名称" className={input} value={r.name} onChange={(e) => set(i, { name: e.target.value })}>{species.map((s) => <option key={s}>{s}</option>)}</select>
            <input aria-label="数量（只）" type="number" min={0} className={input} value={r.count} onChange={(e) => set(i, { count: e.target.value === "" ? "" : Number(e.target.value) })} />
            <button type="button" aria-label="删除" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="grid place-items-center rounded-md text-danger hover:bg-danger-bg"><Trash2 size={18} /></button>
            <input aria-label="说明" placeholder="说明（选填）" className={`${input} col-span-3`} value={r.note} onChange={(e) => set(i, { note: e.target.value })} />
          </div>
        ))}
        <button type="button" onClick={() => onChange([...rows, { name: species[0], count: 1, note: "" }])} className="flex min-h-11 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-ctl-line bg-white text-sm text-brand-700 hover:bg-brand-50"><Plus size={16} />添加明细</button>
      </div>
    </Row>
  );
}

/** 前端预校验：规则与 src/domain/runway.ts transition 保持一致，用于在字段旁即时定位错误 */
export function validateAction(action: Action, f: Form, ctx: { now: string; job?: Job }): Record<string, string> {
  const e: Record<string, string> = {};
  const { now, job } = ctx;
  if (action === "prep") {
    for (let i = 0; i < questions.length; i++) {
      if (!["是", "否"].includes(f.answers[i])) e[`ans:${i}`] = "请完成全部三项检查";
    }
  }
  if (action === "pre" || action === "direct") {
    if (!units.includes(f.unit)) e.unit = "请选择申请单位";
    else if (f.unit === "其他" && !f.otherUnit.trim()) e.otherUnit = "请填写单位（其他）";
    if (job?.patrol) {
      if (!f.causes.length) e.causes = "请选择巡检原因";
    } else if (!reasons.includes(f.reason)) e.reason = "请选择申请原因";
    if (f.reason === "其他" && !job?.patrol && !f.otherReason.trim()) e.otherReason = "请填写原因（其他）";
    if (!f.start) e.start = "请选择开始时间";
    else if (f.start < now) e.start = "开始时间不能早于当前时间";
    if (!f.end) e.end = "请选择结束时间";
    else if (f.start && f.end <= f.start) e.end = "结束时间须晚于开始时间";
    if (!f.people.length) e.people = "请选择作业人员";
  }
  if (action === "linked" && job) {
    if (!f.time) e.time = "请选择有效日期和时间";
    else if (f.time < (now > job.start ? now : job.start) || f.time >= job.end) e.time = "申请进入时间不能早于当前时间，且须在批准时段内";
  }
  if ((action === "actual" || action === "instruction") && job) {
    if (job.patrol && !last(job, "direction")) {
      if (!["19", "01"].includes(f.direction)) e.direction = "请选择运行方向";
      if (!positions.includes(f.position)) e.position = "请选择等待位置";
    }
    const minT = earliestEntry(job);
    if (!f.time) e.time = "请选择有效日期和时间";
    else if (f.time < minT || f.time > now || f.time >= job.end) e.time = "实际进入时间应在批准时段内，不早于确认和当前时间";
  }
  if ((action === "first" || action === "second") && !["是", "否"].includes(f.result)) e.result = "请选择是否报告";
  if (action === "exit" && job) {
    if (!f.items.length) e.items = "请选择检查结果";
    if (f.items.includes("其他") && !f.detail.trim()) e.detail = "请填写其他检查结果说明";
    if (!["是", "否"].includes(f.result)) e.result = "请选择适航情况";
    if (f.result === "否" && !f.unsafe.trim()) e.unsafe = "请填写不适航原因";
    if (!codes.includes(f.code)) e.code = "请选择跑道状况代码";
    if (!f.time) e.time = "请选择有效日期和时间";
    else if ((job.entered && f.time < job.entered) || f.time > now) e.time = "退出时间不得早于进入或晚于当前时间";
  }
  if (action === "handover" && job) {
    if (!["移交", "接收"].includes(f.result)) e.result = "请选择移交或接收";
    if (!f.time) e.time = "请选择有效日期和时间";
    else if ((job.released && f.time < job.released) || f.time > now) e.time = "移交时间不得早于退出确认或晚于当前时间";
  }
  return e;
}

export function ActionForm({ job, action, onDone }: { job?: Job; action: Action; onDone: (id?: string) => void }) {
  const { board, op } = useApp();
  const key = `${job?.id ?? "new"}:${action}`;
  const [f, setF] = useState<Form>(() => {
    const saved = readDraft(key);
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
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => writeDraft(key, f), [key, f]);

  const set = (p: Partial<Form>, clearKeys?: string[]) => {
    setF((o) => ({ ...o, ...p }));
    if (clearKeys) {
      setErrors((old) => {
        const next = { ...old };
        clearKeys.forEach((k) => Object.keys(next).forEach((ek) => { if (ek === k || ek.startsWith(`${k}:`)) delete next[ek]; }));
        return next;
      });
    }
  };
  const now = board.now.slice(0, 16);
  const patrol = job?.patrol;
  const tower = job ? entryConfirmation(job) : undefined;

  const send = async () => {
    setConfirming(false);
    setBusy(true);
    const r = await op<{ id: string }>("runway.command", command(job, action, f), "已提交");
    setBusy(false);
    if (r !== false) {
      clearDraft(key);
      onDone(typeof r === "object" ? r.id : undefined);
    }
  };

  const submit = () => {
    if (busy) return;
    const errs = validateAction(action, f, { now, job });
    setErrors(errs);
    const firstKey = Object.keys(errs)[0];
    if (firstKey) {
      const root = rootRef.current;
      const box = root?.querySelector<HTMLElement>(`[data-field="${CSS.escape(firstKey)}"]`);
      box?.scrollIntoView({ block: "center", behavior: "smooth" });
      window.setTimeout(() => box?.querySelector<HTMLElement>("button, input, select, textarea")?.focus({ preventScroll: true }), 80);
      return;
    }
    if (action === "exit") setConfirming(true);
    else void send();
  };

  const time = (label: string, k: "start" | "end" | "time", min?: string, max?: string) => (
    <Row label={label} required error={errors[k]} fieldKey={k}>
      <input aria-label={label} aria-invalid={errors[k] ? true : undefined} type="datetime-local" className={cn(input, errors[k] && inputErr)} min={min} max={max} value={f[k]} onChange={(e) => set({ [k]: e.target.value.slice(0, 16) }, [k])} />
    </Row>
  );
  const note = (required?: boolean) => (
    <Row label="备注" required={required}>
      <textarea aria-label="备注" className={`${input} !h-20 py-2.5`} maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} />
      <div className="mt-1 text-right text-[11px] text-ink-400"><span className="num">{f.note.length}</span>/200</div>
    </Row>
  );

  return (
    <div ref={rootRef} className="space-y-4">
      <div className="flex items-center justify-between text-[11px] text-ink-500">
        <span>带 <span className="text-danger">*</span> 为必填项</span>
        <span className="text-ink-400">草稿自动保留</span>
      </div>

      {action === "prep" && (
        <>
          <p className="rounded-lg bg-wash p-3 text-xs leading-5 text-ink-600">{guidance}</p>
          {questions.map((q, i) => (
            <Row key={q} label={q} required error={errors[`ans:${i}`]} fieldKey={`ans:${i}`}>
              <Chips label={q} options={["是", "否"]} value={f.answers[i]} onChange={(v: string) => set({ answers: f.answers.map((a, j) => (j === i ? v : a)) }, [`ans:${i}`])} />
            </Row>
          ))}
          {note()}
        </>
      )}
      {(action === "pre" || action === "direct") && (
        <>
          <Row label="申请单位" required error={errors.unit} fieldKey="unit">
            <Chips label="申请单位" options={units} value={f.unit} onChange={(v: string) => set({ unit: v }, ["unit"])} />
          </Row>
          {f.unit === "其他" && (
            <Row label="其他申请单位" required error={errors.otherUnit} fieldKey="otherUnit">
              <input aria-label="其他申请单位" className={cn(input, errors.otherUnit && inputErr)} placeholder="请填写单位" value={f.otherUnit} onChange={(e) => set({ otherUnit: e.target.value }, ["otherUnit"])} />
            </Row>
          )}
          {patrol ? (
            <Row label="巡检原因（多选）" required error={errors.causes} fieldKey="causes">
              <Chips label="巡检原因" multi options={patrolReasons} value={f.causes} onChange={(v: string[]) => set({ causes: v }, ["causes"])} />
            </Row>
          ) : (
            <>
              <Row label="申请原因" required error={errors.reason} fieldKey="reason">
                <Chips label="申请原因" options={reasons} value={f.reason} onChange={(v: string) => set({ reason: v }, ["reason"])} />
              </Row>
              {f.reason === "其他" && (
                <Row label="其他申请原因" required error={errors.otherReason} fieldKey="otherReason">
                  <input aria-label="其他申请原因" className={cn(input, errors.otherReason && inputErr)} placeholder="请填写原因" value={f.otherReason} onChange={(e) => set({ otherReason: e.target.value }, ["otherReason"])} />
                </Row>
              )}
            </>
          )}
          {time("开始时间", "start", now)}
          {time("结束时间", "end", f.start || now)}
          <Row label="作业人员" required error={errors.people} fieldKey="people">
            <Roster label="作业人员" list={board.people} value={f.people} onChange={(v) => set({ people: v }, ["people"])} />
          </Row>
          <Row label="作业车辆（选填）"><Roster label="作业车辆" list={board.vehicles} value={f.vehicles} onChange={(v) => set({ vehicles: v })} /></Row>
          {note()}
        </>
      )}
      {action === "linked" && job && (
        <>
          <p className="rounded-lg bg-wash p-3 text-xs leading-5 text-ink-600">已批准预申请：{job.unit} · {job.reason}<br /><span className="num">{display(job.start)} 至 {display(job.end)}</span></p>
          {time("申请进入时间", "time", now > job.start ? now : job.start, job.end)}
          {note()}
        </>
      )}
      {(action === "actual" || action === "instruction") && job && (
        <>
          <div className="rounded-lg border border-ok-line bg-ok-bg p-3 text-[13px] text-ok">塔台指令（只读）：{tower?.data.result === "同意" ? "同意进入跑道" : "—"}<div className="text-xs">{tower?.data.items?.join("、")} · {display(tower?.at)} {tower?.by}</div></div>
          {patrol && !last(job, "direction") && (
            <>
              <Row label="运行方向" required error={errors.direction} fieldKey="direction"><Chips label="运行方向" options={["19", "01"]} value={f.direction} onChange={(v: string) => set({ direction: v }, ["direction"])} /></Row>
              <Row label="等待位置" required error={errors.position} fieldKey="position"><Chips label="等待位置" options={positions} value={f.position} onChange={(v: string) => set({ position: v }, ["position"])} /></Row>
            </>
          )}
          {time("实际进入时间", "time", earliestEntry(job), now)}
          {note()}
        </>
      )}
      {(action === "first" || action === "second") && <Row label="是否报告" required error={errors.result} fieldKey="result"><Chips label="是否报告" options={["是", "否"]} value={f.result} onChange={(v: string) => set({ result: v }, ["result"])} /></Row>}
      {(action === "birds" || action === "drive") && (
        <>
          <Birds label="发现鸟类（选填）" rows={f.seen} onChange={(v) => set({ seen: v })} />
          <Birds label="击杀鸟类（选填）" rows={f.killed} onChange={(v) => set({ killed: v })} />
          <Row label="是否将鸟类驱赶出飞行区（选填）"><Chips label="是否将鸟类驱赶出飞行区" options={["是", "否"]} value={f.result} onChange={(v: string) => set({ result: f.result === v ? "" : v })} /></Row>
          {note()}
        </>
      )}
      {action === "exit" && job && (
        <>
          <Row label="检查结果" required error={errors.items} fieldKey="items"><Chips label="检查结果" multi options={checks} value={f.items} onChange={(v: string[]) => set({ items: v }, ["items"])} /></Row>
          {f.items.includes("其他") && (
            <Row label="其他检查结果说明" required error={errors.detail} fieldKey="detail">
              <input aria-label="其他检查结果说明" className={cn(input, errors.detail && inputErr)} placeholder="其他检查结果说明" value={f.detail} onChange={(e) => set({ detail: e.target.value }, ["detail"])} />
            </Row>
          )}
          <Row label="适航情况" required error={errors.result} fieldKey="result"><Chips label="适航情况" options={["是", "否"]} value={f.result} onChange={(v: string) => set({ result: v }, ["result", "unsafe"])} /></Row>
          {f.result === "否" && <Row label="不适航原因" required error={errors.unsafe} fieldKey="unsafe"><input aria-label="不适航原因" className={cn(input, errors.unsafe && inputErr)} value={f.unsafe} onChange={(e) => set({ unsafe: e.target.value }, ["unsafe"])} /></Row>}
          <Row label="跑道状况代码" required error={errors.code} fieldKey="code"><Chips label="跑道状况代码" options={codes} value={f.code} onChange={(v: string) => set({ code: v }, ["code"])} /></Row>
          {time("实际退出时间", "time", job.entered, now)}
          {note()}
          <p className="rounded-md bg-warn-bg px-3 py-2 text-xs leading-5 text-warn">塔台确认退出前跑道保持锁定；超时不会自动续权。</p>
        </>
      )}
      {action === "handover" && job && (
        <>
          <Row label="移交或接收" required error={errors.result} fieldKey="result"><Chips label="移交或接收" options={["移交", "接收"]} value={f.result} onChange={(v: string) => set({ result: v }, ["result"])} /></Row>
          {time("移交时间", "time", job.released, now)}
          {note()}
        </>
      )}

      {/* 底部提交栏：非根视图已隐藏底部导航，吸附在安全区之上，不遮挡表单 */}
      <div className="sticky bottom-0 z-10 -mx-4 -mb-4 border-t border-line bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {Object.keys(errors).length > 0 && (
          <p role="alert" className="mb-2 text-center text-xs text-danger">请检查上方标红字段（共 {Object.keys(errors).length} 处）</p>
        )}
        <button type="button" disabled={busy} onClick={submit} className="h-12 w-full rounded-lg bg-brand-600 text-base font-medium text-white shadow-sm transition-colors hover:bg-brand-700 active:bg-brand-800 disabled:opacity-50">
          {busy ? "提交中…" : `提交${actions[action]}`}
        </button>
      </div>

      {confirming && job && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/50 p-6">
          <div role="alertdialog" aria-modal="true" aria-label="确认退出" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-pop">
            <h3 className="text-base font-semibold text-ink-900">确认整批退出？</h3>
            <p className="mt-2 text-sm leading-6 text-ink-600">请确认全部 {job.people.length} 名人员、{job.vehicles.length} 台车辆已退出跑道。提交后等待塔台确认，确认前跑道保持锁定。</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" className="h-11 rounded-lg border border-ctl-line text-sm text-ink-800" onClick={() => setConfirming(false)}>返回核对</button>
              <button type="button" disabled={busy} className="h-11 rounded-lg bg-brand-600 text-sm font-medium text-white disabled:opacity-50" onClick={() => void send()}>{busy ? "提交中…" : "确认提交"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
