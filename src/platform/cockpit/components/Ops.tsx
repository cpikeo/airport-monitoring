import { useState } from "react";
import { duration, names, overdue, type Action } from "../../lib/runway-domain";
import { JobForm } from "../../runway/JobForm";
import { JobDetail, JobRow, useRunway } from "../../runway/JobViews";

/** 地图左上角的跑道状态：占用事实 + 三类塔台待办 */
export function RunwayState({ onOpen }: { onOpen: () => void }) {
  const { lock, state, tone, nowMin, queues } = useRunway();
  return (
    <button type="button" className={`ck-rwy is-${tone}`} onClick={onOpen} data-testid="runway-state">
      <span className="ck-rwy-head"><em>RWY 01/19</em><b>{state}</b></span>
      <span className="ck-rwy-sub">
        {lock
          ? `${lock.applicant} · ${names(lock.vehicles)} · ${overdue(lock, nowMin) ? `超时 ${overdue(lock, nowMin)} 分` : lock.entered ? `已占用 ${duration(lock.entered, nowMin)} 分` : `批准至 ${lock.end.slice(11)}`}`
          : "当前无锁定作业"}
      </span>
      <span className="ck-rwy-queue">
        {queues.map((q, i) => (
          <i key={q.key} className={q.items.length ? "has" : ""}><b>{q.items.length}</b>{["预申请", "进入确认", "退出确认"][i]}</i>
        ))}
      </span>
    </button>
  );
}

export function OpsTab() {
  const { jobs, queues, rights, lock } = useRunway();
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState<Action | null>(null);
  const active = jobs.filter((j) => queues.some((q) => q.items.includes(j)) || j.id === lock?.id);
  const selected = open ?? queues.flatMap((q) => q.items)[0]?.id ?? lock?.id ?? null;
  return (
    <div className="ck-ops">
      {queues.map((q) => (
        <section key={q.key}>
          <h4>{q.label}<em>{q.items.length}</em></h4>
          {q.items.map((j) => <JobRow key={j.id} job={j} active={selected === j.id} onClick={() => { setCreating(null); setOpen(j.id); }} />)}
        </section>
      ))}
      {lock && !active.some((j) => queues.some((q) => q.items.includes(j)) && j.id === lock.id) && (
        <section><h4>当前占用</h4><JobRow job={lock} active={selected === lock.id} onClick={() => { setCreating(null); setOpen(lock.id); }} /></section>
      )}
      {rights.includes("apply") && rights.includes("direct") && !creating && (
        <div className="px-3 py-2"><button type="button" className="ck-ops-new" onClick={() => setCreating("direct")}>＋ 直接申请</button></div>
      )}
      <div className="p-4">
        {creating ? (
          <JobForm action={creating} onCancel={() => setCreating(null)} onDone={(id) => { setCreating(null); setOpen(id); }} />
        ) : selected ? (
          <JobDetail key={selected} jobId={selected} onChange={setOpen} />
        ) : (
          <p className="py-6 text-center text-[13px] text-ink-400">暂无待办。申请提交后在此处理。</p>
        )}
      </div>
    </div>
  );
}
