import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell, Binoculars, ChevronLeft, ChevronRight, ClipboardCheck, History, House, ListChecks, LogIn, LogOut,
  Monitor, Plus, ScrollText, TriangleAlert, UserRound, CalendarClock, LayoutGrid, type LucideIcon,
} from "lucide-react";
import { useApp, PENDING_STATUS } from "../store";
import { ROLE_DEFS } from "../lib/roles";
import { display, done, duration, names, next, overdue, permissions, review, type Action, type Job } from "../lib/runway-domain";
import { alertTimeline, type AlertItem } from "../data/mock";
import { disposalActions, sortByUrgency } from "../cockpit/model";
import { RiskTag, StatusTag, Timeline } from "../components/cells";
import { Button, controlCls } from "../components/ui";
import { cn } from "../utils/cn";
import { JobForm } from "../runway/JobForm";
import { JobDetail, JobRow, jobActions, useRunway } from "../runway/JobViews";
import { closeAsFalse, grantTemporary } from "../runway/alarmActions";

type Screen =
  | { name: "tab"; tab: Tab }
  | { name: "list"; kind: ListKind }
  | { name: "job"; id: string }
  | { name: "form"; action: Action; jobId?: string }
  | { name: "alert"; id: string }
  | { name: "report" };
type Tab = "home" | "jobs" | "alerts" | "assets" | "me";
type ListKind = "entry" | "exit" | "patrol-active" | "patrol-history";

const LIST_TITLE: Record<ListKind, string> = { entry: "进入跑道", exit: "退出跑道", "patrol-active": "继续办理", "patrol-history": "巡检历史" };
const TAB_TITLE: Record<Tab, string> = { home: "跑道运行办理", jobs: "我的业务", alerts: "告警处置", assets: "资源台账", me: "我的" };

const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
  <section className={cn("overflow-hidden rounded-xl border border-line bg-white", className)}>{children}</section>
);
const Empty = ({ text }: { text: string }) => <p className="px-4 py-10 text-center text-[13px] text-ink-400">{text}</p>;
const Chips = <K extends string>({ items, value, onChange }: { items: [K, string][]; value: K; onChange: (k: K) => void }) => (
  <div className="flex gap-2 overflow-x-auto pb-0.5">
    {items.map(([k, l]) => (
      <button key={k} onClick={() => onChange(k)} aria-pressed={value === k} className={cn("h-9 shrink-0 rounded-full border px-4 text-[13px]", value === k ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-white text-ink-700")}>
        {l}
      </button>
    ))}
  </div>
);

/** 移动端跑道条：占用状态直接画在跑道上 */
function RunwayStrip() {
  const { lock, state, tone, nowMin } = useRunway();
  const color = tone === "ok" ? "#7fc4a0" : tone === "warn" ? "#e0b060" : "#ef8b85";
  return (
    <div className="rounded-xl bg-navy-900 p-4 text-white">
      <div className="flex items-baseline justify-between text-[11px] text-navy-300"><span>ZPBS 跑道 01/19</span><span className="num">{nowMin.replace("T", " ")}</span></div>
      <div className="mt-1 text-2xl font-semibold" style={{ color }}>{state}</div>
      <div className="relative mt-3 h-9 rounded-sm border border-navy-600" style={{ background: lock ? `${color}22` : undefined }}>
        <div className="absolute inset-x-10 top-1/2 border-t-2 border-dashed border-navy-300/50" />
        <span className="num absolute left-2 top-1.5 text-sm">01</span>
        <span className="num absolute right-2 top-1.5 text-sm">19</span>
      </div>
      <div className="mt-2 text-xs leading-5 text-navy-200">
        {lock
          ? `${lock.applicant} · ${names(lock.vehicles)} · 批准至 ${lock.end.slice(11)}${overdue(lock, nowMin) ? ` · 超时 ${overdue(lock, nowMin)} 分钟` : lock.entered ? ` · 已占用 ${duration(lock.entered, nowMin)} 分钟` : ""}`
          : "当前无锁定作业，可提交申请"}
      </div>
    </div>
  );
}

export default function Mobile() {
  const app = useApp();
  const { user, alerts, data, navigate, logout, toast, online, board } = app;
  const { jobs, rights, nowMin, queues } = useRunway();
  const [stack, setStack] = useState<Screen[]>([{ name: "tab", tab: "home" }]);
  const screen = stack[stack.length - 1];
  const tab = (stack[0] as { tab: Tab }).tab;
  const push = (s: Screen) => setStack((x) => [...x, s]);
  const back = () => setStack((x) => (x.length > 1 ? x.slice(0, -1) : x));
  const replace = (s: Screen) => setStack((x) => [...x.slice(0, -1), s]);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo(0, 0); }, [stack.length]);
  useEffect(() => { document.title = "移动办理 · 保山机场"; }, []);

  const mine = jobs.filter((j) => j.owner === user.account);
  const todo = jobs.filter((j) => jobActions(j, user.account, rights, nowMin).some((a) => a !== "withdraw" && a !== "terminate"));
  const openAlerts = alerts.filter((a) => !a.closed).length;

  const jobList = (rows: Job[], empty: string) => (
    <Card>{rows.length ? rows.map((j) => <JobRow key={j.id} job={j} onClick={() => push({ name: "job", id: j.id })} />) : <Empty text={empty} />}</Card>
  );
  const listRows: Record<ListKind, Job[]> = {
    entry: mine.filter((j) => ["待进入申请", "进入申请不同意", "进入申请已撤回", "待进入审批", "待进入", "占用中"].includes(j.state)),
    exit: mine.filter((j) => ["占用中", "待退出确认", "退出申请不同意", "退出申请已撤回", "退出申请已结束"].includes(j.state)),
    "patrol-active": mine.filter((j) => j.patrol && !done(j)),
    "patrol-history": mine.filter((j) => j.patrol && done(j)),
  };

  const entries: { label: string; icon: LucideIcon; run: () => void; show: boolean; count?: number }[] = [
    { label: "跑道预申请", icon: CalendarClock, run: () => push({ name: "form", action: "pre" }), show: rights.includes("apply") },
    { label: "直接申请", icon: Plus, run: () => push({ name: "form", action: "direct" }), show: rights.includes("direct") },
    { label: "进入跑道", icon: LogIn, run: () => push({ name: "list", kind: "entry" }), show: rights.includes("apply"), count: listRows.entry.length },
    { label: "退出跑道", icon: LogOut, run: () => push({ name: "list", kind: "exit" }), show: rights.includes("apply"), count: listRows.exit.length },
    { label: "新建巡检", icon: Binoculars, run: () => push({ name: "form", action: "create" }), show: rights.includes("patrol") },
    { label: "继续办理", icon: ClipboardCheck, run: () => push({ name: "list", kind: "patrol-active" }), show: rights.includes("patrol"), count: listRows["patrol-active"].length },
    { label: "巡检历史", icon: History, run: () => push({ name: "list", kind: "patrol-history" }), show: rights.includes("patrol") },
    { label: "告警上报", icon: TriangleAlert, run: () => push({ name: "report" }), show: app.can("alerts") },
  ];

  const title =
    screen.name === "tab" ? TAB_TITLE[screen.tab]
    : screen.name === "list" ? LIST_TITLE[screen.kind]
    : screen.name === "job" ? "业务详情"
    : screen.name === "form" ? "业务办理"
    : screen.name === "alert" ? "告警详情" : "告警上报";

  return (
    <div className="flex h-[100dvh] justify-center bg-[#e9e7e2]">
      <div className="flex w-full max-w-[460px] flex-col bg-paper shadow-pop">
        <header className="flex h-13 min-h-13 shrink-0 items-center gap-1 border-b border-line bg-white px-2 pt-[env(safe-area-inset-top)]">
          {stack.length > 1 ? (
            <button onClick={back} aria-label="返回" className="grid h-11 w-11 place-items-center"><ChevronLeft size={22} /></button>
          ) : <span className="w-2" />}
          <h1 className="flex-1 text-[16px] font-semibold text-ink-900">{title}</h1>
          <span className="pr-2 text-[11px] text-ink-500">{online ? `${user.name} · ${ROLE_DEFS[user.role].label}` : "连接中断"}</span>
        </header>

        <div ref={scroller} className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {screen.name === "tab" && screen.tab === "home" && (
            <>
              <RunwayStrip />
              <Card>
                <div className="grid grid-cols-4">
                  {entries.filter((e) => e.show).map((e) => (
                    <button key={e.label} onClick={e.run} className="relative flex min-h-[84px] flex-col items-center justify-center gap-2 text-[12px] text-ink-800 active:bg-wash">
                      <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-700"><e.icon size={20} /></span>
                      {e.label}
                      {!!e.count && <span className="num absolute right-3 top-2 rounded-full bg-danger px-1.5 text-[10px] text-white">{e.count}</span>}
                    </button>
                  ))}
                </div>
                {!entries.some((e) => e.show) && <Empty text="当前身份为查看权限" />}
              </Card>
              {queues.some((q) => rights.includes(q.key)) && (
                <Card className="grid grid-cols-3 divide-x divide-line">
                  {queues.map((q) => (
                    <button key={q.key} onClick={() => (q.items[0] ? push({ name: "job", id: q.items[0].id }) : toast("暂无待办", "info"))} className="py-3 text-center">
                      <div className="num text-2xl font-semibold text-ink-900">{q.items.length}</div>
                      <div className="text-[11px] text-ink-500">{q.label}</div>
                    </button>
                  ))}
                </Card>
              )}
              <h2 className="px-1 pt-1 text-[13px] font-semibold text-ink-700">我的待办 {todo.length > 0 && `· ${todo.length}`}</h2>
              {jobList(todo, "没有需要处理的业务")}
              {board.report && <p className="px-1 text-xs text-ink-500">最近跑道状况代码 <b className="num">{board.report.code}</b> · {display(board.report.at)}</p>}
            </>
          )}

          {screen.name === "tab" && screen.tab === "jobs" && <JobsTab jobList={jobList} mine={mine} todo={todo} />}
          {screen.name === "list" && jobList(listRows[screen.kind], "暂无可办理的业务")}

          {screen.name === "job" && (
            <Card className="p-4">
              <JobDetail key={screen.id} jobId={screen.id} onChange={(id) => replace({ name: "job", id })} />
              {(() => {
                const j = jobs.find((x) => x.id === screen.id);
                return j && !review(j) && !done(j) && !next(j) ? <p className="mt-3 text-xs text-ink-500">当前无可办理步骤</p> : null;
              })()}
            </Card>
          )}
          {screen.name === "form" && (
            <Card className="p-4">
              <JobForm action={screen.action} job={jobs.find((x) => x.id === screen.jobId)} onCancel={back} onDone={(id) => { toast("提交成功"); replace({ name: "job", id }); }} />
            </Card>
          )}

          {screen.name === "tab" && screen.tab === "alerts" && <AlertList alerts={alerts} onOpen={(id) => push({ name: "alert", id })} />}
          {screen.name === "alert" && <AlertDetail alert={alerts.find((a) => a.id === screen.id)} />}
          {screen.name === "report" && <Report onDone={back} />}
          {screen.name === "tab" && screen.tab === "assets" && <Assets />}

          {screen.name === "tab" && screen.tab === "me" && (
            <>
              <Card className="p-4">
                <div className="text-lg font-semibold">{user.name}</div>
                <div className="text-[13px] text-ink-500">{ROLE_DEFS[user.role].label} · {user.account}</div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ROLE_DEFS[user.role].rights.map((r) => <span key={r} className="rounded bg-wash px-2 py-1 text-[11px] text-ink-700">{permissions[r]}</span>)}
                </div>
              </Card>
              <Card>
                {([["指挥大屏", Monitor, "/cockpit"], ["管理后台", LayoutGrid, "/"], ["操作日志（后台）", ScrollText, "/logs"]] as [string, LucideIcon, string][]).map(([l, I, p]) => (
                  <button key={p} onClick={() => navigate(p)} className="flex h-12 w-full items-center gap-3 border-b border-line px-4 text-[14px] last:border-0">
                    <I size={18} className="text-ink-500" /><span className="flex-1 text-left">{l}</span><ChevronRight size={16} className="text-ink-300" />
                  </button>
                ))}
              </Card>
              <p className="px-1 text-xs text-ink-500">在岗人员 {data.persons.filter((p) => p.status === "在岗").length} 人 · 电子记录不能替代现场塔台指令</p>
              <Button variant="danger" className="!h-11 w-full" onClick={logout}>退出登录</Button>
            </>
          )}
        </div>

        <nav className="grid shrink-0 grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
          {([["home", "首页", House], ["jobs", "业务", ListChecks], ["alerts", "告警", Bell], ["assets", "台账", ClipboardCheck], ["me", "我的", UserRound]] as [Tab, string, LucideIcon][]).map(([k, l, I]) => (
            <button key={k} onClick={() => setStack([{ name: "tab", tab: k }])} aria-current={tab === k ? "page" : undefined} className={cn("relative flex h-14 flex-col items-center justify-center gap-1 text-[11px]", tab === k ? "text-brand-700" : "text-ink-500")}>
              <I size={20} />
              {l}
              {k === "alerts" && openAlerts > 0 && <span className="num absolute right-4 top-1.5 rounded-full bg-danger px-1.5 text-[10px] text-white">{openAlerts}</span>}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

function JobsTab({ jobList, mine, todo }: { jobList: (r: Job[], e: string) => ReactNode; mine: Job[]; todo: Job[] }) {
  const { jobs } = useRunway();
  const [f, setF] = useState<"todo" | "mine" | "patrol" | "done" | "all">("mine");
  const rows = { todo, mine, patrol: jobs.filter((j) => j.patrol), done: jobs.filter(done), all: jobs }[f];
  return (
    <>
      <Chips items={[["mine", `我发起的 ${mine.length}`], ["todo", `待办 ${todo.length}`], ["patrol", "巡检"], ["done", "历史"], ["all", "全部可见"]]} value={f} onChange={setF} />
      {jobList(rows, "暂无记录")}
    </>
  );
}

function AlertList({ alerts, onOpen }: { alerts: AlertItem[]; onOpen: (id: string) => void }) {
  const [f, setF] = useState<"open" | "air" | "ground" | "closed">("open");
  const rows = sortByUrgency(alerts).filter((a) => (f === "open" ? !a.closed : f === "closed" ? a.closed : a.kind === f && !a.closed));
  return (
    <>
      <Chips items={[["open", `待处置 ${alerts.filter((a) => PENDING_STATUS.includes(a.status)).length}`], ["air", "低空"], ["ground", "地面"], ["closed", "已闭环"]]} value={f} onChange={setF} />
      <Card>
        {rows.map((a) => (
          <button key={a.id} onClick={() => onOpen(a.id)} className="block w-full border-b border-line px-3 py-3 text-left last:border-0 active:bg-wash">
            <div className="flex items-center gap-2"><RiskTag risk={a.risk} /><span className="flex-1 truncate text-[14px] font-medium">{a.title}</span><span className="num text-xs text-ink-400">{a.time.slice(11, 16)}</span></div>
            <div className="mt-1 flex justify-between gap-2 text-xs text-ink-500"><span className="truncate">{a.area}</span><span className="shrink-0">{a.resolution === "误报" ? "误报" : a.status}</span></div>
          </button>
        ))}
        {!rows.length && <Empty text="暂无告警" />}
      </Card>
    </>
  );
}

function AlertDetail({ alert: a }: { alert?: AlertItem }) {
  const app = useApp();
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState(1);
  const [panel, setPanel] = useState<"false" | "grant" | null>(null);
  if (!a) return <Empty text="告警不存在" />;
  const writable = app.can("alerts");
  const fields: [string, string][] = [
    ["告警编号", a.id], ["类型", a.kind === "air" ? "低空监测" : "地面监测"], ["区域", a.area], ["目标", a.target],
    ["高度", a.altitude ? `${a.altitude} m` : "—"], ["发现时间", a.time], ["来源", `${a.source} ${a.sourceCode}`], ["责任人", a.owner],
    ...(a.resolution ? ([["处置结论", a.resolution], ["依据", a.reason ?? "—"]] as [string, string][]) : []),
  ];
  return (
    <>
      <Card className="p-4">
        <div className="flex items-center gap-2"><RiskTag risk={a.risk} /><StatusTag s={a.status} /></div>
        <h2 className="mt-2 text-[17px] font-semibold">{a.title}</h2>
        <p className="mt-1 text-[13px] text-ink-600">{a.desc}</p>
        <dl className="mt-3 space-y-2 border-t border-line pt-3">
          {fields.map(([k, v]) => <div key={k} className="flex justify-between gap-4 text-[13px]"><dt className="shrink-0 text-ink-400">{k}</dt><dd className="num text-right">{v}</dd></div>)}
        </dl>
      </Card>
      {writable ? (
        <Card className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-2">
            {disposalActions(a).filter((d) => d.action !== "误报关闭").map((d) => (
              <Button key={d.action} className="!h-11" variant={d.tone === "primary" ? "primary" : "secondary"} onClick={() => { app.updateAlert(a.id, d.patch, { action: d.action, object: a.id }); app.toast(d.msg(a.id)); }}>{d.label}</Button>
            ))}
            {!a.closed && <Button className="!h-11" onClick={() => setPanel("false")}>标记误报</Button>}
            {!a.closed && a.kind === "ground" && ["person", "vehicle"].includes(a.type) && app.can("authPlans") && <Button className="!h-11" onClick={() => setPanel("grant")}>临时授权</Button>}
          </div>
          {panel === "false" && (
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); closeAsFalse(app, a, reason); setPanel(null); }}>
              <textarea required maxLength={200} placeholder="误报原因（必填）" className={cn(controlCls, "!h-20 py-2")} value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button type="submit" variant="primary" className="!h-11 w-full">确认误报并关闭</Button>
            </form>
          )}
          {panel === "grant" && (
            <div className="space-y-2">
              <label className="block text-xs text-ink-500">授权时长（连续 1–10 小时）
                <input type="range" min={1} max={10} value={hours} onChange={(e) => setHours(Number(e.target.value))} className="mt-2 w-full" />
              </label>
              <Button variant="primary" className="!h-11 w-full" onClick={() => { void grantTemporary(app, a, hours); setPanel(null); }}>授权 {hours} 小时并关闭告警</Button>
            </div>
          )}
        </Card>
      ) : <p className="px-1 text-xs text-ink-500">当前身份只能查看告警</p>}
      <Card className="p-4"><Timeline items={alertTimeline(a)} /></Card>
    </>
  );
}

function Report({ onDone }: { onDone: () => void }) {
  const { addAlert, toast } = useApp();
  const [v, setV] = useState({ type: "异物", area: "跑道 01/19", risk: "中风险", target: "", desc: "" });
  const sel = (k: "type" | "area" | "risk", label: string, opts: string[]) => (
    <label className="block text-xs text-ink-500">{label}
      <select className={cn(controlCls, "mt-1 !h-11")} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>{opts.map((o) => <option key={o}>{o}</option>)}</select>
    </label>
  );
  return (
    <Card className="p-4">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); addAlert(v); toast("已上报"); onDone(); }}>
        {sel("type", "类型", ["异物", "人员", "车辆", "鸟类", "无人机", "围界", "异常"])}
        {sel("area", "区域", ["跑道 01/19", "跑道 01 端区域", "跑道 19 端区域", "滑行道 A 区域", "机坪", "北侧围界", "净空保护区"])}
        {sel("risk", "风险等级", ["高风险", "中风险", "低风险"])}
        <label className="block text-xs text-ink-500">目标<input className={cn(controlCls, "mt-1 !h-11")} maxLength={40} value={v.target} onChange={(e) => setV({ ...v, target: e.target.value })} /></label>
        <label className="block text-xs text-ink-500">情况描述<textarea required maxLength={200} className={cn(controlCls, "mt-1 !h-24 py-2")} value={v.desc} onChange={(e) => setV({ ...v, desc: e.target.value })} /></label>
        <Button type="submit" variant="primary" className="!h-11 w-full">提交上报</Button>
      </form>
    </Card>
  );
}

const LEDGER = {
  persons: { label: "人员", title: "name", status: "status", fields: { id: "编号", dept: "部门", position: "岗位", phone: "电话", badge: "工牌", zones: "授权区域", lastSeen: "最近定位" } },
  badges: { label: "工牌", title: "no", status: "status", fields: { holder: "持有人", kind: "类型", zones: "授权区域", issued: "发放日期", expire: "到期日期", battery: "电量 %" } },
  vehicles: { label: "车辆", title: "plate", status: "status", fields: { kind: "车种", dept: "部门", driver: "驾驶员", terminal: "车载终端", speed: "速度 km/h", zone: "当前区域" } },
  terminals: { label: "终端", title: "sn", status: "status", fields: { model: "型号", vehicle: "绑定车辆", signal: "信号", battery: "电量 %", firmware: "固件", lastReport: "最近上报" } },
  authPlans: { label: "授权", title: "name", status: "status", fields: { code: "方案编号", zones: "区域", subjects: "对象", window: "时间窗口", from: "生效", to: "截止", creator: "创建人" } },
} as const;

function Assets() {
  const { data } = useApp();
  const [k, setK] = useState<keyof typeof LEDGER>("persons");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const def = LEDGER[k];
  const rows = (data[k] as unknown as Record<string, string | number>[]).filter((r) => Object.values(r).join(" ").toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <Chips items={Object.entries(LEDGER).map(([key, v]) => [key as keyof typeof LEDGER, v.label])} value={k} onChange={(v) => { setK(v); setOpen(null); }} />
      <input type="search" placeholder={`搜索${def.label}…`} className={cn(controlCls, "!h-11")} value={q} onChange={(e) => setQ(e.target.value)} />
      <Card>
        {rows.map((r) => {
          const id = String(r[def.title]);
          return (
            <div key={id} className="border-b border-line last:border-0">
              <button className="flex min-h-12 w-full items-center gap-2 px-3 text-left" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                <span className="flex-1 truncate text-[14px]">{id}</span><StatusTag s={String(r[def.status])} />
              </button>
              {open === id && (
                <dl className="grid grid-cols-2 gap-2 bg-paper-2 px-3 py-3">
                  {Object.entries(def.fields).map(([f, l]) => <div key={f}><dt className="text-[11px] text-ink-400">{l}</dt><dd className="break-words text-[13px]">{String(r[f] ?? "—")}</dd></div>)}
                </dl>
              )}
            </div>
          );
        })}
        {!rows.length && <Empty text="没有匹配的记录" />}
      </Card>
    </>
  );
}
