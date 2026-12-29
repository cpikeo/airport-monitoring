import { useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardCheck, FilePlus2, Home, ListChecks, LogIn, LogOut, UserRound, History } from "lucide-react";
import { useApp } from "../store";
import { LoginForm } from "../views/Login";
import { ActionForm } from "./forms";
import { command, occupancy } from "../lib/runway";
import { StageRecords, StateBadge } from "../components/JobViews";
import { actions, busyState, display, done, last, names, next, overdue, refused, retryable, review, stage, stateLabel, steps, type Action, type Job } from "@/domain/runway";

type View = { name: "home" } | { name: "list" } | { name: "me" } | { name: "job"; id: string; back: View } | { name: "new"; action: "pre" | "direct" | "create" } | { name: "pick"; fn: "linked" | "exit" | "patrol" | "history" };

const TABS = [
  ["全部", () => true],
  ["待审批", (j: Job) => !!review(j)],
  ["待办理", (j: Job) => !done(j) && !review(j) && !refused(j) && !!next(j)],
  ["不同意", (j: Job) => refused(j)],
  ["已完成", (j: Job) => done(j)],
] as const;

function Card({ job, onOpen }: { job: Job; onOpen: () => void }) {
  const { board, op } = useApp();
  const mine = job.owner === board.actor.id;
  const todo = next(job);
  const reason = refused(job) ? [...job.history].reverse().find((h) => h.action === "review")?.data.note : "";
  const late = overdue(job, board.now);
  const run = (action: Action) => void op("runway.command", command(job, action, {}), actions[action] + "成功");
  return (
    <article className="rounded-xl border border-line bg-white p-4">
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <div className="flex items-start justify-between gap-2"><h3 className="text-[15px] font-medium text-ink-900">{job.unit || "场务巡检"} · {job.reason || "准备中"}</h3><StateBadge job={job} now={board.now} /></div>
        <div className="mt-2 space-y-0.5 text-xs leading-5 text-ink-500">
          <div>人员：{names(job.people)}　车辆：{names(job.vehicles)}</div>
          <div className="num">{job.entered ? `实际 ${display(job.entered)} → ${display(job.left)}` : `计划 ${display(job.start)} → ${display(job.end)}`}</div>
          {reason && <div className="text-danger">不同意原因：{reason}</div>}
          {late > 0 && <div className="text-danger">超时 {late} 分钟</div>}
        </div>
      </button>
      {mine && (
        <div className="mt-3 flex justify-end gap-2 text-sm">
          {review(job) && <button type="button" className="h-9 rounded-lg border border-line-strong px-3" onClick={() => window.confirm("确认撤回该申请？") && run("withdraw")}>撤回申请</button>}
          {refused(job) && <button type="button" className="h-9 rounded-lg border border-line-strong px-3" onClick={() => window.confirm("确认结束该申请？") && run("acknowledge")}>确认结束</button>}
          <button type="button" className="h-9 rounded-lg border border-line-strong px-3" onClick={onOpen}>详情</button>
          {todo && !review(job) && <button type="button" className="h-9 rounded-lg bg-brand-600 px-3 text-white" onClick={onOpen}>{retryable(job) ? "修改重提" : "继续办理"}</button>}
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
  const idx = (a: Action) => {
    if (a !== "review") return group.findIndex((g) => g.includes(a));
    return -1;
  };
  const records = { ...job, history: job.history.filter((h, i) => {
    let stepIdx = idx(h.action);
    for (let k = i - 1; stepIdx < 0 && k >= 0; k--) stepIdx = idx(job.history[k].action);
    if (h.action === "review") stepIdx = h.from === "待退出确认" ? (job.patrol ? 2 : 2) : h.from === "待进入审批" ? (job.patrol ? 0 : 1) : 0;
    return stepIdx === at;
  }) };
  const occ = occupancy(job, board.now);
  return (
    <div className="space-y-3" onTouchStart={(e) => setTouch(e.touches[0].clientX)} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touch; if (Math.abs(dx) > 70 && !(e.target as HTMLElement).closest("input,textarea,select")) setNode(Math.max(0, Math.min(flow.length - 1, at + (dx < 0 ? 1 : -1)))); }}>
      <ol className="flex rounded-xl border border-line bg-white p-2">
        {flow.map((s, i) => {
          const skipped = !job.patrol && i === 0 && job.way === "直接申请";
          return (
            <li key={s} className="flex-1">
              <button type="button" onClick={() => setNode(i)} aria-current={i === at ? "step" : undefined} className={`w-full border-b-2 pb-1 text-center text-xs ${i === at ? "border-brand-600 font-semibold text-brand-700" : i < current ? "border-ok-dot text-ink-700" : "border-line text-ink-400"}`}>
                <span className="num block text-base">{i + 1}</span>{s}{skipped && <span className="block text-[10px]">已跳过</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="rounded-xl border border-line bg-white p-4">
        <div className="flex items-start justify-between gap-2"><h3 className="font-medium">{job.unit || "场务巡检"} · {job.reason || "准备中"}</h3><StateBadge job={job} now={board.now} /></div>
        <dl className="mt-2 grid grid-cols-[96px_1fr] gap-y-1 text-xs leading-5">
          {[["申请人员", job.applicant], ["申请方式", job.way || "—"], ["计划时段", job.start ? `${display(job.start)} 至 ${display(job.end)}` : "—"], ["作业人员", names(job.people)], ["作业车辆", names(job.vehicles)], ["申请进入", display(last(job, "linked")?.data.time)], ["实际进入", display(job.entered)], ["实际退出", display(job.left)], ["实际占用", occ.实际占用], ["剩余时间", occ.剩余时间], ["授权状态", occ.授权状态], ["授权时段", occ.授权时段], ["关联设备", [...job.people, ...job.vehicles].map((m) => m.device).filter(Boolean).join("、") || "—"]].map(([k, v]) => (
            <div key={k} className="contents"><dt className="text-ink-500">{k}</dt><dd className="num text-ink-900">{v}</dd></div>
          ))}
        </dl>
      </div>
      {node !== null && node !== current && <button type="button" onClick={() => setNode(null)} className="h-10 w-full rounded-lg border border-brand-500 text-sm text-brand-700">返回当前办理</button>}
      {review(job) && at === current && <div className="rounded-xl border border-warn-dot/40 bg-warn-bg p-4 text-sm text-warn">等待塔台办理：{stateLabel(job.state)}。审批在后台或大屏完成。</div>}
      {/* 节点切换时仅隐藏表单，保留未提交输入 */}
      {todo && (
        <div className={`rounded-xl border border-line bg-white p-4 ${at === current ? "" : "hidden"}`}>
          <h3 className="mb-3 font-semibold">{retryable(job) ? "修改重提 · " : ""}{todo === "linked" ? "进入跑道申请" : todo === "instruction" ? "登记实际进入" : actions[todo]}</h3>
          <ActionForm key={job.id + todo} job={job} action={todo} onDone={onDone} />
          {todo === "pre" && job.state === "准备中" && board.actor.rights.includes("direct") && (
            <details className="mt-3"><summary className="min-h-10 text-sm text-brand-700">跳过预申请，直接申请进入</summary><div className="mt-3"><ActionForm job={job} action="direct" onDone={onDone} /></div></details>
          )}
        </div>
      )}
      <div className="rounded-xl border border-line bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold">{flow[at]} · 办理记录</h3>
        {records.history.length ? <StageRecords job={records} /> : <p className="text-xs text-ink-400">该节点暂无记录</p>}
      </div>
    </div>
  );
}

export default function Mobile() {
  const { me, board, logout, navigate, op } = useApp();
  const [view, setView] = useState<View>({ name: "home" });
  const [tab, setTab] = useState(0);
  const rights = board.actor.rights;
  const frame = "mx-auto flex h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden bg-paper shadow-pop";

  if (!me)
    return (
      <div className={frame}>
        <div className="bg-navy-900 px-6 pb-8 pt-12 text-white"><div className="text-xs text-navy-300">保山云瑞机场 ZPBS</div><h1 className="mt-1 text-2xl font-semibold">跑道业务登录</h1></div>
        <div className="flex-1 overflow-auto p-6">
          <LoginForm mobile onDone={() => navigate("/mobile")} />
          <button type="button" className="mt-6 min-h-11 w-full text-sm text-brand-700" onClick={() => navigate("/login")}>返回平台登录</button>
        </div>
      </div>
    );

  const mine = board.jobs.filter((j) => j.owner === board.actor.id);
  const todos = mine.filter((j) => !done(j) && !!next(j) && !review(j));
  const busy = busyState(board.lock, board.now);
  const late = board.lock ? overdue(board.lock, board.now) : 0;
  const open = (id: string) => setView({ name: "job", id, back: view });
  const after = (id?: string) => (id ? setView({ name: "job", id, back: { name: "home" } }) : setView({ name: "home" }));
  const job = view.name === "job" ? board.jobs.find((j) => j.id === view.id) : undefined;
  const create = async () => {
    const existing = mine.find((j) => j.state === "准备中");
    if (existing) return open(existing.id);
    const r = await op<{ id: string }>("runway.command", command(undefined, "create", {}), "已新建巡检");
    if (r && typeof r === "object") open(r.id);
  };
  const root = view.name === "home" || view.name === "list" || view.name === "me";
  const title = view.name === "home" ? "跑道业务" : view.name === "list" ? "我的业务" : view.name === "me" ? "我的" : view.name === "job" ? "业务详情" : view.name === "new" ? (view.action === "pre" ? "跑道预申请" : "直接申请进入") : { linked: "进入跑道申请", exit: "退出跑道申请", patrol: "场务巡检", history: "巡检历史记录" }[view.fn];

  const entryJobs = mine.filter((j) => !j.patrol && ["linked", "instruction", "actual"].includes(next(j) ?? "") || (!j.patrol && j.state === "待进入审批"));
  const exitJobs = mine.filter((j) => j.entered && !j.released && !j.replacedBy);
  const grid = [
    { label: "跑道预申请", icon: FilePlus2, ok: rights.includes("apply"), locked: !!board.lock, go: () => setView({ name: "new", action: "pre" }) },
    { label: "进入跑道申请", icon: LogIn, ok: rights.includes("apply"), locked: !!board.lock && !entryJobs.some((j) => j.id === board.lock!.id), go: () => setView({ name: "pick", fn: "linked" }) },
    { label: "退出跑道申请", icon: LogOut, ok: rights.includes("apply") || rights.includes("patrol"), locked: false, go: () => setView({ name: "pick", fn: "exit" }) },
    { label: "场务巡检", icon: ClipboardCheck, ok: rights.includes("patrol"), locked: false, go: () => setView({ name: "pick", fn: "patrol" }) },
  ];
  const list = (jobs: Job[], empty: string) => (jobs.length ? jobs.map((j) => <Card key={j.id} job={j} onOpen={() => open(j.id)} />) : <p className="py-10 text-center text-sm text-ink-400">{empty}</p>);

  return (
    <div className={frame}>
      <header className="flex h-14 shrink-0 items-center gap-2 bg-navy-900 px-3 text-white">
        {!root && <button type="button" aria-label="返回" className="grid size-10 place-items-center" onClick={() => setView(view.name === "job" ? view.back : { name: "home" })}><ChevronLeft /></button>}
        <h1 className="text-base font-semibold">{title}</h1>
        <span className="ml-auto text-xs text-navy-300">{me.name}</span>
      </header>
      <main className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
        {view.name === "home" && (
          <>
            <button type="button" disabled={!board.lock} onClick={() => board.lock && open(board.lock.id)} className={`block w-full rounded-xl p-4 text-left text-white ${busy === "空闲" ? "bg-[#1d5c45]" : late ? "bg-[#8f2f26]" : "bg-[#8a5a12]"}`}>
              <div className="text-xs opacity-80">跑道 01/19 占用状态</div>
              <div className="mt-1 flex items-end justify-between"><span className="text-3xl font-semibold">{busy === "空闲" ? "空闲" : "占用"}</span>{late > 0 && <span className="num text-lg">超时 {late} 分钟</span>}</div>
              <div className="mt-1 text-xs opacity-90">{board.lock ? `${board.lock.unit} · ${stateLabel(board.lock.state)}（查看详情）` : "当前无锁定业务"}</div>
            </button>
            <div className="grid grid-cols-2 gap-3">
              {grid.filter((g) => g.ok).map((g) => (
                <button key={g.label} type="button" disabled={g.locked} onClick={g.go} className="flex min-h-24 flex-col items-start justify-between rounded-xl border border-line bg-white p-4 text-left disabled:bg-wash disabled:text-ink-400">
                  <g.icon size={24} className={g.locked ? "" : "text-brand-600"} />
                  <span className="text-[15px] font-medium">{g.label}{g.locked && <span className="block text-[11px] font-normal">跑道锁定，暂不可申请</span>}</span>
                </button>
              ))}
            </div>
            {!grid.some((g) => g.ok) && <p className="rounded-xl bg-white p-4 text-sm text-ink-500">当前账号没有跑道业务办理权限。</p>}
            <h2 className="pt-2 text-sm font-semibold">本人待办（{todos.length}）</h2>
            {todos.map((j) => (
              <button key={j.id} type="button" onClick={() => open(j.id)} className="flex w-full items-center gap-3 rounded-xl border border-line bg-white p-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><StateBadge job={j} now={board.now} /></span>
                  <span className="mt-1 block truncate text-sm">{j.unit || "场务巡检"} · {j.reason || "准备"}</span>
                  <span className="num block text-[11px] text-ink-500">下一步：{next(j) === "instruction" ? "登记实际进入" : actions[next(j)!]} · 更新 {display(j.updated)}</span>
                </span>
                <ChevronRight size={18} className="text-ink-300" />
              </button>
            ))}
            {!todos.length && <p className="rounded-xl bg-white py-6 text-center text-sm text-ink-400">暂无待办</p>}
          </>
        )}
        {view.name === "list" && (
          <>
            <div className="sticky -top-3 z-10 -mx-3 -mt-3 flex overflow-x-auto border-b border-line bg-white px-2">
              {TABS.map(([label, match], i) => <button key={label} type="button" onClick={() => setTab(i)} className={`h-11 shrink-0 flex-1 border-b-2 text-sm ${tab === i ? "border-brand-600 font-semibold text-brand-700" : "border-transparent text-ink-500"}`}>{label}<sup className="num ml-0.5">{mine.filter(match).length}</sup></button>)}
            </div>
            {list(mine.filter(TABS[tab][1]), "暂无业务")}
          </>
        )}
        {view.name === "new" && (
          <div className="rounded-xl border border-line bg-white p-4">
            {board.lock ? <p className="text-sm text-warn">跑道已锁定，暂不能提交新申请。已填写内容会保留。</p> : null}
            <ActionForm action={view.action} onDone={after} />
          </div>
        )}
        {view.name === "pick" && view.fn === "linked" && (
          <>
            {rights.includes("direct") && <button type="button" disabled={!!board.lock} onClick={() => setView({ name: "new", action: "direct" })} className="h-12 w-full rounded-lg border border-brand-500 text-brand-700 disabled:opacity-50">直接申请（跳过预申请，仍需塔台审批）</button>}
            <h2 className="text-sm font-semibold">已批准预申请 / 进入办理</h2>
            {list(entryJobs, "暂无可申请进入的预申请")}
          </>
        )}
        {view.name === "pick" && view.fn === "exit" && <><p className="text-xs text-ink-500">仅显示本人已进入、尚未确认退出的作业。</p>{list(exitJobs, "暂无待退出作业")}</>}
        {view.name === "pick" && view.fn === "patrol" && (
          <>
            <button type="button" onClick={() => void create()} className="h-12 w-full rounded-lg bg-brand-600 text-white">新建巡检</button>
            <button type="button" onClick={() => setView({ name: "pick", fn: "history" })} className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-line-strong bg-white"><History size={16} />历史记录</button>
            <h2 className="text-sm font-semibold">继续办理</h2>
            {list(mine.filter((j) => j.patrol && !done(j)), "暂无进行中的巡检")}
          </>
        )}
        {view.name === "pick" && view.fn === "history" && list(mine.filter((j) => j.patrol && j.state === "已完成"), "暂无已完成巡检")}
        {view.name === "job" && (job ? <JobScreen key={job.id} job={job} onDone={after} /> : <p className="py-10 text-center text-sm text-ink-400">正在同步业务…</p>)}
        {view.name === "me" && (
          <>
            <div className="rounded-xl border border-line bg-white p-4"><div className="text-lg font-semibold">{me.name}</div><div className="num text-sm text-ink-500">账号 {me.account} · {me.phone.slice(0, 3)}****{me.phone.slice(-4)}</div></div>
            {[["我的业务", () => setView({ name: "list" })], ["返回系统首页", () => navigate("/portal")], ["退出登录", () => void logout().then(() => navigate("/mobile"))]].map(([label, go]) => (
              <button key={label as string} type="button" onClick={go as () => void} className="flex h-12 w-full items-center justify-between rounded-xl border border-line bg-white px-4 text-left">{label as string}<ChevronRight size={16} className="text-ink-300" /></button>
            ))}
          </>
        )}
      </main>
      <nav className="grid shrink-0 grid-cols-3 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        {([["home", "首页", Home], ["list", "业务", ListChecks], ["me", "我的", UserRound]] as const).map(([k, label, I]) => (
          <button key={k} type="button" onClick={() => setView({ name: k } as View)} className={`flex h-14 flex-col items-center justify-center text-[11px] ${view.name === k ? "text-brand-700" : "text-ink-500"}`}><I size={21} />{label}</button>
        ))}
      </nav>
    </div>
  );
}
