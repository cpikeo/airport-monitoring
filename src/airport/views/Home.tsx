import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUpRight, Ban, BarChart3, CalendarClock, ChevronRight, Radio, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { useApp } from "../store";
import { Donut, Legend } from "../components/charts";
import { StatusTag } from "../components/cells";
import { Button, Icon, Panel, Progress, Segmented, Select } from "../components/ui";
import { overdue } from "@/domain/runway";
import { ALERT_CLASSES, access, alertClass, dealState, type Device } from "@/domain/model";
import { navigateWithTab } from "../lib/router";
import { cn } from "../utils/cn";

/** 航空蓝为主轴的顶级仪表配色（宝蓝、天青、松石绿、琥珀、珊瑚红） */
const HOME_PALETTE = ["#1d5bd6", "#0ea5e9", "#14b8a6", "#f59e0b", "#e0483e", "#64748b"];
const PANEL_CLS = "rounded-xl border-[#e4ebf5] bg-white shadow-[0_8px_24px_-16px_rgba(15,42,85,0.16)]";

function Trend({ points }: { points: { date: string; n: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ w: 760, h: 240 });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setDim({ w: Math.max(280, Math.floor(el.clientWidth)), h: Math.max(130, Math.floor(el.clientHeight)) });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rawMax = Math.max(4, ...points.map((p) => p.n));
  const max = Math.ceil(rawMax / 4) * 4;
  const padL = 34, padR = 14, padT = 12, padB = 26;
  const plotW = dim.w - padL - padR;
  const baseY = dim.h - padB;
  const plotH = baseY - padT;
  const x = (i: number) => padL + (i * plotW) / Math.max(1, points.length - 1);
  const y = (n: number) => baseY - (n / max) * (plotH * 0.92);
  const last = points[points.length - 1];

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Escape") return;
    e.preventDefault();
    if (e.key === "Escape") { setHover(null); return; }
    const cur = hover ?? points.length - 1;
    setHover(Math.max(0, Math.min(points.length - 1, cur + (e.key === "ArrowRight" ? 1 : -1))));
  };

  return (
    <div
      ref={boxRef}
      className="relative min-h-0 w-full flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={() => setHover(null)}
      role="group"
      aria-label={`最近 30 天每日告警趋势图，峰值 ${rawMax} 起。使用左右方向键逐日查看明细，按 Escape 退出。`}
    >
      <svg
        viewBox={`0 0 ${dim.w} ${dim.h}`}
        className="block h-full w-full overflow-visible"
        role="img"
        aria-label={`最近 30 天每日告警起数折线图，峰值 ${rawMax} 起${hover !== null && points[hover] ? `，${points[hover].date} 为 ${points[hover].n} 起` : ""}`}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * dim.w;
          setHover(Math.max(0, Math.min(points.length - 1, Math.round(((px - padL) / plotW) * (points.length - 1)))));
        }}
      >
        <defs>
          <linearGradient id="home-trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2b6ef2" stopOpacity="0.24" />
            <stop offset="75%" stopColor="#2b6ef2" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#2b6ef2" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((k) => (
          <g key={k}>
            <line x1={padL} x2={dim.w - padR} y1={y(max * k)} y2={y(max * k)} stroke={k === 0 ? "#d6e0ef" : "#edf2f9"} strokeDasharray={k === 0 ? undefined : "3 4"} />
            <text x={padL - 9} y={y(max * k) + 4} textAnchor="end" fontSize="11" fill="#64748b" className="num">{Math.round(max * k)}</text>
          </g>
        ))}
        {points.length > 0 && (
          <>
            <path d={`M${points.map((p, i) => `${x(i)},${y(p.n)}`).join(" L")} L${x(points.length - 1)},${baseY} L${x(0)},${baseY} Z`} fill="url(#home-trend-fill)" />
            <polyline points={points.map((p, i) => `${x(i)},${y(p.n)}`).join(" ")} fill="none" stroke="#1d5bd6" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
            {last && <circle cx={x(points.length - 1)} cy={y(last.n)} r="3.5" fill="#1d5bd6" stroke="#ffffff" strokeWidth="1.8" />}
          </>
        )}
        {points.map((p, i) => (i % 5 === 0 || i === points.length - 1 ? <text key={p.date} x={x(i)} y={dim.h - 7} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} fontSize="11" fill="#64748b" className="num">{p.date.slice(5)}</text> : null))}
        {hover !== null && points[hover] && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={baseY} stroke="#3b6cb7" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(points[hover].n)} r="4.5" fill="#1d5bd6" stroke="#fff" strokeWidth="2" />
            <g transform={`translate(${Math.min(dim.w - 134, Math.max(padL + 4, x(hover) - 62))}, ${padT + 2})`}>
              <rect width="124" height="44" rx="6" fill="#0f2444" opacity="0.94" />
              <text x="11" y="18" fontSize="11" fill="#c7d6f2" className="num">{points[hover].date}</text>
              <text x="11" y="35" fontSize="12" fontWeight="600" fill="#ffffff" className="num">{points[hover].n} 起告警</text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}

export default function Home() {
  const { data, board, alerts, navigate, openAlert, has, fmtNow } = useApp();
  const [type, setType] = useState("全部");
  const [view, setView] = useState<"chart" | "table">("chart");
  const today = fmtNow.slice(0, 10);
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const minute = fmtNow.slice(0, 16).replace(" ", "T");
  const todays = alerts.filter((a) => a.time.startsWith(today));
  const yestCount = alerts.filter((a) => a.time.startsWith(yesterday)).length;
  const count = (s: string) => todays.filter((a) => dealState(a) === s).length;
  const highOpen = alerts.filter((a) => !a.closed && a.risk === "high");
  const dist = ALERT_CLASSES.map((label, i) => ({ label, value: todays.filter((a) => alertClass(a) === label).length, color: HOME_PALETTE[i % HOME_PALETTE.length] }));
  const matched30 = useMemo(
    () => alerts.filter((a) => type === "全部" || alertClass(a) === type),
    [alerts, type],
  );
  const trend = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(Date.parse(`${today}T00:00:00Z`) - (29 - i) * 86400000).toISOString().slice(0, 10);
    return { date, n: matched30.filter((a) => a.time.startsWith(date)).length };
  });
  const sum30 = trend.reduce((s, p) => s + p.n, 0);
  const peak = trend.reduce((b, p) => (p.n > b.n ? p : b), trend[0]);
  const severeToday = todays.filter((a) => alertClass(a) && a.risk === "high").length;

  const open = (id: string) => { openAlert(id); navigate("/alerts"); };
  const canAlarms = has("alarm-viewer");
  const lockJob = board.lock;
  const late = lockJob ? overdue(lockJob, board.now) : 0;
  const pendingReviews = board.jobs.filter((j) => !j.replacedBy && !j.released && j.state.startsWith("待")).length;
  const pendingVehicles = data.vehicles.filter((v) => v.reviewPending).length;
  const planlessDevices = data.terminals.filter((d) => access(d, "terminal", data.grants, minute).status === "无法判定").length
    + data.badges.filter((d) => access(d, "badge", data.grants, minute).status === "无法判定").length;

  const todos = [
    has("security-operator", "alarm-viewer") && highOpen.length > 0
      ? { key: "high", label: "严重告警未闭环", detail: "需优先核实并闭环处置", n: highOpen.length, tone: "danger" as const, go: () => navigateWithTab("/alerts", "open") }
      : null,
    pendingReviews > 0
      ? { key: "rw", label: "跑道业务待审批", detail: "预申请、进入或退出确认", n: pendingReviews, tone: "warn" as const, go: () => navigateWithTab("/runway", "review") }
      : null,
    late > 0
      ? { key: "late", label: "跑道作业超时占用", detail: `已超出计划结束时间 ${late} 分钟`, n: 1, tone: "danger" as const, go: () => navigate("/runway") }
      : null,
    pendingVehicles > 0 && has("vehicle-viewer")
      ? { key: "veh", label: "车辆准入待复核", detail: "档案变更后需复核有效授权", n: pendingVehicles, tone: "warn" as const, go: () => navigateWithTab("/vehicles", "rv") }
      : null,
    planlessDevices > 0 && has("badge-viewer", "terminal-viewer")
      ? { key: "sync", label: "设备授权同步异常", detail: "同步失败导致准入状态无法判定", n: planlessDevices, tone: "warn" as const, go: () => has("badge-viewer") ? navigateWithTab("/badges", "x") : navigateWithTab("/terminals", "x") }
      : null,
  ].filter(Boolean) as { key: string; label: string; detail: string; n: number; tone: "danger" | "warn"; go: () => void }[];

  const kpis = [
    { label: "今日告警总数", tab: "all", value: todays.length, sub: `昨日 ${yestCount} 起`, cls: "text-ink-900", icon: TriangleAlert, tint: "bg-[#eaf2ff] text-[#1d5bd6]", glow: "bg-[radial-gradient(circle,rgba(37,99,235,0.12),transparent_70%)]", card: "from-white to-[#f4f8ff] border-[#e2ebf8]" },
    { label: "待处置", tab: "open", value: count("未处置"), sub: count("未处置") ? `其中严重未闭环 ${highOpen.length} 起` : "当前无处置积压", cls: count("未处置") ? "text-danger" : "text-ink-900", icon: ShieldAlert, tint: count("未处置") ? "bg-[#fdeceb] text-[#dc2626]" : "bg-[#eaf2ff] text-[#1d5bd6]", glow: count("未处置") ? "bg-[radial-gradient(circle,rgba(220,38,38,0.10),transparent_70%)]" : "bg-[radial-gradient(circle,rgba(37,99,235,0.10),transparent_70%)]", card: count("未处置") ? "from-white to-[#fff6f5] border-[#f5dfdc]" : "from-white to-[#f4f8ff] border-[#e2ebf8]" },
    { label: "已处置", tab: "done", value: count("已处置"), sub: todays.length ? `今日闭环率 ${Math.round((count("已处置") / todays.length) * 100)}%` : "今日暂无告警", cls: "text-[#0f766e]", icon: ShieldCheck, tint: "bg-[#e6f7f4] text-[#0d9488]", glow: "bg-[radial-gradient(circle,rgba(13,148,136,0.11),transparent_70%)]", card: "from-white to-[#f3fbf9] border-[#dff1ed]" },
    { label: "误报", tab: "false", value: count("误报"), sub: todays.length ? `误报占比 ${Math.round((count("误报") / todays.length) * 100)}%` : "今日暂无告警", cls: "text-ink-900", icon: Ban, tint: "bg-[#eef3fc] text-[#3b6cb7]", glow: "bg-[radial-gradient(circle,rgba(59,108,183,0.10),transparent_70%)]", card: "from-white to-[#f4f8ff] border-[#e2ebf8]" },
  ];

  const deviceBlock = (title: string, list: Device[], kind: "badge" | "terminal", to: string, allowed: boolean) => {
    const online = list.filter((d) => d.online).length;
    const ok = list.filter((d) => access(d, kind, data.grants, minute).status === "已准入").length;
    const rate = list.length ? Math.round((ok / list.length) * 100) : 0;
    return (
      <div className="min-w-0 flex-1 px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-ink-900">{title}</span>
          {allowed && (
            <button type="button" onClick={() => navigate(to)} className="inline-flex items-center gap-0.5 rounded text-xs font-medium text-brand-700 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
              进入管理 <ArrowUpRight size={12} aria-hidden />
            </button>
          )}
        </div>
        <div className="mt-1.5 grid grid-cols-4 gap-2">
          {[["总数", list.length, "text-ink-900"], ["在线", online, "text-ok"], ["离线", list.length - online, list.length - online ? "text-ink-900" : "text-ink-500"], ["已准入", ok, "text-brand-700"]].map(([l, v, c]) => (
            <div key={l}>
              <div className="text-[11px] leading-4 text-ink-500">{l}</div>
              <div className={`num mt-0.5 text-lg font-bold leading-5 ${c}`}>{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2.5 text-xs text-ink-600">
          <Progress value={rate} tone={rate === 100 ? "ok" : "brand"} />
          <span className="num shrink-0 text-xs font-semibold leading-4 text-ink-800">{rate}%</span>
        </div>
      </div>
    );
  };

  return (
    <div className="flex w-full flex-col gap-3 xl:h-full xl:min-h-0">
      {/* 告警指标卡：独立悬浮质感，点击直达对应业务页签 */}
      <section aria-label="今日告警关键指标" className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <button
            type="button"
            key={k.label}
            disabled={!canAlarms}
            onClick={() => navigateWithTab("/alerts", k.tab)}
            title={canAlarms ? `查看${k.label}（定位至「${k.label}」对应列表页签）` : "当前账号无告警查看权限"}
            className={cn(
              "group relative flex items-center gap-3.5 overflow-hidden rounded-xl border bg-gradient-to-br px-4 py-3 text-left shadow-[0_8px_24px_-16px_rgba(15,42,85,0.16)] transition-all duration-200 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
              k.card,
              canAlarms ? "cursor-pointer hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-[0_14px_28px_-14px_rgba(29,91,214,0.24)]" : "cursor-default",
            )}
          >
            <span aria-hidden className={cn("pointer-events-none absolute -bottom-10 -right-6 size-32 rounded-full", k.glow)} />
            <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl shadow-[inset_0_0_0_1px_rgba(255,255,255,0.6)]", k.tint)}>
              <Icon icon={k.icon} size="lg" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium text-ink-600">{k.label}</span>
              <span className={cn("num mt-0.5 block text-[28px] font-bold leading-8 tracking-tight", k.cls)}>{k.value}</span>
              <span className="mt-0.5 block truncate text-xs text-ink-500">{k.sub}</span>
            </span>
            {canAlarms && <ChevronRight size={16} className="relative shrink-0 text-ink-300 transition-all group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />}
          </button>
        ))}
      </section>

      {/* 主分析区 + 右侧风险待办队列：桌面端精确填满一屏，左右底边严格对齐 */}
      <div className="grid min-h-0 flex-1 grid-cols-1 items-stretch gap-3 xl:grid-cols-[minmax(0,1fr)_350px] 2xl:grid-cols-[minmax(0,1fr)_384px]">
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <Panel
            title={<span className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-md bg-[#eaf2ff] text-[#1d5bd6]"><Icon icon={BarChart3} size="sm" /></span>告警态势分析</span>}
            className={cn("min-h-0 flex-1 [&>header]:min-h-[40px] [&>header]:py-1.5", PANEL_CLS)}
            extra={
              <div className="flex flex-wrap items-center gap-2">
                <Segmented label="图表展示方式" value={view} onChange={setView} items={[{ key: "chart", label: "趋势与分布" }, { key: "table", label: "数据表" }]} />
                <div className="w-32"><Select aria-label="预警类别" value={type} onChange={setType} options={["全部", ...ALERT_CLASSES]} /></div>
              </div>
            }
            bodyClass="flex min-h-0 flex-col"
          >
            <div className="grid shrink-0 grid-cols-2 gap-y-1.5 border-b border-line bg-gradient-to-r from-[#f8fbff] to-white px-4 py-2 sm:grid-cols-4 sm:divide-x sm:divide-line">
              {[["30 天累计", `${sum30} 起`], ["日均告警", `${(sum30 / 30).toFixed(1)} 起`], ["单日峰值", peak ? `${peak.n} 起（${peak.date.slice(5)}）` : "—"], ["今日严重告警", `${severeToday} 起`]].map(([l, v]) => (
                <div key={l} className="px-0 first:pl-0 sm:px-4 sm:first:pl-0">
                  <span className="text-[11px] leading-4 text-ink-500">{l}</span>
                  <div className="num text-[13px] font-semibold leading-5 text-ink-900">{v}</div>
                </div>
              ))}
            </div>
            {view === "chart" ? (
              <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_220px]">
                <div className="flex min-h-0 min-w-0 flex-col px-3.5 pb-1.5 pt-2">
                  <div className="mb-1 flex shrink-0 items-center justify-between text-xs text-ink-500">
                    <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#1d5bd6]" aria-hidden />{type === "全部" ? "全部类别" : type} · 单位：起 / 日</span>
                    <span className="hidden sm:inline">悬停或用方向键查看当日明细</span>
                  </div>
                  <Trend points={trend} />
                </div>
                <div className="flex min-h-0 flex-col justify-between overflow-hidden border-t border-line p-2.5 lg:border-l lg:border-t-0">
                  <div className="flex shrink-0 items-center justify-between text-xs leading-4">
                    <span className="font-semibold text-ink-800">今日类别分布</span>
                    <span className="num text-ink-500">{todays.length} 起</span>
                  </div>
                  <div className="flex min-h-0 flex-1 items-center justify-center py-1">
                    <Donut items={dist} size={92} center={{ value: todays.length, label: "今日总数" }} label="今日告警类别分布环形图" />
                  </div>
                  <div className="w-full shrink-0 [&_li]:gap-1.5 [&_li]:leading-4 [&_span]:text-[11px] [&_ul]:space-y-1.5"><Legend items={dist.map((d) => ({ label: d.label, value: d.value, color: d.color }))} /></div>
                </div>
              </div>
            ) : (
              <div className="scroll-thin min-h-0 flex-1 overflow-auto px-3 py-2">
                <table className="w-full text-left text-xs" aria-label="最近 30 天告警数据表">
                  <thead className="sticky top-0 bg-thead text-ink-600">
                    <tr><th scope="col" className="px-2 py-2 font-semibold">日期</th><th scope="col" className="px-2 py-2 text-right font-semibold">告警起数</th><th scope="col" className="px-2 py-2 text-right font-semibold">占 30 天总量</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[...trend].reverse().map((p) => (
                      <tr key={p.date} className={p.date === today ? "bg-brand-50/60" : ""}>
                        <td className="num px-2 py-1.5">{p.date}{p.date === today ? "（今日）" : ""}</td>
                        <td className="num px-2 py-1.5 text-right font-medium">{p.n}</td>
                        <td className="num px-2 py-1.5 text-right text-ink-500">{sum30 ? `${Math.round((p.n / sum30) * 1000) / 10}%` : "0%"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {(has("badge-viewer") || has("terminal-viewer")) && (
            <Panel title="设备在线与准入健康" className={cn("shrink-0 [&>header]:min-h-[38px] [&>header]:py-1.5", PANEL_CLS)} extra={<span className="inline-flex items-center gap-1 text-xs text-ink-500"><Radio size={12} aria-hidden />基于当前有效授权与同步状态</span>} bodyClass="p-0">
              <div className="flex flex-col divide-y divide-line sm:flex-row sm:divide-x sm:divide-y-0">
                {has("badge-viewer") && deviceBlock("工牌准入", data.badges, "badge", "/badges", true)}
                {has("terminal-viewer") && deviceBlock("车载定位终端准入", data.terminals, "terminal", "/terminals", true)}
              </div>
            </Panel>
          )}
        </div>

        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <Panel
            title="我的风险与待办"
            className={cn("shrink-0 [&>header]:min-h-[38px] [&>header]:py-1.5", PANEL_CLS)}
            extra={<span className="num rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{todos.length} 类待办</span>}
            bodyClass="flex min-h-0 flex-col p-2"
          >
            {todos.length ? (
              <ul className="max-h-[210px] min-h-0 space-y-1.5 overflow-y-auto scroll-thin xl:max-h-[24vh]">
                {todos.map((t) => (
                  <li key={t.key}>
                    <button
                      type="button"
                      onClick={t.go}
                      className="group flex w-full items-center gap-2.5 rounded-lg border border-[#e8eef7] bg-[#f8faff] px-2.5 py-1 text-left transition-colors hover:border-brand-300 hover:bg-white hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${t.tone === "danger" ? "bg-danger-bg text-danger" : "bg-warn-bg text-warn"}`}>
                        <Icon icon={t.key === "late" || t.key === "rw" ? CalendarClock : TriangleAlert} size="sm" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold leading-4 text-ink-900">{t.label}</span>
                        <span className="block truncate text-[11px] leading-4 text-ink-500">{t.detail}</span>
                      </span>
                      <span className={`num text-base font-bold ${t.tone === "danger" ? "text-danger" : "text-warn"}`}>{t.n}</span>
                      <ChevronRight size={14} className="shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-2.5 rounded-lg bg-ok-bg/60 px-3 py-2.5 text-xs text-ok">
                <Icon icon={ShieldCheck} size="sm" />
                <span>当前权限范围内无待办风险事项，各业务运行平稳</span>
              </div>
            )}
          </Panel>

          <Panel
            title="最新告警队列"
            className={cn("min-h-0 flex-1 [&>header]:min-h-[38px] [&>header]:py-1.5", PANEL_CLS)}
            extra={canAlarms ? <Button size="sm" variant="text" onClick={() => navigateWithTab("/alerts", "all")}>全部告警 <ArrowUpRight size={12} aria-hidden /></Button> : undefined}
            bodyClass="flex min-h-0 flex-col divide-y divide-line overflow-y-auto scroll-thin"
          >
            {alerts.slice(0, 6).map((a) => (
              <button
                type="button"
                key={a.id}
                disabled={!canAlarms}
                onClick={() => open(a.id)}
                className={`group flex min-h-[42px] flex-1 items-center gap-2.5 px-3.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${canAlarms ? "hover:bg-[#f5f9ff]" : "cursor-default"}`}
              >
                <span className={`size-1.5 shrink-0 rounded-full ring-4 ${a.closed ? "bg-ink-300 ring-ink-100" : a.risk === "high" ? "bg-danger ring-danger-bg" : "bg-warn-dot ring-warn-bg"}`} aria-label={a.risk === "high" ? "严重风险" : "一般风险"} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold leading-4 text-ink-900" title={a.title || a.desc}>{a.title || a.desc}</span>
                  <span className="num mt-0.5 block text-[11px] leading-4 text-ink-500">{a.time.slice(5, 16)} · {alertClass(a)}</span>
                </span>
                <StatusTag s={dealState(a)} />
                <ChevronRight size={14} className="shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />
              </button>
            ))}
            {!alerts.length && <div className="py-8 text-center text-xs text-ink-500">{canAlarms ? "暂无告警记录" : "当前账号无告警查看权限"}</div>}
          </Panel>
        </div>
      </div>
    </div>
  );
}
