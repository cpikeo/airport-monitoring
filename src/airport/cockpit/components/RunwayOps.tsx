import { useState } from "react";
import { PlaneTakeoff, X, Clock3 } from "lucide-react";
import { useApp } from "../../store";
import { JobDetail, ReviewForm, TerminateForm } from "../../components/JobViews";
import { TimeoutHistory } from "../../components/TimeoutHistory";
import { busyState, display, duration, overdue, review, screenReviews, stateLabel, type Review } from "@/domain/runway";

export type MonitorMode = "air" | "ground";
export type ZoneFlags = { A: boolean; B: boolean; C: boolean };
type Panel = Review | "status" | "timeout" | null;

/** 地图工具区：监测视图、空间分区、跑道状态与塔台三类待办 */
export function RunwayOps({ mode, onMode, zones, onZones, jobTarget, onJobClose, onLocate, planRules, onPlanRules }: { mode: MonitorMode; onMode: (m: MonitorMode) => void; zones: ZoneFlags; onZones: (z: ZoneFlags) => void; jobTarget: boolean; onJobClose: () => void; onLocate: () => void; planRules: boolean; onPlanRules: (v: boolean) => void }) {
  const { board } = useApp();
  const [panel, setPanel] = useState<Panel>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const now = board.now;
  const busy = busyState(board.lock, now);
  const late = board.lock ? overdue(board.lock, now) : 0;
  const open: Panel = jobTarget ? "status" : panel;
  const queue = open && open !== "status" && open !== "timeout" ? board.jobs.filter((j) => review(j) === open) : [];
  const current = open === "status" ? board.lock : queue.find((j) => j.id === picked) ?? queue[0];
  const close = () => { setPanel(null); onJobClose(); };
  return (
    <>
      <div className="ck-ops" role="toolbar" aria-label="监测视图与跑道业务">
        <div className="ck-seg" role="group" aria-label="监测视图">
          <button type="button" aria-pressed={mode === "air"} onClick={() => onMode("air")}>低空监测</button>
          <button type="button" aria-pressed={mode === "ground"} onClick={() => onMode("ground")}>地面监测</button>
        </div>
        <div className="ck-seg" role="group" aria-label="三维分区管控（示意）">
          {([["A", "+75m"], ["B", "+120m"], ["C", "+150m"]] as const).map(([k, h]) => (
            <button key={k} type="button" title={`${k} 区管控体积 · 示意，非公布净空面`} aria-pressed={zones[k]} onClick={() => onZones({ ...zones, [k]: !zones[k] })}>{k}<small>{h}</small></button>
          ))}
          <button type="button" title="已发布授权方案的空间规则" aria-pressed={planRules} onClick={() => onPlanRules(!planRules)}>方案规则</button>
        </div>
        <button type="button" className={`ck-rwy ${busy === "空闲" ? "free" : late ? "late" : "busy"}`} onClick={() => setPanel(open === "status" ? null : "status")}>
          <PlaneTakeoff size={15} />
          <b>01/19 {busy === "空闲" ? "空闲" : late ? `超时 ${late}′` : "占用"}</b>
          <small>{board.lock ? stateLabel(board.lock.state) : "无锁定业务"}</small>
        </button>
        {(Object.keys(screenReviews) as Review[]).map((k) => {
          const n = board.jobs.filter((j) => review(j) === k).length;
          return (
            <button key={k} type="button" className="ck-queue" aria-pressed={open === k} onClick={() => { setPicked(null); onJobClose(); setPanel(panel === k ? null : k); }}>
              {screenReviews[k]}
              {n > 0 && <em>{n > 99 ? "99+" : n}</em>}
            </button>
          );
        })}
        <button type="button" className="ck-queue" aria-pressed={open === "timeout"} onClick={() => setPanel(panel === "timeout" ? null : "timeout")} title="跑道超时历史"><Clock3 size={14} />超时历史</button>
      </div>
      {late > 0 && (
        <button type="button" className="ck-overtime" role="alert" onClick={() => setPanel("status")}>
          跑道占用超时 {late} 分钟 · {board.lock?.unit} {board.lock?.reason} · 保持锁定，超时不自动续权
        </button>
      )}
      {open && (
        <section className="ck-opspanel" role="dialog" aria-label="跑道业务">
          <header>
            <h3>{open === "status" ? "跑道占用详情" : open === "timeout" ? "跑道超时历史" : screenReviews[open]}</h3>
            <button type="button" aria-label="关闭" onClick={close}><X size={16} /></button>
          </header>
          <div className="ck-opsbody">
            {open === "timeout" ? (
              <div className="ck-light"><TimeoutHistory /></div>
            ) : (
              <>
                {open !== "status" && (
                  <ul>
                    {queue.map((j) => (
                      <li key={j.id}>
                        <button type="button" aria-pressed={current?.id === j.id} onClick={() => setPicked(j.id)}>
                          <b>{j.unit}</b>
                          <span>{j.reason}</span>
                          <small>计划 {display(j.start)}</small>
                        </button>
                      </li>
                    ))}
                    {!queue.length && <li className="empty">当前无可见待办</li>}
                  </ul>
                )}
                <div className="ck-light">
                  {current ? (
                    <>
                      {open === "status" && (
                        <div className="mb-2 flex items-center justify-between text-[13px]">
                          <span>状态：{busy}{current.entered && ` · 已占用 ${duration(current.entered, now)} 分钟`}</span>
                          <button type="button" className="rounded-md border border-line-strong px-2.5 py-1 text-xs" onClick={() => { close(); onLocate(); }}>在三维场景中定位</button>
                        </div>
                      )}
                      {review(current) && <div className="mb-3 rounded-md border border-line bg-paper-2 p-3"><ReviewForm key={current.id + current.state} job={current} /></div>}
                      <TerminateForm job={current} />
                      <JobDetail key={current.id} job={current} />
                    </>
                  ) : (
                    <p className="py-6 text-center text-[13px] text-ink-500">{open === "status" ? "跑道空闲" : "请选择记录"}</p>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      )}
    </>
  );
}
