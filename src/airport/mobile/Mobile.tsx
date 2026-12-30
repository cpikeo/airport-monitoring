import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardCheck, FilePlus2, Home, ListChecks, LockKeyhole, LogIn, LogOut, UserRound, History, Inbox, ChevronDown } from "lucide-react";
import { useApp } from "../store";
import { LoginForm } from "../views/Login";
import { ActionForm } from "./forms";
import { command, occupancy } from "../lib/runway";
import { StageRecords, StateBadge } from "../components/JobViews";
import { Tag } from "../components/ui";
import { actions, busyState, display, done, last, names, next, overdue, refused, retryable, review, stage, stateLabel, steps, type Action, type Job } from "@/domain/runway";
import { PRESET_ROLES } from "@/domain/model";
import { cn } from "../utils/cn";

type View = { name: "home" } | { name: "list" } | { name: "me" } | { name: "job"; id: string; back: View } | { name: "new"; action: "pre" | "direct" | "create" } | { name: "pick"; fn: "linked" | "exit" | "patrol" | "history" };

const TABS = [
  ["全部", () => true],
  ["待审批", (j: Job) => !!review(j)],
  ["待办理", (j: Job) => !done(j) && !review(j) && !refused(j) && !!next(j)],
  ["不同意", (j: Job) => refused(j)],
  ["已完成", (j: Job) => done(j)],
] as const;

function rangeText(j: Job): string {
  const shortD = (s?: string) => (s ? display(s).slice(5) : "");
  if (j.entered) return j.left ? `${shortD(j.entered)} – ${shortD(j.left)}` : `${shortD(j.entered)} 起 · 未退出`;
  if (j.start) {
    const sameDay = j.end && j.start.slice(0, 10) === j.end.slice(0, 10);
    return `${shortD(j.start)} – ${j.end ? (sameDay ? display(j.end).slice(11) : shortD(j.end)) : "待定"}`;
  }
  return "待填报作业时段";
}

function Card({ job, onOpen }: { job: Job; onOpen: () => void }) {
  const { board, op } = useApp();
  const [confirmAct, setConfirmAct] = useState<"withdraw" | "acknowledge" | null>(null);
  const mine = job.owner === board.actor.id;
  const todo = next(job);
  const reason = refused(job) ? [...job.history].reverse().find((h) => h.action === "review")?.data.note : "";
  const late = overdue(job, board.now);
  const run = (action: Action) => { setConfirmAct(null); void op("runway.command", command(job, action, {}), actions[action] + "成功"); };
  return (
    <article className="rounded-xl border border-line bg-white p-4 shadow-none transition-colors">
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-semibold leading-6 text-ink-900">{job.unit || "场务巡检"} · {job.reason || "准备中"}</h3>
          <span className="shrink-0"><StateBadge job={job} now={board.now} /></span>
        </div>
        <dl className="mt-2.5 space-y-1 text-xs leading-5 text-ink-600">
          <div className="grid grid-cols-[64px_minmax(0,1fr)] gap-2"><dt className="text-ink-500">人员车辆</dt><dd className="break-words">{names(job.people) || "—"} / {names(job.vehicles) || "—"}</dd></div>
          <div className="grid grid-cols-[64px_minmax(0,1fr)] gap-2"><dt className="text-ink-500">{job.entered ? "实际时段" : "计划时段"}</dt><dd className="num">{rangeText(job)}</dd></div>
        </dl>
        {reason && <p className="mt-2 rounded-md bg-danger-bg px-2.5 py-1.5 text-xs leading-5 text-danger">不同意原因：{reason}</p>}
        {late > 0 && <p className="mt-2 text-xs font-medium text-danger">已超时 {late} 分钟，请尽快办理退出</p>}
      </button>
      {mine && !confirmAct && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-2.5">
          {review(job) && <button type="button" className="h-9 rounded-md border border-ctl-line px-3 text-[13px] text-ink-700 active:bg-wash" onClick={() => setConfirmAct("withdraw")}>撤回申请</button>}
          {refused(job) && <button type="button" className="h-9 rounded-md border border-ctl-line px-3 text-[13px] text-ink-700 active:bg-wash" onClick={() => setConfirmAct("acknowledge")}>确认结束</button>}
          <button type="button" className="h-9 rounded-md px-2.5 text-[13px] text-ink-600 active:bg-wash" onClick={onOpen}>详情</button>
          {todo && !review(job) && <button type="button" className="h-9 rounded-md bg-brand-600 px-3.5 text-[13px] font-medium text-white active:bg-brand-700" onClick={onOpen}>{retryable(job) ? "修改重提" : "继续办理"}</button>}
        </div>
      )}
      {confirmAct && (
        <div className="mt-3 rounded-lg border border-line bg-paper-2 p-2.5 text-xs text-ink-700">
          <div className="flex items-center justify-between gap-2">
            <span>{confirmAct === "withdraw" ? "确认撤回该申请？" : "确认结束该申请？"}</span>
            <span className="flex shrink-0 gap-2">
              <button type="button" className="h-8 rounded border border-ctl-line bg-white px-2.5" onClick={() => setConfirmAct(null)}>取消</button>
              <button type="button" className="h-8 rounded bg-navy-900 px-2.5 text-white" onClick={() => run(confirmAct)}>确认</button>
            </span>
          </div>
        </div>
      )}
    </article>
  );
}

function JobScreen({ job, onDone }: { job: Job; onDone: (id?: string) => void }) {
  const { board } = useApp();
  const flow = job.patrol ? steps : ["预申请", "进入跑道", "退出跑道"];
  const current = job.patrol ? stage(job) : job.entered ? 2 : job.approved || ["待进入申请", "待进入审批", "进入申请不同意", "进入申请已撤回"].includes(job.state) ? 1 : 0;
  const [node, setNode] = useState<number | null>(null);
  const [touch, setTouch] = useState(0);
  const at = node ?? current;
  const todo = !review(job) && job.owner === board.actor.id ? next(job) : undefined;
  const group: Action[][] = job.patrol
    ? [["create", "prep", "pre", "direct"], ["linked", "review", "direction", "instruction", "actual", "first", "second", "birds"], ["exit"], ["handover"]]
    : [["pre"], ["linked", "direct", "instruction", "actual"], ["exit"]];
  const idx = (a: Action) => (a !== "review" ? group.findIndex((g) => g.includes(a)) : -1);
  const records = { ...job, history: job.history.filter((h, i) => {
    let stepIdx = idx(h.action);
    for (let k = i - 1; stepIdx < 0 && k >= 0; k--) stepIdx = idx(job.history[k].action);
    if (h.action === "review") stepIdx = h.from === "待退出确认" ? 2 : h.from === "待进入审批" ? (job.patrol ? 0 : 1) : 0;
    return stepIdx === at;
  }) };
  const occ = occupancy(job, board.now);
  return (
    <div className="space-y-3 pb-2" onTouchStart={(e) => setTouch(e.touches[0].clientX)} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touch; if (Math.abs(dx) > 70 && !(e.target as HTMLElement).closest("input,textarea,select")) setNode(Math.max(0, Math.min(flow.length - 1, at + (dx < 0 ? 1 : -1)))); }}>
      <div className="scroll-none overflow-x-auto rounded-xl border border-line bg-white">
        <ol className="flex min-w-max">
          {flow.map((s, i) => {
            const skipped = !job.patrol && i === 0 && job.way === "直接申请";
            return (
              <li key={s} className="flex-1 px-1">
                <button type="button" onClick={() => setNode(i)} aria-current={i === at ? "step" : undefined} className={`flex h-12 min-w-[84px] w-full flex-col items-center justify-center border-b-2 px-2 text-xs transition-colors ${i === at ? "border-brand-600 font-semibold text-brand-700" : i < current ? "border-ok-dot text-ink-700" : "border-transparent text-ink-500"}`}>
                  <span className="leading-4">{i + 1}. {s}</span>
                  {skipped && <span className="text-[10px] text-ink-400">已跳过</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <section className="rounded-xl border border-line bg-white p-4">
        <div className="flex items-start justify-between gap-2"><h3 className="text-[15px] font-semibold text-ink-900">{job.unit || "场务巡检"} · {job.reason || "准备中"}</h3><StateBadge job={job} now={board.now} /></div>
        <dl className="mt-3 grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs leading-5">
          {[["申请人员", job.applicant], ["申请方式", job.way || "—"], ["计划时段", job.start ? `${display(job.start)} 至 ${display(job.end)}` : "—"], ["作业人员", names(job.people)], ["作业车辆", names(job.vehicles)], ["申请进入", display(last(job, "linked")?.data.time)], ["实际进入", display(job.entered)], ["实际退出", display(job.left)], ["实际占用", occ.实际占用], ["剩余时间", occ.剩余时间], ["授权状态", occ.授权状态], ["授权时段", occ.授权时段], ["关联设备", [...job.people, ...job.vehicles].map((m) => m.device).filter(Boolean).join("、") || "—"]].map(([k, v]) => (
            <div key={k} className="contents"><dt className="text-ink-500">{k}</dt><dd className="num break-words text-ink-900">{v || "—"}</dd></div>
          ))}
        </dl>
      </section>
      {node !== null && node !== current && <button type="button" onClick={() => setNode(null)} className="h-11 w-full rounded-xl border border-brand-500 bg-white text-sm font-medium text-brand-700">返回当前办理</button>}
      {review(job) && at === current && <div className="rounded-xl border border-warn-dot/40 bg-warn-bg p-4 text-sm leading-6 text-warn">等待塔台办理：{stateLabel(job.state)}。审批在后台或指挥大屏完成。</div>}
      {/* 节点切换时仅隐藏表单，保留未提交输入 */}
      {todo && (
        <section className={`rounded-xl border border-line bg-white p-4 ${at === current ? "" : "hidden"}`}>
          <h3 className="mb-3 border-l-[3px] border-brand-600 pl-2.5 text-[15px] font-semibold text-ink-900">{retryable(job) ? "修改重提 · " : ""}{todo === "linked" ? "进入跑道申请" : todo === "instruction" ? "登记实际进入" : actions[todo]}</h3>
          <ActionForm key={job.id + todo} job={job} action={todo} onDone={onDone} />
          {todo === "pre" && job.state === "准备中" && board.actor.rights.includes("direct") && (
            <details className="mt-3 border-t border-line pt-3"><summary className="min-h-10 cursor-pointer text-sm font-medium text-brand-700">跳过预申请，直接申请进入</summary><div className="mt-3"><ActionForm job={job} action="direct" onDone={onDone} /></div></details>
          )}
        </section>
      )}
      <section className="rounded-xl border border-line bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold text-ink-900">{flow[at]} · 办理记录</h3>
        {records.history.length ? <StageRecords job={records} /> : <p className="py-3 text-center text-xs text-ink-500">该节点暂无办理记录</p>}
      </section>
    </div>
  );
}

export default function Mobile() {
  const { me, data, board, logout, navigate, op } = useApp();
  const [view, setView] = useState<View>({ name: "home" });
  const [tab, setTab] = useState(0);
  const [limit, setLimit] = useState(10);
  const viewRef = useRef(view);
  useEffect(() => { viewRef.current = view; }, [view]);
  const ignorePop = useRef(false);

  // 硬件/浏览器返回：非根视图优先回到上一业务视图，而不是直接退出 /mobile
  useEffect(() => {
    const onPop = () => {
      if (ignorePop.current) { ignorePop.current = false; return; }
      const cur = viewRef.current;
      if (cur.name !== "home" && cur.name !== "list" && cur.name !== "me") {
        const target: View = cur.name === "job" && cur.back ? cur.back : { name: "home" };
        setView(target);
        if (target.name !== "home" && target.name !== "list" && target.name !== "me") {
          window.history.pushState({ ...(window.history.state || {}), mLayer: true }, "");
        }
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const rights = board.actor.rights;
  const frame = "mx-auto flex h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden bg-paper shadow-pop";

  if (!me)
    return (
      <div className={frame}>
        <div className="bg-navy-900 px-6 pb-8 pt-12 text-white"><div className="text-xs text-navy-200">保山云瑞机场 ZPBS</div><h1 className="mt-1 text-2xl font-semibold">跑道业务登录</h1><div className="mt-2 text-xs text-navy-200">SIMULATED 模拟环境 · 统一身份认证</div></div>
        <div className="flex-1 overflow-auto p-6">
          <LoginForm mobile onDone={() => navigate("/mobile")} />
          <button type="button" className="mt-6 min-h-11 w-full text-sm text-brand-700" onClick={() => navigate("/login")}>返回平台登录</button>
        </div>
      </div>
    );

  const go = (nextView: View) => {
    setView(nextView);
    setLimit(10);
    if (nextView.name !== "home" && nextView.name !== "list" && nextView.name !== "me") {
      window.history.pushState({ ...(window.history.state || {}), mLayer: true }, "");
    }
  };
  const goBack = (target: View) => {
    setView(target);
    if (window.history.state?.mLayer) {
      ignorePop.current = true;
      window.history.back();
      window.setTimeout(() => { ignorePop.current = false; }, 250);
    }
  };

  const mine = board.jobs.filter((j) => j.owner === board.actor.id);
  const todos = mine.filter((j) => !done(j) && !!next(j) && !review(j));
  const busy = busyState(board.lock, board.now);
  const late = board.lock ? overdue(board.lock, board.now) : 0;
  const open = (id: string) => go({ name: "job", id, back: view });
  const after = (id?: string) => (id ? go({ name: "job", id, back: { name: "home" } }) : go({ name: "home" }));
  const job = view.name === "job" ? board.jobs.find((j) => j.id === view.id) : undefined;
  const create = async () => {
    const existing = mine.find((j) => j.state === "准备中");
    if (existing) return open(existing.id);
    const r = await op<{ id: string }>("runway.command", command(undefined, "create", {}), "已新建巡检");
    if (r && typeof r === "object") open(r.id);
  };
  const root = view.name === "home" || view.name === "list" || view.name === "me";
  const title = view.name === "home" ? "跑道业务" : view.name === "list" ? "我的业务" : view.name === "me" ? "我的" : view.name === "job" ? "业务详情" : view.name === "new" ? (view.action === "pre" ? "跑道预申请" : "直接申请进入") : { linked: "进入跑道申请", exit: "退出跑道申请", patrol: "场务巡检", history: "巡检历史记录" }[view.fn];

  const entryJobs = mine.filter((j) => (!j.patrol && ["linked", "instruction", "actual"].includes(next(j) ?? "")) || (!j.patrol && j.state === "待进入审批"));
  const exitJobs = mine.filter((j) => j.entered && !j.released && !j.replacedBy);
  const grid = [
    { label: "跑道预申请", icon: FilePlus2, ok: rights.includes("apply"), locked: !!board.lock, sub: "提前报送作业计划", go: () => go({ name: "new", action: "pre" }) },
    { label: "进入跑道申请", icon: LogIn, ok: rights.includes("apply"), locked: !!board.lock && !entryJobs.some((j) => j.id === board.lock!.id), sub: "已批预申请转入跑道", go: () => go({ name: "pick", fn: "linked" }) },
    { label: "退出跑道申请", icon: LogOut, ok: rights.includes("apply") || rights.includes("patrol"), locked: false, sub: "整批核验退出并解锁", go: () => go({ name: "pick", fn: "exit" }) },
    { label: "场务巡检", icon: ClipboardCheck, ok: rights.includes("patrol"), locked: false, sub: "驱鸟与跑道巡检流程", go: () => go({ name: "pick", fn: "patrol" }) },
  ];
  const renderList = (jobs: Job[], empty: string) => (jobs.length ? (
    <>
      {jobs.slice(0, limit).map((j) => <Card key={j.id} job={j} onOpen={() => open(j.id)} />)}
      {jobs.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + 20)} className="flex h-11 w-full items-center justify-center gap-1 rounded-xl border border-line bg-white text-xs text-brand-700">
          加载更多（剩余 {jobs.length - limit} 条）<ChevronDown size={14} />
        </button>
      )}
    </>
  ) : (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong bg-white/60 py-10 text-center text-xs text-ink-500">
      <Inbox size={24} className="text-ink-400" />
      {empty}
    </div>
  ));

  return (
    <div className={frame}>
      <header className="flex h-14 shrink-0 items-center gap-1 bg-navy-900 px-3 text-white">
        {!root && (
          <button
            type="button"
            aria-label="返回"
            className="-ml-1 grid size-11 place-items-center rounded-md active:bg-white/10"
            onClick={() => goBack(view.name === "job" ? view.back : { name: "home" })}
          >
            <ChevronLeft size={22} />
          </button>
        )}
        <h1 className="truncate pl-1 text-[17px] font-semibold tracking-wide">{title}</h1>
        <span className="ml-auto flex shrink-0 items-center gap-2 text-xs text-navy-200">
          <span className="hidden text-[10px] text-amber-200 min-[360px]:inline">SIMULATED</span>
          <span>{me.name}</span>
        </span>
      </header>

      <main className={cn("min-h-0 flex-1 space-y-3 overflow-y-auto px-3.5 py-3", root ? "pb-4" : "pb-6")}>
        {view.name === "home" && (
          <>
            {/* 1. 跑道锁定状态：浅底 + 左侧语义色条，跨端唯一主锚点 */}
            <button
              type="button"
              disabled={!board.lock}
              onClick={() => board.lock && open(board.lock.id)}
              className={cn("block w-full rounded-xl border border-line bg-white p-4 pl-[18px] text-left disabled:cursor-default", busy === "空闲" ? "" : "shadow-sm")}
              style={{ boxShadow: `inset 4px 0 0 ${!board.lock ? "#276347" : late ? "#a13328" : "#82540f"}` }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-ink-500"><LockKeyhole size={13} />跑道 01/19 锁定状态</span>
                {board.lock ? <Tag tone={late ? "danger" : "warn"} dot>{late ? "占用超时" : busy}</Tag> : <Tag tone="ok" dot>空闲</Tag>}
              </div>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                <span className={cn("text-[26px] font-semibold leading-8", !board.lock ? "text-ink-900" : late ? "text-danger" : "text-ink-900")}>{busy === "空闲" ? "当前空闲" : "跑道占用中"}</span>
                {late > 0 && <span className="num text-sm font-semibold text-danger">超时 {late} 分钟</span>}
                {board.lock && !late && board.lock.entered && <span className="num text-xs text-ink-500">已进入 {board.lock.entered.slice(11, 16)}</span>}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-600">
                <span className="truncate">{board.lock ? `${board.lock.unit} · ${board.lock.reason || stateLabel(board.lock.state)}` : "无占用锁定 · 可提交跑道预申请"}</span>
                {board.lock && <span className="flex shrink-0 items-center text-[11px] font-medium text-brand-700">查看<ChevronRight size={13} /></span>}
              </div>
            </button>

            {/* 2. 四业务入口（单手拇指区大目标） */}
            <div>
              <div className="mb-2 flex items-center justify-between px-0.5">
                <h2 className="text-[13px] font-semibold text-ink-800">业务办理</h2>
                <span className="text-[11px] text-ink-500">权限内入口</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {grid.filter((g) => g.ok).map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    aria-label={g.locked ? `${g.label} 跑道锁定` : g.label}
                    disabled={g.locked}
                    onClick={g.go}
                    className={cn("flex min-h-[104px] flex-col justify-between rounded-xl border p-3.5 text-left transition-colors active:scale-[0.99]", g.locked ? "border-line bg-wash" : "border-line bg-white hover:border-brand-400 active:bg-brand-50/40")}
                  >
                    <span className={cn("grid size-9 place-items-center rounded-lg", g.locked ? "bg-line/50 text-ink-500" : "bg-brand-50 text-brand-700")}><g.icon size={20} /></span>
                    <span>
                      <span className={cn("block text-[15px] font-semibold", g.locked ? "text-ink-500" : "text-ink-900")}>{g.label}</span>
                      <span className={cn("mt-0.5 block text-[11px] leading-4", g.locked ? "text-warn" : "text-ink-500")}>{g.locked ? "跑道锁定，暂不可申请" : g.sub}</span>
                    </span>
                  </button>
                ))}
              </div>
              {!grid.some((g) => g.ok) && <p className="rounded-xl border border-line bg-white p-4 text-sm text-ink-500">当前账号没有跑道业务办理权限。</p>}
            </div>

            {/* 3. 本人待办 */}
            <div className="pt-1">
              <div className="mb-2 flex items-center justify-between px-0.5">
                <h2 className="text-[13px] font-semibold text-ink-800">本人待办 <span className="num ml-1 rounded bg-line/60 px-1.5 py-0.5 text-[11px] font-semibold text-ink-700">{todos.length}</span></h2>
                {mine.length > 0 && <button type="button" onClick={() => go({ name: "list" })} className="text-xs text-brand-700">全部业务</button>}
              </div>
              <div className="space-y-2">
                {todos.slice(0, 5).map((j) => (
                  <button key={j.id} type="button" onClick={() => open(j.id)} className="flex w-full items-center gap-3 rounded-xl border border-line bg-white p-3.5 text-left active:bg-wash">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5"><StateBadge job={j} now={board.now} /></span>
                      <span className="mt-1.5 block truncate text-sm font-medium text-ink-900">{j.unit || "场务巡检"} · {j.reason || "准备"}</span>
                      <span className="mt-0.5 block text-[11px] text-ink-500">下一步：<b className="font-medium text-brand-700">{next(j) === "instruction" ? "登记实际进入" : actions[next(j)!]}</b><span className="num ml-2">更新 {display(j.updated).slice(11)}</span></span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-ink-400" />
                  </button>
                ))}
                {!todos.length && (
                  <div className="rounded-xl border border-line bg-white px-4 py-4 text-center text-xs text-ink-500">暂无待办事项 · 可从上方发起跑道业务</div>
                )}
              </div>
            </div>
          </>
        )}

        {view.name === "list" && (
          <>
            <div className="scroll-none sticky -top-3 z-10 -mx-3.5 -mt-3 flex overflow-x-auto border-b border-line bg-paper px-2">
              {TABS.map(([label, match], i) => <button key={label} type="button" onClick={() => { setTab(i); setLimit(10); }} aria-pressed={tab === i} className={`h-11 flex-1 whitespace-nowrap border-b-2 px-1.5 text-xs ${tab === i ? "border-brand-600 font-semibold text-brand-700" : "border-transparent text-ink-600"}`}>{label}<span className="num ml-0.5 text-[11px] opacity-80">{mine.filter(match).length}</span></button>)}
            </div>
            {renderList(mine.filter(TABS[tab][1]), "暂无该状态下的业务")}
          </>
        )}

        {view.name === "new" && (
          <div className="rounded-xl border border-line bg-white p-4">
            {board.lock && <p className="mb-3 rounded-lg bg-warn-bg p-3 text-xs leading-5 text-warn">跑道已锁定，暂不能提交新申请。已填写内容会自动保留为草稿。</p>}
            <ActionForm action={view.action} onDone={after} />
          </div>
        )}

        {view.name === "pick" && view.fn === "linked" && (
          <>
            {rights.includes("direct") && <button type="button" disabled={!!board.lock} onClick={() => go({ name: "new", action: "direct" })} className="h-12 w-full rounded-xl border border-brand-500 bg-white px-3 text-sm font-medium text-brand-700 disabled:border-line disabled:bg-wash disabled:text-ink-500">直接申请（跳过预申请，仍需塔台审批）</button>}
            <h2 className="px-0.5 pt-1 text-[13px] font-semibold text-ink-800">已批准预申请 / 进入办理</h2>
            {renderList(entryJobs, "暂无可申请进入的预申请")}
          </>
        )}
        {view.name === "pick" && view.fn === "exit" && <><p className="px-0.5 text-xs text-ink-500">仅显示本人已进入、尚未确认退出的作业。</p>{renderList(exitJobs, "暂无待退出作业")}</>}
        {view.name === "pick" && view.fn === "patrol" && (
          <>
            <div className="grid grid-cols-[1fr_auto] gap-2.5">
              <button type="button" onClick={() => void create()} className="h-12 rounded-xl bg-brand-600 text-[15px] font-medium text-white active:bg-brand-700">新建巡检</button>
              <button type="button" onClick={() => go({ name: "pick", fn: "history" })} className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-ctl-line bg-white px-3.5 text-sm text-ink-800"><History size={16} />历史记录</button>
            </div>
            <h2 className="px-0.5 pt-1 text-[13px] font-semibold text-ink-800">继续办理</h2>
            {renderList(mine.filter((j) => j.patrol && !done(j)), "暂无进行中的巡检")}
          </>
        )}
        {view.name === "pick" && view.fn === "history" && renderList(mine.filter((j) => j.patrol && j.state === "已完成"), "暂无已完成巡检")}

        {view.name === "job" && (job ? <JobScreen key={job.id} job={job} onDone={after} /> : <p className="py-12 text-center text-sm text-ink-500">正在同步业务…</p>)}

        {view.name === "me" && (
          <>
            <section className="rounded-xl border border-line bg-white p-4">
              <div className="flex items-center gap-3.5">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-navy-900 text-base font-semibold text-white">{me.name.slice(0, 1)}</span>
                <div className="min-w-0">
                  <div className="text-lg font-semibold text-ink-900">{me.name}</div>
                  <div className="num text-xs text-ink-500">账号 {me.account} · {me.phone.slice(0, 3)}****{me.phone.slice(-4)}</div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
                {[["我的业务", mine.length], ["进行中", mine.filter((j) => !done(j)).length], ["已完成", mine.filter((j) => done(j)).length]].map(([l, v]) => (
                  <div key={l}><div className="num text-xl font-semibold text-ink-900">{v}</div><div className="text-xs text-ink-500">{l}</div></div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-line bg-white p-4">
              <h2 className="text-xs font-semibold text-ink-600">角色与权限</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(me.roles ?? []).map((r) => <Tag key={r} tone="info">{data.roles.find((x) => x.code === r)?.name ?? PRESET_ROLES.find((x) => x.code === r)?.name ?? "业务角色"}</Tag>)}
              </div>
            </section>

            <section className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {([["我的业务", () => go({ name: "list" })], ["返回系统首页", () => navigate("/portal")], ["退出登录", () => void logout().then(() => navigate("/mobile"))]] as [string, () => void][]).map(([label, fn]) => (
                <button key={label} type="button" onClick={fn} className="flex h-13 min-h-[52px] w-full items-center justify-between px-4 text-left text-[15px] text-ink-900 hover:bg-wash active:bg-wash">
                  <span className={label === "退出登录" ? "text-danger" : undefined}>{label}</span>
                  <ChevronRight size={16} className="text-ink-400" />
                </button>
              ))}
            </section>
            <p className="pt-1 text-center text-[11px] text-ink-500">保山云瑞机场 5G-A 防侵入监测平台 · SIMULATED</p>
          </>
        )}
      </main>

      {/* 仅根视图显示底部主导航；表单/详情等任务视图隐藏底栏，避免遮挡主按钮 */}
      {root && (
        <nav aria-label="主导航" className="grid shrink-0 grid-cols-3 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
          {([["home", "首页", Home], ["list", "业务", ListChecks], ["me", "我的", UserRound]] as const).map(([k, label, I]) => (
            <button
              key={k}
              type="button"
              aria-current={view.name === k ? "page" : undefined}
              onClick={() => go({ name: k } as View)}
              className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors", view.name === k ? "font-semibold text-brand-700" : "text-ink-500")}
            >
              <I size={20} />{label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
