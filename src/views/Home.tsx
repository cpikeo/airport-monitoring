"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  ClipboardCheck,
  RadioTower,
  Timer,
  TriangleAlert,
  ListChecks,
  PlaneTakeoff,
} from "lucide-react";
import { useApp, useCollection, PENDING_STATUS } from "../store";
import { ALERT_TYPE_LABEL, BASE_STATIONS, buildHourly } from "../data/mock";
import { AirfieldMap } from "../components/AirfieldMap";
import { AlertTile, KindChip, RISK_META, RiskTag, StatusTag } from "../components/cells";
import { Donut, Legend, PALETTE, StackedBars } from "../components/charts";
import { Button, Icon, Panel, type IconType } from "../components/ui";
import { cn } from "../utils/cn";

export default function Home() {
  const { alerts, navigate, openAlert, now } = useApp();
  const { rows: TERMINALS } = useCollection("terminals");
  const { rows: PATROLS } = useCollection("patrol");
  const { rows: RUNWAYS } = useCollection("runway");
  const hourly = useMemo(() => buildHourly(alerts), [alerts]);
  const pending = useMemo(
    () =>
      alerts
        .filter((a) => PENDING_STATUS.includes(a.status))
        .sort((a, b) => RISK_META[b.risk].order - RISK_META[a.risk].order || b.time.localeCompare(a.time)),
    [alerts],
  );
  const [sel, setSel] = useState<string | null>(null);
  const selected = alerts.find((a) => a.id === (sel ?? pending[0]?.id));
  const mapAlerts = alerts.filter((a) => !a.closed);

  const highPending = pending.filter((a) => a.risk === "high").length;
  const closedToday = alerts.filter((a) => a.closed).length;
  const termOnline = TERMINALS.filter((t) => t.status === "在线").length;
  const doneTasks = PATROLS.filter((t) => t.status === "已完成" || t.status === "有异常").length;
  const devTotal = TERMINALS.length + BASE_STATIONS.length;
  const devOnline = termOnline + BASE_STATIONS.length;

  const oldest = pending.filter((a) => a.status !== "处置中").reduce<number | null>((m, a) => {
    const t = new Date(a.time.replace(" ", "T")).getTime();
    return m === null ? t : Math.min(m, t);
  }, null);
  // 仅统计尚未有人接手的告警（待核实 / 待复核 / 已确认）
  const waitMin = oldest === null ? 0 : Math.max(0, Math.floor((now.getTime() - oldest) / 60000));

  const open = (id: string) => {
    openAlert(id);
    navigate("/alerts");
  };

  const typeDist = useMemo(() => {
    const m = new Map<string, number>();
    alerts.forEach((a) => m.set(ALERT_TYPE_LABEL[a.type], (m.get(ALERT_TYPE_LABEL[a.type]) ?? 0) + 1));
    return [...m.entries()].map(([label, value], i) => ({ label, value, color: PALETTE[i % PALETTE.length] })).sort((a, b) => b.value - a.value);
  }, [alerts]);

  const kpis: { icon: IconType; label: string; value: string; unit?: string; sub: string; tone?: "danger"; go: string }[] = [
    { icon: TriangleAlert, label: "待处置告警", value: String(pending.length), sub: `其中高风险 ${highPending} 条`, tone: "danger", go: "/alerts" },
    { icon: ListChecks, label: "告警总数 / 已闭环", value: `${alerts.length}`, unit: `/ ${closedToday}`, sub: `闭环率 ${alerts.length ? Math.round((closedToday / alerts.length) * 100) : 0}%`, go: "/alerts" },
    { icon: Timer, label: "最长待处置时长", value: String(waitMin), unit: "min", sub: waitMin > 5 ? "超出 5 min 响应目标" : "目标 ≤ 5 min · 达标", tone: waitMin > 5 ? "danger" : undefined, go: "/alerts" },
    { icon: RadioTower, label: "设备在线率", value: ((devOnline / devTotal) * 100).toFixed(1), unit: "%", sub: `基站 3/3 · 车载终端 ${termOnline}/${TERMINALS.length}`, go: "/terminals" },
    { icon: ClipboardCheck, label: "巡检任务完成", value: `${doneTasks}`, unit: `/ ${PATROLS.length}`, sub: `${PATROLS.length ? Math.round((doneTasks / PATROLS.length) * 100) : 0}% · ${PATROLS.filter((t) => t.status === "执行中").length} 项执行中`, go: "/patrol" },
  ];

  const runwayLive = RUNWAYS.filter((r) => r.status === "进行中" || r.status === "超时滞留" || r.status === "未授权");

  return (
    <div className="mx-auto flex max-w-[1760px] flex-col gap-4 lg:h-full lg:min-h-[630px]">
      {/* KPI strip */}
      <section className="grid grid-cols-2 divide-line overflow-hidden rounded-lg border border-line bg-white md:grid-cols-3 lg:grid-cols-5 lg:divide-x">
        {kpis.map((k, i) => (
          <button
            key={k.label}
            onClick={() => navigate(k.go)}
            className={cn(
              "group flex flex-col gap-1 px-5 py-3 text-left transition-colors hover:bg-paper-2",
              i > 0 && "border-t border-line lg:border-t-0",
            )}
          >
            <span className="flex items-center justify-between text-xs text-ink-500">
              <span className="flex items-center gap-1.5">
                <Icon icon={k.icon} size="sm" className={k.tone === "danger" ? "text-danger" : "text-ink-400"} />
                {k.label}
              </span>
              <Icon icon={ArrowUpRight} size="sm" className="text-ink-300 opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
            <span className="flex items-baseline gap-1.5">
              <span className={cn("num text-[26px] font-semibold leading-8", k.tone === "danger" ? "text-danger" : "text-ink-900")}>{k.value}</span>
              {k.unit && <span className="num text-xs text-ink-500">{k.unit}</span>}
            </span>
            <span className="text-xs text-ink-500">{k.sub}</span>
          </button>
        ))}
      </section>

      {/* Situation */}
      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]">
        <Panel
          className="lg:col-span-8"
          title="运行态势"
          extra={
            <span className="flex items-center gap-4">
              {[["高风险", "#a8382d"], ["中风险", "#c08a2b"], ["低风险", "#3d74c4"]].map(([l, c]) => (
                <span key={l} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: c }} />{l}</span>
              ))}
              <span className="hidden items-center gap-1.5 sm:flex"><span className="size-2 rounded-[2px] bg-navy-900" />5G-A 基站</span>
            </span>
          }
          bodyClass="flex flex-col"
        >
          <div className="min-h-[260px] flex-1 border-b border-line bg-[#f4f3ef]">
            <AirfieldMap alerts={mapAlerts} selected={selected?.id} onSelect={setSel} runwayState={{ runway: "busy" }} />
          </div>
          {selected ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
              <AlertTile type={selected.type} />
              <div className="min-w-0 flex-1 leading-[18px]">
                <div className="flex items-center gap-2 font-medium">{selected.title}<RiskTag risk={selected.risk} /><StatusTag s={selected.status} /></div>
                <div className="truncate text-xs text-ink-500">{selected.target} · {selected.area} · <span className="num">{selected.time.slice(11)}</span></div>
              </div>
              <Button size="sm" onClick={() => open(selected.id)}>查看详情</Button>
            </div>
          ) : (
            <div className="px-4 py-3 text-xs text-ink-500">当前无未闭环告警</div>
          )}
        </Panel>

        <Panel
          className="lg:col-span-4"
          title="待处置告警"
          bodyClass="relative"
          extra={<button className="text-brand-600 hover:text-brand-700" onClick={() => navigate("/alerts")}>全部 {pending.length} 条 →</button>}
        >
          <ul className="scroll-thin max-h-[420px] divide-y divide-line overflow-auto lg:absolute lg:inset-0 lg:max-h-none">
            {pending.map((a) => (
              <li key={a.id}>
                <button
                  onClick={() => setSel(a.id)}
                  onDoubleClick={() => open(a.id)}
                  className={cn(
                    "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-paper-2",
                    selected?.id === a.id && "bg-brand-50/60",
                  )}
                >
                  <span className={cn("mt-1.5 h-8 w-0.5 shrink-0 rounded-full", a.risk === "high" ? "bg-danger" : a.risk === "mid" ? "bg-warn-dot" : "bg-info-dot")} />
                  <div className="min-w-0 flex-1 leading-[18px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-medium text-ink-900">{a.title}<KindChip kind={a.kind} /></span>
                      <span className="num shrink-0 text-xs text-ink-500">{a.time.slice(11, 16)}</span>
                    </div>
                    <div className="truncate text-xs text-ink-500">{a.target} · {a.area}</div>
                  </div>
                  <StatusTag s={a.status} />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* Analysis */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-5" title="24 小时告警趋势" extra={<span className="num">截至 {now.toTimeString().slice(0, 5)}</span>} bodyClass="p-4">
          <StackedBars data={hourly} height={132} highlightFrom={16} />
          <div className="mt-3 flex items-center gap-4 text-xs text-ink-500">
            {[["高风险", "#a8382d"], ["中风险", "#c9a05a"], ["低风险", "#8fa9c8"]].map(([l, c]) => (
              <span key={l} className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: c }} />{l}</span>
            ))}
          </div>
        </Panel>

        <Panel className="lg:col-span-3" title="事件类型分布" bodyClass="flex flex-col items-center gap-4 p-4 sm:flex-row lg:flex-col xl:flex-row">
          <Donut items={typeDist} size={124} center={{ value: alerts.length, label: "事件" }} />
          <div className="w-full flex-1"><Legend items={typeDist.map((t) => ({ label: t.label, value: t.value, color: t.color }))} /></div>
        </Panel>

        <Panel className="lg:col-span-4" title="设备与跑道状态" extra={<Icon icon={Activity} size="sm" className="text-ink-400" />} bodyClass="p-4">
          <div className="mb-2 text-xs font-medium text-ink-500">5G-A 通感基站</div>
          <ul className="space-y-2">
            {BASE_STATIONS.map((b) => (
              <li key={b.code} className="flex items-center justify-between text-[13px]">
                <span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-ok-dot" /><span className="num text-xs">{b.code}</span><span className="text-ink-500">{b.name}</span></span>
                <span className="num text-xs text-ink-500">{b.targets} 目标 · {b.latency} ms</span>
              </li>
            ))}
          </ul>
          <div className="mb-2 mt-4 flex items-center justify-between border-t border-line pt-3 text-xs font-medium text-ink-500">
            <span className="flex items-center gap-1.5"><Icon icon={PlaneTakeoff} size="sm" />跑道占用</span>
            <button className="font-normal text-brand-600 hover:text-brand-700" onClick={() => navigate("/runway")}>进出管理 →</button>
          </div>
          <ul className="space-y-2">
            {runwayLive.slice(0, 3).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate"><span className="text-ink-900">{r.subject}</span><span className="text-ink-500"> · {r.runway}</span></span>
                <StatusTag s={r.status} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>

    </div>
  );
}
