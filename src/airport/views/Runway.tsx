import { ArrowUpRight, ClipboardCheck, PlaneTakeoff } from "lucide-react";
import { ListPage, type Column, type FilterDef } from "../components/ListPage";
import { DateTime, TwoLine } from "../components/cells";
import { Button, Icon } from "../components/ui";
import { cn } from "../utils/cn";
import { JobDetail, JobSteps, ReviewForm, StateBadge, TerminateForm } from "../components/JobViews";
import { TimeoutHistory } from "../components/TimeoutHistory";
import { useApp } from "../store";
import { display, done, last, names, overdue, review, stage, stateLabel, states, steps, total, type Job } from "@/domain/runway";
import { navigateWithTab } from "../lib/router";

function filtersFor(patrol: boolean): FilterDef<Job>[] {
  return [
    patrol
      ? { kind: "select", key: "stage", label: "巡检阶段", options: steps, match: (j, v) => steps[stage(j)] === v }
      : { kind: "select", key: "type", label: "业务类型", options: ["普通作业", "场务巡检"], match: (j, v) => j.patrol === (v === "场务巡检") },
    { kind: "select", key: "state", label: "业务状态", options: states.map(stateLabel), match: (j, v) => stateLabel(j.state) === v },
    { kind: "select", key: "unit", label: "申请单位", options: units, match: (j, v) => (v === "其他" ? !units.slice(0, 3).includes(j.unit) : j.unit === v) },
    { kind: "date", key: "start", label: "计划时段", get: (j) => j.start.replace("T", " ") },
  ];
}
const units = ["场务", "变电站", "车队", "其他"];

function Jobs({ patrol }: { patrol: boolean }) {
  const { board, refresh, toast } = useApp();
  const now = board.now;
  const jobs = board.jobs.filter((j) => (patrol ? j.patrol : !!j.way));

  const columns: Column<Job>[] = [
    { key: "type", title: patrol ? "巡检阶段 / 方式" : "业务类型 / 方式", width: 172, grow: true, locked: true, card: "title", render: (j) => (
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", j.patrol ? "bg-[#e8f2ff] text-[#2563c9]" : "bg-[#eef3fb] text-brand-700")} aria-hidden>
          <Icon icon={j.patrol ? ClipboardCheck : PlaneTakeoff} size="sm" />
        </span>
        <div className="min-w-0 flex-1"><TwoLine title={patrol ? steps[stage(j)] : j.patrol ? "场务巡检" : "普通作业"} sub={j.way || "准备阶段"} /></div>
      </div>
    ) },
    { key: "state", title: "业务状态", width: 188, card: "badge", render: (j) => <StateBadge job={j} now={now} /> },
    { key: "unit", title: "申请单位 / 原因", width: 172, grow: true, render: (j) => <TwoLine title={j.unit || "—"} sub={j.reason || "—"} /> },
    { key: "who", title: "申请人 / 作业人员", width: 152, render: (j) => <TwoLine title={j.applicant} sub={names(j.people)} /> },
    { key: "veh", title: "作业车辆", width: 110, optional: true, render: (j) => <span className="block truncate" title={names(j.vehicles)}>{names(j.vehicles)}</span> },
    { key: "plan", title: "计划时段", width: 158, render: (j) => <TwoLine title={display(j.start)} sub={`至 ${display(j.end)}`} /> },
    { key: "act", title: "实际进出", width: 158, optional: true, render: (j) => <TwoLine title={`进 ${display(j.entered)}`} sub={`出 ${display(j.left)}`} /> },
    ...((patrol ? [{ key: "birds", title: "发现 / 击杀", width: 96, optional: true, render: (j: Job) => <span className="num">{total(last(j, "birds")?.data.seen) ?? "—"} / {total(last(j, "birds")?.data.killed) ?? "—"}</span> }] : []) as Column<Job>[]),
    { key: "fit", title: "适航", width: 64, optional: true, render: (j) => last(j, "exit")?.data.result ?? "—" },
    { key: "late", title: "占用超时", width: 92, render: (j) => (overdue(j, now) ? <span className="num font-medium text-danger">{overdue(j, now)} 分</span> : <span className="text-ink-400">—</span>) },
    { key: "upd", title: "更新时间", width: 148, optional: true, sort: (a, b) => a.updated.localeCompare(b.updated), render: (j) => <DateTime v={display(j.updated)} minute /> },
  ];

  const detailTabs = (j: Job) => [
    {
      key: "overview",
      label: "办理与概览",
      body: (
        <div className="space-y-4">
          <JobSteps job={j} />
          {patrol && review(j) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-paper-2 px-3.5 py-2.5 text-xs text-ink-700">
              <span>场务巡检审批统一在「跑道进出管理」办理，此处仅作进度查看。</span>
              <Button size="sm" variant="soft" onClick={() => { navigateWithTab("/runway", "review"); }}>前往办理 <ArrowUpRight size={12} aria-hidden /></Button>
            </div>
          )}
          {!patrol && review(j) && (
            <div className="rounded-md border border-brand-200 bg-brand-50/40 p-3.5">
              <div className="mb-2 text-xs font-semibold text-brand-800">当前待办：{review(j)}（仅具备对应审批权限的塔台人员可提交）</div>
              <ReviewForm job={j} />
            </div>
          )}
          {!patrol && <TerminateForm job={j} />}
          <JobDetail job={j} sections="base" />
        </div>
      ),
    },
    { key: "track", label: "轨迹回放", body: <JobDetail job={j} sections="track" /> },
    { key: "history", label: `阶段记录（${j.history.length}）`, body: <JobDetail job={j} sections="history" /> },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <ListPage<Job>
          ariaLabel={patrol ? "场务巡检列表" : "跑道进出业务列表"}
          tabsVariant="pill"
          data={jobs}
          rowKey={(j) => j.id}
          columns={columns}
          filters={filtersFor(patrol)}
          searchPlaceholder="申请/作业人员、单位、原因…"
          searchText={(j) => `${j.applicant} ${names(j.people)} ${j.unit} ${j.reason}`}
          onRefresh={async () => { await refresh(true); toast("已同步最新跑道业务数据"); }}
          extraTabs={patrol ? undefined : [{ key: "timeout", label: "超时预警历史", render: () => <TimeoutHistory /> }]}
          tabs={[
            { key: "all", label: "全部", match: () => true },
            { key: "review", label: "待审批", match: (j) => !!review(j), risk: () => "warn" },
            { key: "go", label: "进行中", match: (j) => !done(j) && !review(j) },
            { key: "done", label: "已结束", match: (j) => done(j) },
          ]}
          renderDetail={(j) => ({
            title: `${j.unit || "场务巡检"} · ${j.reason || "准备中"}`,
            subtitle: `${stateLabel(j.state)} · 编号 ${j.id.slice(0, 8)}`,
            width: 780,
            tabs: detailTabs(j),
            body: null,
          })}
        />
      </div>
    </div>
  );
}
export const Runway = () => <Jobs key="r" patrol={false} />;
export const Patrol = () => <Jobs key="p" patrol />;
