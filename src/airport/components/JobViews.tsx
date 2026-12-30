import { useState } from "react";
import { Desc, SectionTitle, Steps, Button, Checkbox, Tag, controlCls } from "./ui";
import { MiniTable } from "./forms";
import { Replay } from "./Replay";
import { jobTrack } from "../lib/track";
import { command, occupancy } from "../lib/runway";
import { useApp } from "../store";
import { boundDevices, canTerminate, display, done, entryChecks, exitChecks, last, names, overdue, review, screenReviews, stage, stateLabel, steps, total, type Job } from "@/domain/runway";

export function JobSteps({ job }: { job: Job }) {
  const cur = stage(job);
  const isDone = done(job);
  return (
    <div className="rounded-md border border-line bg-paper-2/60 px-3.5 py-3">
      <Steps
        items={steps.map((label, i) => ({
          title: label,
          status: isDone || i < cur ? "done" : i === cur ? "current" : "todo",
          desc: i === cur ? stateLabel(job.state) : isDone || i < cur ? "已完成" : undefined,
        }))}
      />
    </div>
  );
}

export function StateBadge({ job, now }: { job: Job; now: string }) {
  const tone = job.state.endsWith("不同意") ? "danger" : job.state === "占用中" ? "info" : job.state === "已完成" ? "ok" : job.state.includes("待") ? "warn" : "mute";
  const late = overdue(job, now);
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Tag tone={tone} dot>{stateLabel(job.state)}</Tag>
      {late > 0 && <Tag tone="danger">超时 {late} 分</Tag>}
    </span>
  );
}

export function StageRecords({ job }: { job: Job }) {
  return (
    <ol className="space-y-2">
      {job.history.map((h, i) => {
        const d = h.data;
        const extra = [
          d.result && `结果：${d.result}`, d.items?.length && `确认：${d.items.join("、")}`, h.names && `人员：${h.names}`, h.vehicles && `车辆：${h.vehicles}`,
          d.time && `时间：${display(d.time)}`, d.direction && `运行方向：${d.direction}`, d.position && `等待位置：${d.position}`,
          d.answers && `检查项：${d.answers.join(" / ")}`, d.code && `状况代码：${d.code}`, d.unsafe && `不适航原因：${d.unsafe}`, d.detail && `说明：${d.detail}`,
          d.seen?.length && `发现：${d.seen.map((b) => `${b.name}×${b.count}`).join("、")}`, d.killed?.length && `击杀：${d.killed.map((b) => `${b.name}×${b.count}`).join("、")}`,
          d.note && `备注：${d.note}`,
        ].filter(Boolean);
        return (
          <li key={i} className="relative border-l-2 border-brand-200 pl-3">
            <div className="text-[13px] font-medium text-ink-900">{h.label}</div>
            <div className="num text-[11px] text-ink-500">{display(h.at)} · {h.by} · {h.to ? stateLabel(h.to) : "—"}</div>
            {extra.length > 0 && <div className="mt-0.5 text-xs leading-5 text-ink-700">{extra.join("；")}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export function JobDetail({ job, sections = "all" }: { job: Job; sections?: "all" | "base" | "track" | "history" }) {
  const { board } = useApp();
  const [object, setObject] = useState("");
  const [range, setRange] = useState("全程");
  const now = board.now;
  const occ = occupancy(job, now);
  const objects = [...job.people, ...job.vehicles].map((m) => m.name);
  const target = object || objects[0];
  const end = job.released ?? job.left ?? now;
  const points = job.entered && target ? jobTrack(job.id + target, job.entered, end > job.entered ? end : job.entered) : [];
  const sliced = range === "前半段" ? points.slice(0, 21) : range === "后半段" ? points.slice(20) : points;
  const devices = boundDevices(job, board);
  return (
    <>
      {sections === "all" && <div className="mb-3"><JobSteps job={job} /></div>}
      {(sections === "all" || sections === "base") && (
        <>
          <SectionTitle>基本信息</SectionTitle>
          <Desc items={[
            { label: "业务类型 / 方式", value: `${job.patrol ? "场务巡检" : "普通作业"} · ${job.way || "准备阶段"}` }, { label: "业务状态", value: <StateBadge job={job} now={now} /> },
            { label: "申请人员", value: job.applicant }, { label: "申请单位", value: job.unit || "—" },
            { label: "申请原因", value: job.reason || "—", span: 2 }, { label: "创建时间", value: display(job.created) }, { label: "更新时间", value: display(job.updated) },
          ]} />
          <SectionTitle>作业与进出信息</SectionTitle>
          <Desc items={[
            { label: "作业人员", value: names(job.people) }, { label: "作业车辆", value: names(job.vehicles) },
            { label: "计划时段", value: job.start ? `${display(job.start)} 至 ${display(job.end)}` : "—", span: 2 },
            { label: "申请进入", value: display(last(job, "linked")?.data.time ?? (job.way === "直接申请" ? job.start : undefined)) }, { label: "申请备注", value: last(job, "linked")?.data.note ?? last(job, "pre")?.data.note ?? last(job, "direct")?.data.note ?? "—" },
            { label: "实际进入", value: display(job.entered) }, { label: "实际退出", value: display(job.left) },
          ]} />
          <SectionTitle>占用与授权</SectionTitle>
          <Desc items={[...Object.entries(occ).map(([label, value]) => ({ label, value })), { label: "关联设备", value: devices.join("、") || "—", span: 2 as const }]} />
          {job.patrol && (
            <>
              <SectionTitle>鸟情</SectionTitle>
              <Desc items={[{ label: "发现（只）", value: total(last(job, "birds")?.data.seen) ?? "—" }, { label: "击杀（只）", value: total(last(job, "birds")?.data.killed) ?? "—" }]} />
            </>
          )}
        </>
      )}
      {(sections === "all" || sections === "track") && (
        <>
          <SectionTitle>人员车辆轨迹 · SIMULATED</SectionTitle>
          {!board.actor.rights.includes("track") ? (
            <p className="text-xs text-ink-500">需「查看定位轨迹」权限。</p>
          ) : !job.entered ? (
            <p className="text-xs text-ink-500">尚无实际进入记录。</p>
          ) : (
            <>
              <div className="mb-2 flex flex-wrap gap-2">
                <select aria-label="对象" className={`${controlCls} !w-40`} value={target} onChange={(e) => setObject(e.target.value)}>{objects.map((o) => <option key={o}>{o}</option>)}</select>
                <select aria-label="时间段" className={`${controlCls} !w-32`} value={range} onChange={(e) => setRange(e.target.value)}>{["全程", "前半段", "后半段"].map((o) => <option key={o}>{o}</option>)}</select>
              </div>
              <Replay key={target + range} points={sliced} height={260} />
            </>
          )}
        </>
      )}
      {(sections === "all" || sections === "history") && (
        <>
          <SectionTitle>各阶段记录与业务时间轴</SectionTitle>
          <StageRecords job={job} />
        </>
      )}
    </>
  );
}

/** 塔台三类审批（后台与大屏共用） */
export function ReviewForm({ job, onDone, dark }: { job: Job; onDone?: () => void; dark?: boolean }) {
  const { board, op } = useApp();
  const kind = review(job);
  const [result, setResult] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  if (!kind) return <p className="text-xs opacity-70">该业务当前无需审批。</p>;
  if (!board.actor.rights.includes(kind)) return <p className="text-xs opacity-70">无「{screenReviews[kind]}」权限，仅可查看。</p>;
  const yes = kind === "exit" ? "确认退出" : "同意";
  const checks = kind === "entry" ? entryChecks : kind === "exit" ? exitChecks : [];
  const submit = async () => {
    setBusy(true);
    const ok = await op("runway.command", command(job, "review", { result, items, people, note }), `${screenReviews[kind]}已办理`);
    setBusy(false);
    if (ok !== false) onDone?.();
  };
  const text = dark ? "[&_button]:!text-[#dbe7f5]" : "";
  return (
    <div className={`space-y-3 ${text}`}>
      <div className="flex gap-4">
        {[yes, "不同意"].map((r) => <Checkbox key={r} checked={result === r} onChange={() => setResult(r)} label={r} />)}
      </div>
      {result === yes && checks.length > 0 && (
        <>
          <fieldset>
            <legend className="mb-1 text-xs opacity-70">塔台确认事项（逐项人工确认{kind === "exit" ? "；灯具仅记录，不控制设备" : kind === "entry" ? "；标识灯仅记录" : ""}）</legend>
            <div className="flex flex-col gap-1.5">{checks.map((c) => <Checkbox key={c} label={c} checked={items.includes(c)} onChange={(v) => setItems(v ? [...items, c] : items.filter((x) => x !== c))} />)}</div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-xs opacity-70">确认人员（已选 {people.length}）</legend>
            <div className="flex max-h-28 flex-wrap gap-x-3 gap-y-1.5 overflow-auto">{board.people.map((p) => <Checkbox key={p.id} label={p.name} checked={people.includes(p.id)} onChange={(v) => setPeople(v ? [...people, p.id] : people.filter((x) => x !== p.id))} />)}</div>
          </fieldset>
        </>
      )}
      <textarea className={`${controlCls} !h-16 py-2 ${dark ? "!bg-[#0b1f3a] !text-[#e6eef8] !border-white/15" : ""}`} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={result === "不同意" ? "不同意原因（必填，限 200 字）" : "备注（选填）"} />
      <Button variant="primary" disabled={!result || busy || (result === "不同意" && !note.trim())} onClick={() => void submit()}>{busy ? "提交中…" : "提交审批"}</Button>
    </div>
  );
}

export function TerminateForm({ job, onDone, dark }: { job: Job; onDone?: () => void; dark?: boolean }) {
  const { board, op } = useApp();
  const [ok, setOk] = useState(false);
  const [note, setNote] = useState("");
  if (!canTerminate(job, board.now) || !board.actor.rights.includes("entry")) return null;
  return (
    <div className="mt-3 space-y-2 rounded-md border border-danger-line p-3">
      <div className="text-[13px] font-semibold text-danger">未进入终止（超过批准时段且无实际进入记录）</div>
      <Checkbox checked={ok} onChange={setOk} label="已核实所有人员和车辆均未进入跑道" />
      <textarea className={`${controlCls} !h-14 py-2 ${dark ? "!bg-[#0b1f3a] !text-[#e6eef8]" : ""}`} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="终止原因（必填）" />
      <Button variant="danger" disabled={!ok || !note.trim()} onClick={async () => { if ((await op("runway.command", command(job, "terminate", { result: "已核实未进入", note }), "已终止并解锁")) !== false) onDone?.(); }}>终止并解除锁定</Button>
    </div>
  );
}
