import { useState } from "react";
import {
  actions, busyState, canTerminate, display, done, duration, last, locked, names, next, overdue, refused, review, stage, stateLabel, total,
  steps, type Action, type Job, type Step,
} from "../lib/runway-domain";
import { ROLE_DEFS } from "../lib/roles";
import { useApp } from "../store";
import { Button } from "../components/ui";
import { cn } from "../utils/cn";
import { JobForm, demoMinute } from "./JobForm";

export const jobNo = (j: Job) => `JOB-${j.id.slice(0, 6).toUpperCase()}`;
export const jobKind = (j: Job) => (j.patrol ? "场务巡检" : "跑道进出");

export function useRunway() {
  const { board, user, now } = useApp();
  const rights = ROLE_DEFS[user.role].rights;
  const nowMin = demoMinute(now);
  const lock = board.lock ?? undefined;
  const state = busyState(lock, nowMin);
  const tone: "ok" | "warn" | "danger" = !lock ? "ok" : overdue(lock, nowMin) ? "danger" : "warn";
  const queue = (s: string) => board.jobs.filter((j) => j.state === s);
  return {
    jobs: board.jobs, lock, state: state === "空闲" ? "跑道空闲" : stateLabel(state), tone, nowMin, rights, user,
    queues: [
      { key: "pre" as const, label: "预申请审批", items: queue("待预申请审批") },
      { key: "entry" as const, label: "进入跑道确认", items: queue("待进入审批") },
      { key: "exit" as const, label: "退出跑道确认", items: queue("待退出确认") },
    ],
  };
}

/** 当前身份在该业务上可办理的动作（服务端会再次校验） */
export function jobActions(j: Job, account: string, rights: string[], nowMin: string): Action[] {
  const out: Action[] = [];
  const r = review(j);
  if (r && rights.includes(r)) out.push("review");
  if (j.owner === account && rights.includes(j.patrol ? "patrol" : "apply") && !j.replacedBy) {
    const n = next(j);
    if (n) out.push(n);
    if (j.state === "准备中" && n === "pre" && rights.includes("direct")) out.push("direct");
    if (r) out.push("withdraw");
    if (refused(j)) out.push("acknowledge");
  }
  if (rights.includes("entry") && canTerminate(j, nowMin) && locked(j)) out.push("terminate");
  return out;
}

export function StatePill({ job }: { job: Job }) {
  const tone = job.state.endsWith("不同意") ? "text-danger bg-danger-bg border-danger-line"
    : done(job) ? "text-ink-500 bg-wash border-line"
    : review(job) || locked(job) ? "text-warn bg-warn-bg border-line-strong"
    : "text-brand-700 bg-brand-50 border-brand-200";
  return <span className={cn("inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium", tone)}>{stateLabel(job.state)}</span>;
}

export function JobRow({ job, onClick, active }: { job: Job; onClick: () => void; active?: boolean }) {
  return (
    <button onClick={onClick} className={cn("flex w-full items-start justify-between gap-3 border-b border-line px-3 py-2.5 text-left last:border-0", active ? "bg-brand-50" : "hover:bg-wash")}>
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium text-ink-900">{jobKind(job)} · {job.applicant}{job.reason ? ` · ${job.reason}` : ""}</span>
        <span className="num mt-0.5 block truncate text-[11px] text-ink-500">{jobNo(job)} · {job.start ? `${job.start.slice(5).replace("T", " ")} → ${job.end.slice(11)}` : display(job.created)}</span>
      </span>
      <StatePill job={job} />
    </button>
  );
}

const stepText = (e: Step) => {
  const d = e.data;
  const bits = [
    d.answers && `检查 ${d.answers.join(" / ")}`,
    d.result && `结果 ${d.result}`,
    d.direction && `运行方向 ${d.direction}`,
    d.position && `等待位置 ${d.position}`,
    d.time && `时间 ${display(d.time)}`,
    d.items?.length && d.items.join("、"),
    d.detail,
    d.unsafe && `不适航：${d.unsafe}`,
    d.code && `状况代码 ${d.code}`,
    d.seen && `发现鸟类 ${total(d.seen) || 0} 只`,
    d.killed && `击杀 ${total(d.killed) || 0} 只`,
    e.names && `通报 ${e.names}`,
    d.note,
  ];
  return bits.filter(Boolean).join(" · ");
};

export function JobDetail({ jobId, onChange }: { jobId: string; onChange?: (id: string) => void }) {
  const { jobs, user, rights, nowMin } = useRunway();
  const [form, setForm] = useState<Action | null>(null);
  const j = jobs.find((x) => x.id === jobId);
  if (!j) return <p className="p-6 text-center text-[13px] text-ink-400">记录不存在或当前身份无权查看</p>;
  const labels = j.patrol ? steps : ["预申请", "进入跑道", "退出跑道"];
  const current = j.patrol ? stage(j) : last(j, "exit") ? 2 : j.way === "直接申请" || last(j, "linked") ? 1 : 0;
  const available = jobActions(j, user.account, rights, nowMin);
  if (form)
    return <JobForm key={form + j.history.length} action={form} job={j} onCancel={() => setForm(null)} onDone={(id) => { setForm(null); onChange?.(id); }} />;
  const over = overdue(j, nowMin);
  const info: [string, string][] = [
    ["申请人", j.applicant], ["申请方式", j.way || "—"], ["单位", j.unit || "—"], ["原因", j.reason || "—"],
    ["计划时段", j.start ? `${display(j.start)} → ${display(j.end)}` : "—"], ["实际进入", display(j.entered)],
    ["实际退出", display(j.left)], ["占用时长", j.entered ? `${duration(j.entered, j.released ?? nowMin)} 分钟` : "—"],
    ["超时", over ? `${over} 分钟` : "无"], ["作业人员", names(j.people)], ["作业车辆", names(j.vehicles)],
  ];
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="num text-[13px] font-semibold text-ink-900">{jobNo(j)} · {jobKind(j)}</span>
        <StatePill job={j} />
      </div>
      <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${labels.length}, 1fr)` }}>
        {labels.map((l, i) => (
          <li key={l} className={cn("border-t-[3px] pt-1.5 text-[11px]", i <= current ? "border-brand-500 text-ink-900" : "border-line text-ink-400")}>{l}</li>
        ))}
      </ol>
      {available.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {available.map((a, i) => (
            <Button key={a} className="!h-10" variant={a === "terminate" ? "danger" : i === 0 && a !== "withdraw" ? "primary" : "secondary"} onClick={() => setForm(a)}>
              {a === "review" ? (review(j) === "exit" ? "办理退出确认" : "办理审批") : i === 0 && a !== "withdraw" ? `办理：${actions[a]}` : actions[a]}
            </Button>
          ))}
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {info.map(([k, v]) => (
          <div key={k} className={cn("min-w-0", (k === "计划时段" || k.startsWith("作业")) && "col-span-2")}>
            <dt className="text-[11px] text-ink-400">{k}</dt>
            <dd className={cn("break-words text-[13px]", k === "超时" && over ? "font-semibold text-danger" : "text-ink-800")}>{v}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h4 className="mb-2 text-xs font-semibold text-ink-600">办理记录</h4>
        <ol className="space-y-2.5 border-l border-line-strong pl-3">
          {[...j.history].reverse().map((e, i) => (
            <li key={i} className="text-[12px] leading-5">
              <div className="flex justify-between gap-2"><span className="font-medium text-ink-800">{e.label}</span><span className="num shrink-0 text-ink-400">{e.at.slice(5).replace("T", " ")}</span></div>
              <div className="text-ink-500">{e.by}{stepText(e) ? ` · ${stepText(e)}` : ""}</div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
