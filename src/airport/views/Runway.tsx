import { useState } from "react";
import { ClipboardCheck, PlaneTakeoff, ShieldCheck, Smartphone, Settings2 } from "lucide-react";
import { ListPage, type Column, type FilterDef } from "../components/ListPage";
import { FormDialog, type DialogSpec } from "../components/forms";
import { TwoLine, DateTime } from "../components/cells";
import { Button, Drawer, Panel, Tag, TypeTile, Switch } from "../components/ui";
import { JobDetail, ReviewForm, StateBadge, TerminateForm } from "../components/JobViews";
import { TimeoutHistory } from "../components/TimeoutHistory";
import { useApp } from "../store";
import { busyState, display, done, duration, last, names, overdue, review, stage, stateLabel, states, steps, total, units, type Job } from "@/domain/runway";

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

function Jobs({ patrol }: { patrol: boolean }) {
  const { board, navigate, data, me, op, refresh, toast } = useApp();
  const [dlg, setDlg] = useState<DialogSpec | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [rights, setRights] = useState(false);
  const now = board.now;
  const jobs = board.jobs.filter((j) => (patrol ? j.patrol : !!j.way));
  const active = board.jobs.find((j) => j.id === reviewing);
  const busy = busyState(board.lock, now);

  const columns: Column<Job>[] = [
    { key: "type", title: patrol ? "巡检阶段 / 方式" : "业务类型 / 方式", width: 170, locked: true, card: "title", render: (j) => <div className="flex items-center gap-3"><TypeTile icon={j.patrol ? ClipboardCheck : PlaneTakeoff} /><TwoLine title={patrol ? steps[stage(j)] : j.patrol ? "场务巡检" : "普通作业"} sub={j.way || "准备阶段"} /></div> },
    { key: "state", title: "业务状态", width: 190, card: "badge", render: (j) => <StateBadge job={j} now={now} /> },
    { key: "unit", title: "申请单位 / 原因", width: 170, grow: true, render: (j) => <TwoLine title={j.unit || "—"} sub={j.reason || "—"} /> },
    { key: "who", title: "申请人 / 作业人员", width: 160, render: (j) => <TwoLine title={j.applicant} sub={names(j.people)} /> },
    { key: "veh", title: "作业车辆", width: 90, render: (j) => names(j.vehicles) },
    { key: "plan", title: "计划时段", width: 170, render: (j) => <TwoLine title={display(j.start)} sub={`至 ${display(j.end)}`} /> },
    { key: "act", title: "实际进出", width: 170, render: (j) => <TwoLine title={`进 ${display(j.entered)}`} sub={`出 ${display(j.left)}`} /> },
    ...((patrol ? [{ key: "birds", title: "发现 / 击杀", width: 90, render: (j: Job) => <span className="num">{total(last(j, "birds")?.data.seen) ?? "—"} / {total(last(j, "birds")?.data.killed) ?? "—"}</span> }] : []) as Column<Job>[]),
    { key: "fit", title: "适航", width: 60, render: (j) => last(j, "exit")?.data.result ?? "—" },
    { key: "late", title: "占用超时", width: 90, render: (j) => (overdue(j, now) ? <span className="num text-danger">{overdue(j, now)} 分</span> : "—") },
    { key: "upd", title: "更新时间", width: 150, sort: (a, b) => a.updated.localeCompare(b.updated), render: (j) => <DateTime v={display(j.updated)} minute /> },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-white px-4 py-2.5 text-[13px]">
        <span className="text-ink-500">跑道 01/19</span>
        <button type="button" disabled={!board.lock} onClick={() => board.lock && setReviewing(board.lock.id)} className="flex items-center gap-2">
          <Tag tone={busy === "空闲" ? "ok" : busy === "占用超时" ? "danger" : "warn"} dot>{busy === "占用超时" ? "超时" : busy === "空闲" ? "空闲" : board.lock && review(board.lock) ? "待审批" : "占用"}</Tag>
          {board.lock && <span className="text-ink-700">{board.lock.unit} · {board.lock.reason} · {stateLabel(board.lock.state)}{overdue(board.lock, now) ? ` · 超时 ${overdue(board.lock, now)} 分` : board.lock.entered ? ` · 已占用 ${duration(board.lock.entered, now)} 分` : ""}（点击查看）</span>}
        </button>
        <span className="ml-auto text-xs text-ink-500">约 3 秒自动同步</span>
        <Button size="sm" onClick={() => void refresh().then(() => toast("已刷新"))}>刷新</Button>
        {!patrol && me?.admin && <Button size="sm" icon={Settings2} onClick={() => setRights(true)}>业务权限</Button>}
        <Button size="sm" icon={Smartphone} onClick={() => navigate("/mobile")}>移动端办理</Button>
      </div>
      <div className="min-h-0 flex-1">
        <ListPage<Job>
          data={jobs}
          rowKey={(j) => j.id}
          columns={columns}
          filters={filtersFor(patrol)}
          searchPlaceholder="申请/进入人员、单位、原因…"
          searchText={(j) => `${j.applicant} ${names(j.people)} ${j.unit} ${j.reason}`}
          extraTabs={patrol ? undefined : [{ key: "timeout", label: "超时预警历史", render: () => <TimeoutHistory /> }]}
          tabs={[
            { key: "all", label: "全部", match: () => true },
            { key: "review", label: "待审批", match: (j) => !!review(j), risk: () => "warn" },
            { key: "go", label: "进行中", match: (j) => !done(j) && !review(j) },
            { key: "done", label: "已结束", match: (j) => done(j) },
          ]}
          rowActions={(j) => [
            { key: "rv", icon: ShieldCheck, label: patrol ? "审批在跑道进出管理办理" : "审批", disabled: patrol || !review(j) || !board.actor.rights.includes(review(j)!), reason: patrol ? "审批统一在跑道进出管理办理" : "无待办或无权限", onClick: () => setReviewing(j.id) },
          ]}
          renderDetail={(j) => ({
            title: `${j.unit || "场务巡检"} · ${j.reason || "准备中"}`,
            subtitle: stateLabel(j.state),
            width: 760,
            body: (
              <>
                {!patrol && review(j) && <div className="mb-3 rounded-md border border-line bg-paper-2 p-3"><ReviewForm job={j} /></div>}
                {!patrol && <TerminateForm job={j} />}
                <JobDetail job={j} />
              </>
            ),
          })}
        />
      </div>
      {patrol && <p className="text-xs text-ink-500">审批统一在“跑道进出管理”办理。</p>}
      <Drawer open={!!active} onClose={() => setReviewing(null)} width={760} title={active ? `${active.unit} · ${active.reason}` : ""} subtitle={active ? stateLabel(active.state) : ""}>
        {active && (
          <>
            {review(active) && <div className="mb-3 rounded-md border border-line bg-paper-2 p-3"><ReviewForm key={active.id + active.state} job={active} /></div>}
            <TerminateForm job={active} />
            <JobDetail job={active} />
          </>
        )}
      </Drawer>
      <Drawer open={rights} onClose={() => setRights(false)} title="跑道业务权限" subtitle="直接申请需单独授予，管理员也不默认拥有">
        <Panel title="直接申请权限" bodyClass="divide-y divide-line">
          {data.users.filter((u) => u.enabled).map((u) => {
            const on = u.extra?.includes("runway-direct");
            return (
              <div key={u.account} className="flex items-center justify-between px-4 py-2 text-[13px]">
                <span>{u.name} <span className="num text-ink-500">{u.account}</span></span>
                <Switch checked={!!on} onChange={() => setDlg({ title: `${on ? "收回" : "授予"}直接申请 · ${u.name}`, onSubmit: async () => (await op("user.direct", { account: u.account, on: !on }, "已更新")) !== false })} />
              </div>
            );
          })}
        </Panel>
        <p className="mt-3 text-xs text-ink-500">原型中的“接管档案同步”已不需要：人员、车辆、工牌与终端档案现在统一保存在服务端数据库。</p>
      </Drawer>
      <FormDialog spec={dlg} onClose={() => setDlg(null)} />
    </div>
  );
}
export const Runway = () => <Jobs key="r" patrol={false} />;
export const Patrol = () => <Jobs key="p" patrol />;
