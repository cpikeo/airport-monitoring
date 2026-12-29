import { useState } from "react";
import { Plus } from "lucide-react";
import { display, done, duration, names, overdue, type Action } from "../lib/runway-domain";
import { Button, Drawer, Panel, Tabs } from "../components/ui";
import { cn } from "../utils/cn";
import { JobForm } from "./JobForm";
import { JobDetail, JobRow, StatePill, jobNo, useRunway } from "./JobViews";

type Filter = "all" | "review" | "active" | "done";

/** 后台：跑道进出申请与审批 / 场务巡检办理（与移动端、大屏同一状态机） */
export default function Workbench({ patrolOnly }: { patrolOnly?: boolean }) {
  const { jobs: all, lock, state, tone, nowMin, queues, rights } = useRunway();
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState<Action | null>(null);
  const jobs = all.filter((j) => (patrolOnly ? j.patrol : j.way));
  const match: Record<Filter, (j: (typeof jobs)[number]) => boolean> = {
    all: () => true,
    review: (j) => ["待预申请审批", "待进入审批", "待退出确认"].includes(j.state),
    active: (j) => !done(j),
    done: (j) => done(j),
  };
  const rows = jobs.filter(match[filter]);
  const create: [Action, string][] = patrolOnly
    ? rights.includes("patrol") ? [["create", "新建巡检"]] : []
    : rights.includes("apply") ? [["pre", "跑道预申请"], ...(rights.includes("direct") ? ([["direct", "直接申请"]] as [Action, string][]) : [])] : [];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <button
          onClick={() => lock && setOpen(lock.id)}
          className={cn("rounded-lg border bg-white p-4 text-left", tone === "danger" ? "border-danger-line" : "border-line")}
        >
          <div className="text-xs text-ink-500">跑道 01/19 当前状态</div>
          <div className={cn("mt-1 text-xl font-semibold", tone === "ok" ? "text-ok-dot" : tone === "warn" ? "text-warn" : "text-danger")}>{state}</div>
          <div className="mt-1 truncate text-xs text-ink-500">
            {lock ? `${lock.applicant} · ${names(lock.vehicles)}${overdue(lock, nowMin) ? ` · 超时 ${overdue(lock, nowMin)} 分钟` : lock.entered ? ` · 已占用 ${duration(lock.entered, nowMin)} 分钟` : ""}` : "当前无锁定作业"}
          </div>
        </button>
        {queues.map((q) => (
          <button key={q.key} onClick={() => (q.items[0] ? setOpen(q.items[0].id) : setFilter("review"))} className="rounded-lg border border-line bg-white p-4 text-left hover:border-line-strong">
            <div className="text-xs text-ink-500">{q.label}</div>
            <div className="num mt-1 text-2xl font-semibold text-ink-900">{q.items.length}</div>
            <div className="mt-1 truncate text-xs text-ink-500">{q.items[0] ? `最新：${q.items[0].applicant}` : "暂无待办"}</div>
          </button>
        ))}
      </div>
      <Panel
        title={patrolOnly ? "场务巡检业务" : "跑道进出申请"}
        extra={create.map(([a, label], i) => (
          <Button key={a} size="sm" icon={Plus} variant={i ? "secondary" : "primary"} onClick={() => setCreating(a)}>{label}</Button>
        ))}
      >
        <Tabs
          className="h-10 border-b border-line px-2"
          value={filter}
          onChange={setFilter}
          items={([["all", "全部"], ["review", "待审批"], ["active", "进行中"], ["done", "已结束"]] as [Filter, string][]).map(([key, label]) => ({ key, label, count: jobs.filter(match[key]).length }))}
        />
        {!rows.length && <p className="p-8 text-center text-[13px] text-ink-400">暂无记录</p>}
        <div className="hidden overflow-x-auto lg:block">
          {rows.length > 0 && (
            <table className="w-full min-w-[980px] text-[13px]">
              <thead className="bg-thead text-left text-xs text-ink-500">
                <tr>{["业务编号", "申请人 / 单位", "原因", "计划时段", "作业人员 / 车辆", "实际进入", "实际退出", "状态", ""].map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((j) => (
                  <tr key={j.id} className="border-t border-line hover:bg-paper-2">
                    <td className="num px-3 py-2.5">{jobNo(j)}<div className="text-[11px] text-ink-400">{j.patrol ? "场务巡检" : "跑道进出"} · {j.way || "准备中"}</div></td>
                    <td className="px-3">{j.applicant}<div className="text-[11px] text-ink-400">{j.unit || "—"}</div></td>
                    <td className="max-w-[140px] truncate px-3">{j.reason || "—"}</td>
                    <td className="num px-3">{j.start ? <>{display(j.start)}<div className="text-[11px] text-ink-400">至 {display(j.end)}</div></> : "—"}</td>
                    <td className="max-w-[180px] px-3"><div className="truncate">{names(j.people)}</div><div className="truncate text-[11px] text-ink-400">{names(j.vehicles)}</div></td>
                    <td className="num px-3">{j.entered?.slice(11) ?? "—"}</td>
                    <td className="num px-3">{j.left?.slice(11) ?? "—"}</td>
                    <td className="px-3"><StatePill job={j} /></td>
                    <td className="px-3"><Button size="sm" variant="ghost" onClick={() => setOpen(j.id)}>查看办理</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="lg:hidden">{rows.map((j) => <JobRow key={j.id} job={j} onClick={() => setOpen(j.id)} />)}</div>
      </Panel>
      <Drawer open={!!open} onClose={() => setOpen(null)} title="业务详情与办理">
        {open && <JobDetail key={open} jobId={open} onChange={setOpen} />}
      </Drawer>
      <Drawer open={!!creating} onClose={() => setCreating(null)} title="发起业务">
        {creating && <JobForm action={creating} onCancel={() => setCreating(null)} onDone={(id) => { setCreating(null); setOpen(id); }} />}
      </Drawer>
    </div>
  );
}
