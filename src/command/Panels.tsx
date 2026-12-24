"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft, Box, Boxes, Crosshair, Database, Eye, Globe, History, Layers, Locate, Maximize2, Minimize2, Pause, Play, RotateCcw, Route, Search,
  SkipBack, SkipForward, X, Map as MapIcon, Navigation, ScanSearch, Wind,
} from "lucide-react";
import { useApp } from "@/store";
import { alertTimeline, type AlertItem } from "@/data/mock";
import { actions, LAYER_DEFS, objectById, passesFilter, useCmd, ALL_OBJECT_TYPES } from "./store";
import { ObjectIcon } from "./icons";
import { REPLAY_SPAN_MS, bizNowMs } from "./useFeed";
import { parseLocal } from "@/spatial/sim";
import { TYPE_LABEL, isAir, type ObjectType, type SensorObject, type SpatialObject } from "@/spatial/types";
import { GEO_READINESS } from "@/geo/airport";
import manifest from "@/data/assets/manifest.generated.json";
import { cn } from "@/utils/cn";

/* ------------------------------- formatting ------------------------------- */
const TZ = "Asia/Shanghai";
const parts = (ms: number) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(ms).map((x) => [x.type, x.value]));
  return p as Record<string, string>;
};
export const fmtHMS = (ms: number) => { const p = parts(ms); return `${p.hour}:${p.minute}:${p.second}`; };
export const fmtFull = (ms: number) => { const p = parts(ms); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`; };
const fmtIso = (iso: string) => `${fmtFull(Date.parse(iso))} +08:00`;

const MODE_CHIP = { SIMULATED: ["模拟", "sim"], LIVE: ["实时", "ok"], OFFLINE: ["离线", "off"], UNKNOWN: ["未知", "off"] } as const;
const FRESH_CHIP = { FRESH: ["新鲜", "ok"], STALE: ["滞后", "warn"], OFFLINE: ["离线", "off"], UNKNOWN: ["未知", "off"] } as const;
const RISK_TEXT = { high: "高风险", mid: "中风险", low: "低风险", none: "—" } as const;
const Chip = ({ tone, children, title }: { tone?: string; children: ReactNode; title?: string }) => <span className="cc-chip" data-tone={tone} title={title}>{children}</span>;
const Section = ({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) => (
  <section className="border-b border-[var(--cc-line)] px-3 py-3">
    <div className="mb-2 flex items-center justify-between"><h3 className="cc-h">{title}</h3>{right}</div>
    {children}
  </section>
);

/* --------------------------------- top bar --------------------------------- */
export function TopBar({ fullscreen, onFullscreen }: { fullscreen: boolean; onFullscreen: () => void }) {
  const { alerts, now } = useApp();
  const snap = useCmd((s) => s.snapshot);
  const mode = useCmd((s) => s.timeMode);
  const replayT = useCmd((s) => s.replayT);
  const view = useCmd((s) => s.view);
  const panel = useCmd((s) => s.panel);
  const feedError = useCmd((s) => s.feedError);
  const at = mode === "live" ? bizNowMs(now) : replayT;
  const open = alerts.filter((a) => !a.closed && parseLocal(a.time) <= at);
  const airHigh = open.filter((a) => a.kind === "air" && a.risk === "high").length;
  const grdHigh = open.filter((a) => a.kind === "ground" && a.risk === "high").length;
  const air = snap?.objects.filter((o) => isAir(o.object_type)).length ?? 0;
  const gnd = snap?.objects.filter((o) => !isAir(o.object_type) && o.object_type !== "fence").length ?? 0;
  const sOn = snap?.sensors.filter((s) => s.status === "在线").length ?? 0;
  const overall = open.some((a) => a.risk === "high") ? ["需处置", "bad"] : open.some((a) => a.risk === "mid") ? ["关注", "warn"] : ["正常", "ok"];
  return (
    <header className="col-span-3 flex items-center gap-5 border-b border-[var(--cc-line)] bg-[var(--cc-navy)] px-4">
      <Link href="/" className="cc-btn" title="返回运行监测后台"><ArrowLeft size={16} strokeWidth={1.75} />后台</Link>
      <div className="flex items-baseline gap-2"><span className="text-[15px] font-semibold text-[var(--cc-soft)]">保山云瑞机场</span><span className="text-[11px] text-[var(--cc-dim)]">ZPBS · 空地一体化数字孪生</span></div>
      <div className="mx-1 h-5 w-px bg-[var(--cc-line-strong)]" />
      <div className="flex items-center gap-4 text-[12px]">
        <Stat label="数据模式"><Chip tone="sim" title="当前全部目标位置均为模拟数据，业务身份来自后台数据库">模拟 SIMULATED</Chip></Stat>
        <Stat label="空中"><span className="cc-num text-[var(--cc-soft)]">{air}</span><span className="text-[var(--cc-dim)]"> 目标</span>{airHigh > 0 && <span className="ml-1.5 text-[var(--cc-red)]">{airHigh} 高风险</span>}</Stat>
        <Stat label="地面"><span className="cc-num text-[var(--cc-soft)]">{gnd}</span><span className="text-[var(--cc-dim)]"> 目标</span>{grdHigh > 0 && <span className="ml-1.5 text-[var(--cc-red)]">{grdHigh} 高风险</span>}</Stat>
        <Stat label="设备"><span className="cc-num text-[var(--cc-soft)]">{sOn}/{snap?.sensors.length ?? 0}</span><span className="text-[var(--cc-dim)]"> 在线</span></Stat>
        <Stat label="待处置告警"><span className="cc-num text-[var(--cc-soft)]">{open.length}</span></Stat>
        <Stat label="整体"><Chip tone={overall[1]}>{overall[0]}</Chip></Stat>
        {feedError && <Chip tone="bad" title={feedError}>数据源异常</Chip>}
      </div>
      <div className="ml-auto flex items-center gap-3">
        <div className="text-right leading-tight">
          <div className="text-[10.5px] text-[var(--cc-dim)]">{mode === "live" ? "演示时钟（模拟运行）" : "回放时间"} · UTC+8</div>
          <div className={cn("cc-num text-[15px] font-medium", mode === "replay" ? "text-[var(--cc-amber)]" : "text-[var(--cc-soft)]")}>{fmtFull(at)}</div>
        </div>
        <div className="flex overflow-hidden rounded-[6px] border border-[var(--cc-line)]" role="group" aria-label="二维 / 三维切换">
          {(["3d", "2d"] as const).map((v) => (
            <button key={v} className="cc-btn !rounded-none !border-0" data-active={view === v} aria-pressed={view === v} onClick={() => actions.setView(v)} title={v === "3d" ? "三维（Cesium）" : "二维（MapLibre）"}>
              {v === "3d" ? <Globe size={16} strokeWidth={1.75} /> : <MapIcon size={16} strokeWidth={1.75} />}{v === "3d" ? "三维" : "二维"}
            </button>
          ))}
        </div>
        <button className="cc-btn" aria-pressed={panel === "layers"} onClick={() => actions.setPanel("layers")} title="图层控制"><Layers size={16} strokeWidth={1.75} />图层</button>
        <button className="cc-btn" aria-pressed={panel === "data"} onClick={() => actions.setPanel("data")} title="数据质量 · 三维资产 · 运行状态"><Database size={16} strokeWidth={1.75} />数据与验证</button>
        <button className="cc-btn" onClick={onFullscreen} title={fullscreen ? "退出全屏" : "全屏"} aria-label="全屏">{fullscreen ? <Minimize2 size={16} strokeWidth={1.75} /> : <Maximize2 size={16} strokeWidth={1.75} />}</button>
      </div>
    </header>
  );
}
const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col leading-tight"><span className="text-[10.5px] text-[var(--cc-dim)]">{label}</span><span className="flex items-center">{children}</span></div>
);

/* --------------------------------- left panel --------------------------------- */
const GROUPS: { label: string; types: ObjectType[] }[] = [
  { label: "鸟类 · 鸟群", types: ["bird", "flock"] }, { label: "无人机", types: ["drone"] }, { label: "不明空中目标", types: ["unknown_air"] },
  { label: "车辆", types: ["vehicle"] }, { label: "人员", types: ["person"] }, { label: "航空器", types: ["aircraft"] }, { label: "异物 · 不明地面", types: ["fod", "unknown_ground"] },
];

export function LeftPanel() {
  const snap = useCmd((s) => s.snapshot);
  const filter = useCmd((s) => s.filter);
  const sel = useCmd((s) => s.selectedId);
  const objs = snap?.objects ?? [];
  const count = (ts: ObjectType[]) => objs.filter((o) => ts.includes(o.object_type));
  const flockBirds = objs.filter((o) => o.object_type === "flock").reduce((a, o) => a + (o.count ?? 0), 0) + objs.filter((o) => o.object_type === "bird").length;
  const veh = objs.filter((o) => o.object_type === "vehicle");
  const modeCount = (m: string) => objs.filter((o) => o.data_mode === m).length;
  return (
    <aside className="cc-panel flex min-h-0 flex-col overflow-y-auto border-y-0 border-l-0">
      <Section title="对象筛选" right={<button className="text-[11px] text-[var(--cc-dim)] hover:text-[var(--cc-soft)]" onClick={() => { actions.setFilter({ types: ALL_OBJECT_TYPES, risk: "all", query: "" }); }}>重置</button>}>
        <div className="space-y-0.5">
          {GROUPS.map((g) => {
            const n = count(g.types).length; const on = g.types.every((t) => filter.types.includes(t));
            return (
              <button key={g.label} className="cc-row !border-b-0 !px-2 !py-1.5 rounded-[4px]" aria-pressed={on} onClick={() => actions.toggleType(g.types)} title={on ? "点击隐藏该类对象" : "点击显示该类对象"}>
                <ObjectIcon type={g.types[0]} size={18} state={on ? "active" : "disabled"} />
                <span className={cn("flex-1", on ? "text-[var(--cc-soft)]" : "text-[var(--cc-mute)] line-through")}>{g.label}</span>
                <span className="cc-num text-[var(--cc-soft)]">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex gap-1.5" role="group" aria-label="风险筛选">
          {([["all", "全部"], ["mid", "中高风险"], ["high", "仅高风险"]] as const).map(([k, l]) => (
            <button key={k} className="cc-btn flex-1 justify-center !px-1" data-active={filter.risk === k} aria-pressed={filter.risk === k} onClick={() => actions.setFilter({ risk: k })}>{l}</button>
          ))}
        </div>
      </Section>

      <Section title="空中态势">
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[12px]">
          <Metric label="鸟类个体（含鸟群）" value={flockBirds} unit="只" />
          <Metric label="无人机" value={count(["drone"]).length} unit="架" tone={count(["drone"]).length ? "warn" : undefined} />
          <Metric label="不明空中目标" value={count(["unknown_air"]).length} unit="个" tone={count(["unknown_air"]).length ? "bad" : undefined} />
          <Metric label="鸟群" value={count(["flock"]).length} unit="群" />
        </div>
        <p className="mt-2 text-[11px] leading-snug text-[var(--cc-mute)]">高度参考：AGL（离地高度，业务库未声明基准，按 AGL 处理）。鸟类与无人机使用独立身份与图标。</p>
      </Section>

      <Section title="地面态势">
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          <Metric label="车辆在线" value={veh.filter((v) => v.data_mode !== "OFFLINE").length} unit="辆" />
          <Metric label="车辆离线" value={veh.filter((v) => v.data_mode === "OFFLINE").length} unit="辆" tone={veh.some((v) => v.data_mode === "OFFLINE") ? "off" : undefined} />
          <Metric label="人员目标" value={count(["person"]).length} unit="人" tone={count(["person"]).length ? "warn" : undefined} />
          <Metric label="异物 FOD" value={count(["fod"]).length} unit="处" tone={count(["fod"]).length ? "warn" : undefined} />
        </div>
      </Section>

      <Section title="传感器">
        <div className="-mx-3">
          {(snap?.sensors ?? []).map((s) => (
            <button key={s.object_id} className="cc-row" aria-selected={sel === s.object_id} onClick={() => actions.select(s.object_id, { fly: true })}>
              <ObjectIcon type="sensor" size={18} state={s.status === "在线" ? "active" : "disabled"} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[var(--cc-soft)]">{s.label}</span><span className="block text-[11px] text-[var(--cc-dim)]">{s.object_id} · 覆盖 {s.coverage_radius_m} m（配置）</span></span>
              <span className="text-right"><Chip tone={s.status === "在线" ? "ok" : "off"}>{s.status}</Chip><span className="mt-0.5 block text-[11px] text-[var(--cc-dim)]">范围内 {String(s.props["覆盖内目标数"] ?? 0)}</span></span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="气象" right={<Chip tone="off">未接入</Chip>}>
        <div className="flex items-start gap-2 text-[12px] text-[var(--cc-dim)]"><Wind size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" /><span>风速 · 风向 · 温度 · 能见度 · 云底高度尚无气象设备接入，不显示任何数值（MISSING）。</span></div>
      </Section>

      <Section title="数据可信度">
        <div className="space-y-1 text-[12px]">
          <div className="flex justify-between"><span className="text-[var(--cc-dim)]">模拟 SIMULATED</span><span className="cc-num text-[var(--cc-soft)]">{modeCount("SIMULATED")}</span></div>
          <div className="flex justify-between"><span className="text-[var(--cc-dim)]">离线 OFFLINE</span><span className="cc-num text-[var(--cc-soft)]">{modeCount("OFFLINE")}</span></div>
          <div className="flex justify-between"><span className="text-[var(--cc-dim)]">实时 LIVE</span><span className="cc-num text-[var(--cc-soft)]">{modeCount("LIVE")}</span></div>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-[var(--cc-mute)]">当前尚未接入真实感知设备：位置为沿 OSM 路径/跑道推算的模拟轨迹，业务编号与状态来自后台数据库。仅供可视化辅助，不得用于航空安全决策。</p>
      </Section>
    </aside>
  );
}
const Metric = ({ label, value, unit, tone }: { label: string; value: number; unit: string; tone?: string }) => (
  <div><div className="text-[11px] text-[var(--cc-dim)]">{label}</div><div className={cn("cc-num text-[20px] font-medium leading-tight", tone === "bad" ? "text-[var(--cc-red)]" : tone === "warn" ? "text-[var(--cc-amber)]" : tone === "off" ? "text-[var(--cc-dim)]" : "text-[var(--cc-soft)]")}>{value}<span className="ml-1 text-[11px] font-normal text-[var(--cc-dim)]">{unit}</span></div></div>
);

/* --------------------------------- right panel --------------------------------- */
const RISK_ORD = { high: 0, mid: 1, low: 2, none: 3 } as const;

export function RightPanel() {
  const { alerts, now } = useApp();
  const snap = useCmd((s) => s.snapshot);
  const filter = useCmd((s) => s.filter);
  const sel = useCmd((s) => s.selectedId);
  const selAlert = useCmd((s) => s.selectedAlertId);
  const layers = useCmd((s) => s.layers);
  const mode = useCmd((s) => s.timeMode);
  const replayT = useCmd((s) => s.replayT);
  const [tab, setTab] = useState<"targets" | "alerts">("targets");
  const at = mode === "live" ? bizNowMs(now) : replayT;
  const list = useMemo(
    () => (snap?.objects ?? []).filter((o) => passesFilter(o, filter) && (isAir(o.object_type) ? layers.air : layers.ground)).sort((a, b) => RISK_ORD[a.risk] - RISK_ORD[b.risk] || a.label.localeCompare(b.label, "zh")),
    [snap, filter, layers.air, layers.ground],
  );
  const visAlerts = useMemo(() => alerts.filter((a) => parseLocal(a.time) <= at).sort((a, b) => (a.closed === b.closed ? parseLocal(b.time) - parseLocal(a.time) : a.closed ? 1 : -1)), [alerts, at]);
  const hasSel = sel || selAlert;
  return (
    <aside className="cc-panel flex min-h-0 flex-col border-y-0 border-r-0">
      <div className="flex items-center gap-1 border-b border-[var(--cc-line)] px-2 pt-2">
        {([["targets", `目标 ${list.length}`], ["alerts", `告警 ${visAlerts.filter((a) => !a.closed).length}`]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("h-8 px-3 text-[12.5px] border-b-2", tab === k ? "border-[var(--cc-cyan)] text-[var(--cc-soft)]" : "border-transparent text-[var(--cc-dim)] hover:text-[var(--cc-text)]")}>{l}</button>
        ))}
        <label className="ml-auto mb-1 flex h-7 items-center gap-1.5 rounded-[6px] border border-[var(--cc-line)] bg-[var(--cc-graphite)] px-2">
          <Search size={14} strokeWidth={1.75} className="text-[var(--cc-dim)]" />
          <input value={filter.query} onChange={(e) => actions.setFilter({ query: e.target.value })} placeholder="编号 / 名称" aria-label="搜索目标" className="w-[104px] bg-transparent text-[12px] text-[var(--cc-soft)] outline-none placeholder:text-[var(--cc-mute)]" />
        </label>
      </div>
      <div className={cn("min-h-0 flex-1 overflow-y-auto", hasSel && "max-h-[46%]")} style={hasSel ? { flex: "0 1 46%" } : undefined}>
        {tab === "targets" ? (
          list.length ? list.map((o) => <TargetRow key={o.object_id} o={o} selected={sel === o.object_id} />) : <Empty text={snap ? "没有符合筛选条件的目标" : "正在连接数据源…"} />
        ) : visAlerts.length ? (
          visAlerts.map((a) => <AlertRow key={a.id} a={a} selected={selAlert === a.id} />)
        ) : <Empty text="当前时刻没有告警" />}
      </div>
      {hasSel && <Inspector />}
    </aside>
  );
}
const Empty = ({ text }: { text: string }) => <div className="px-4 py-10 text-center text-[12px] text-[var(--cc-mute)]">{text}</div>;

function TargetRow({ o, selected }: { o: SpatialObject; selected: boolean }) {
  return (
    <button className="cc-row" aria-selected={selected} onClick={() => actions.select(o.object_id, { fly: true })} onMouseEnter={() => hover(o.object_id)} onMouseLeave={() => hover(null)}>
      <ObjectIcon type={o.object_type} size={18} state={o.data_mode === "OFFLINE" ? "disabled" : o.risk === "high" ? "alert" : selected ? "selected" : "default"} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[var(--cc-soft)]">{o.label}</span>
        <span className="block truncate text-[11px] text-[var(--cc-dim)]">{o.object_id} · {isAir(o.object_type) ? `${Math.round(o.altitude)} m AGL · ` : ""}{o.speed.toFixed(1)} m/s</span>
      </span>
      <span className="flex flex-col items-end gap-0.5"><span className="flex items-center gap-1.5"><span className="cc-dot" data-risk={o.risk} /><span className="text-[11px] text-[var(--cc-dim)]">{RISK_TEXT[o.risk]}</span></span><Chip tone={FRESH_CHIP[o.freshness][1]}>{FRESH_CHIP[o.freshness][0]}</Chip></span>
    </button>
  );
}
import { set as setStore } from "./store";
const hover = (id: string | null) => setStore({ hoverId: id });

function AlertRow({ a, selected }: { a: AlertItem; selected: boolean }) {
  return (
    <button className="cc-row" aria-selected={selected} onClick={() => actions.selectAlert(a.id)}>
      <span className="cc-dot" data-risk={a.closed ? "none" : a.risk} />
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate", a.closed ? "text-[var(--cc-dim)]" : "text-[var(--cc-soft)]")}>{a.title} · {a.target}</span>
        <span className="block truncate text-[11px] text-[var(--cc-dim)]">{a.id.slice(-3)} · {a.area} · {a.time.slice(11)}</span>
      </span>
      <Chip tone={a.closed ? "off" : a.risk === "high" ? "bad" : a.risk === "mid" ? "warn" : undefined}>{a.status}</Chip>
    </button>
  );
}

/* --------------------------------- inspector --------------------------------- */
function Inspector() {
  const app = useApp();
  const st = useCmd((s) => s);
  const o = objectById(st, st.selectedId);
  const alert = app.alerts.find((a) => a.id === st.selectedAlertId) ?? null;
  const follow = st.follow;
  const sensor = o && o.object_type === "sensor" ? (o as SensorObject) : null;
  const obj = o && !sensor ? (o as SpatialObject) : null;
  const close = () => actions.select(null, { alertId: null });
  const bk = obj?.business;
  const vehicle = bk?.collection === "vehicles" ? app.data.vehicles.find((v) => v.plate === bk.key) : undefined;
  const person = bk?.collection === "persons" ? app.data.persons.find((p) => p.id === bk.key) : undefined;
  const rw = bk?.collection === "runway" ? app.data.runway.find((r) => r.id === bk.key) : undefined;
  const term = vehicle ? app.data.terminals.find((t) => t.sn === vehicle.terminal) : undefined;
  const tasks = vehicle ? app.data.patrol.filter((p) => p.owner === vehicle.driver) : [];
  const badge = person ? app.data.badges.find((b) => b.no === (person as { badge: string }).badge) : undefined;
  const alertTime = alert ? parseLocal(alert.time) : NaN;
  const act = (patch: Partial<AlertItem>, action: string) => alert && app.updateAlert(alert.id, patch, { action, object: alert.id });
  return (
    <div className="cc-in flex min-h-0 flex-1 flex-col border-t border-[var(--cc-line-strong)] bg-[var(--cc-navy)]">
      <div className="flex items-center gap-2 border-b border-[var(--cc-line)] px-3 py-2">
        {o ? <ObjectIcon type={o.object_type} size={20} state="selected" /> : <Crosshair size={20} strokeWidth={1.75} className="text-[var(--cc-amber)]" />}
        <div className="min-w-0 flex-1"><div className="truncate text-[14px] font-medium text-[var(--cc-soft)]">{o ? o.label : alert?.title}</div><div className="truncate text-[11px] text-[var(--cc-dim)]">{o ? `${o.object_id} · ${TYPE_LABEL[o.object_type]}` : alert?.id}</div></div>
        <button className="cc-btn !h-6 !w-6 !justify-center !px-0" onClick={close} aria-label="关闭详情"><X size={14} strokeWidth={1.75} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5">
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          <button className="cc-btn" onClick={() => (o ? actions.flyTo(o.longitude, o.latitude, o.altitude, 260) : alert && st.snapshot?.alertPos[alert.id] && actions.flyTo(st.snapshot.alertPos[alert.id].lon, st.snapshot.alertPos[alert.id].lat, 0, 320))}><Locate size={14} strokeWidth={1.75} />定位</button>
          {obj && <button className="cc-btn" aria-pressed={follow} onClick={() => actions.setFollow(!follow)} title="相机跟随选中目标"><Navigation size={14} strokeWidth={1.75} />跟随</button>}
          {obj && <button className="cc-btn" aria-pressed={st.layers.tracks} onClick={() => actions.toggleLayer("tracks")}><Route size={14} strokeWidth={1.75} />轨迹</button>}
          {alert && Number.isFinite(alertTime) && <button className="cc-btn" onClick={() => { actions.enterReplay(alertTime - 90000); }} title="跳转到告警发生前 90 秒，并还原当时状态"><History size={14} strokeWidth={1.75} />回放事件</button>}
        </div>

        {(o || obj) && (
          <>
            <h4 className="cc-h mb-1">空间</h4>
            <dl className="cc-kv mb-2.5">
              <dt>经度/纬度</dt><dd className="cc-num">{o!.longitude.toFixed(6)}°E / {o!.latitude.toFixed(6)}°N <span className="text-[var(--cc-dim)]">WGS84</span></dd>
              <dt>高度</dt><dd className="cc-num">{o!.altitude} m <span className="text-[var(--cc-dim)]">{o!.altitude_reference}（离地）</span></dd>
              <dt>局部 ENU</dt><dd className="cc-num">E {o!.enu[0]} m · N {o!.enu[1]} m</dd>
              {obj && <><dt>运动</dt><dd className="cc-num">{obj.speed.toFixed(1)} m/s · 航向 {obj.heading.toFixed(0)}° · 垂速 {obj.vertical_speed.toFixed(1)} m/s</dd></>}
              {obj?.count ? <><dt>数量</dt><dd className="cc-num">{obj.count} 只</dd></> : null}
            </dl>
            <h4 className="cc-h mb-1">数据质量</h4>
            <dl className="cc-kv mb-2.5">
              <dt>运行模式</dt><dd><Chip tone={MODE_CHIP[o!.data_mode][1]}>{MODE_CHIP[o!.data_mode][0]} {o!.data_mode}</Chip></dd>
              <dt>验证状态</dt><dd><Chip tone={o!.verification_status === "UNVERIFIED" ? "warn" : "sim"}>{o!.verification_status}</Chip></dd>
              <dt>新鲜度</dt><dd><Chip tone={FRESH_CHIP[o!.freshness][1]}>{FRESH_CHIP[o!.freshness][0]} {o!.freshness}</Chip></dd>
              <dt>置信度</dt><dd className="flex items-center gap-2"><span className="h-1 w-20 overflow-hidden rounded bg-[var(--cc-slate)]"><span className="block h-full bg-[var(--cc-ice)]" style={{ width: `${Math.round(o!.confidence * 100)}%` }} /></span><span className="cc-num">{Math.round(o!.confidence * 100)}%</span></dd>
              <dt>来源</dt><dd>{o!.source_id}</dd>
              <dt>观测时间</dt><dd className="cc-num">{fmtIso(o!.observed_at)}</dd>
              <dt>接收时间</dt><dd className="cc-num">{fmtIso(o!.received_at)}</dd>
              {obj && <><dt>覆盖设备</dt><dd>{obj.detected_by.length ? obj.detected_by.map((id) => <button key={id} className="mr-1.5 text-[var(--cc-ice)] hover:underline" onClick={() => actions.select(id, { fly: true })}>{id}</button>) : <span className="text-[var(--cc-dim)]">不在任何配置覆盖范围内</span>}</dd></>}
            </dl>
          </>
        )}

        {sensor && (
          <>
            <h4 className="cc-h mb-1">设备</h4>
            <dl className="cc-kv mb-2.5">
              <dt>类型</dt><dd>{sensor.sensor_kind}</dd><dt>状态</dt><dd><Chip tone={sensor.status === "在线" ? "ok" : "off"}>{sensor.status}</Chip></dd>
              <dt>安装高度</dt><dd>{sensor.mast_height_m} m AGL <span className="text-[var(--cc-dim)]">模型默认，未核实</span></dd>
              <dt>覆盖</dt><dd>{sensor.coverage_radius_m} m · {sensor.coverage_basis}</dd><dt>参数版本</dt><dd>{sensor.param_version}</dd><dt>三维模型</dt><dd>{sensor.model_asset}</dd>
            </dl>
            <h4 className="cc-h mb-1">覆盖范围内目标</h4>
            <div className="-mx-3 mb-2">
              {(st.snapshot?.objects ?? []).filter((x) => x.detected_by.includes(sensor.object_id)).map((x) => (
                <button key={x.object_id} className="cc-row !py-1.5" onClick={() => actions.select(x.object_id, { fly: true })}><ObjectIcon type={x.object_type} size={16} /><span className="flex-1 truncate">{x.label}</span><span className="text-[11px] text-[var(--cc-dim)]">{x.object_id}</span></button>
              ))}
            </div>
          </>
        )}

        {alert && (
          <>
            <h4 className="cc-h mb-1">关联告警 · 业务库</h4>
            <dl className="cc-kv mb-2">
              <dt>编号</dt><dd>{alert.id}</dd><dt>风险/状态</dt><dd><Chip tone={alert.risk === "high" ? "bad" : alert.risk === "mid" ? "warn" : undefined}>{RISK_TEXT[alert.risk]}</Chip> <Chip>{alert.status}</Chip></dd>
              <dt>描述</dt><dd>{alert.desc}</dd><dt>区域</dt><dd>{alert.area}</dd><dt>发现时间</dt><dd className="cc-num">{alert.time} +08:00</dd><dt>来源设备</dt><dd>{alert.sourceCode}</dd><dt>责任人</dt><dd>{alert.owner}</dd>
            </dl>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {(alert.status === "待核实" || alert.status === "待复核") && <button className="cc-btn" onClick={() => act({ status: "已确认" }, "确认告警（指挥中心）")}>确认告警</button>}
              {alert.status === "已确认" && <button className="cc-btn" onClick={() => act({ status: "处置中", owner: alert.owner === "未分配" ? "陈维" : alert.owner }, "派单处置（指挥中心）")}>派单处置</button>}
              {alert.status === "处置中" && <button className="cc-btn" onClick={() => act({ status: "已关闭", closed: true }, "关闭告警（指挥中心）")}>关闭告警</button>}
              <Link href="/alerts" className="cc-btn">在后台查看</Link>
            </div>
            <ol className="mb-2.5 space-y-1 border-l border-[var(--cc-line-strong)] pl-3 text-[12px]">
              {alertTimeline(alert).map((t, i) => <li key={i}><span className="cc-num text-[var(--cc-dim)]">{t.time.slice(11)}</span> {t.text} <span className="text-[var(--cc-dim)]">· {t.by}</span></li>)}
            </ol>
          </>
        )}

        {vehicle && (
          <>
            <h4 className="cc-h mb-1">车辆 · 业务库</h4>
            <dl className="cc-kv mb-2.5">
              <dt>车牌</dt><dd>{vehicle.plate}</dd><dt>车型/部门</dt><dd>{vehicle.kind} · {vehicle.dept}</dd><dt>驾驶员</dt><dd>{vehicle.driver}</dd>
              <dt>车载终端</dt><dd>{vehicle.terminal} · {term?.status ?? "—"} · 信号 {term?.signal ?? "—"}/4 · 末次上报 {term?.lastReport.slice(11) ?? "—"}</dd>
              <dt>业务区域</dt><dd>{vehicle.zone}</dd><dt>状态</dt><dd><Chip tone={vehicle.status === "在线" ? "ok" : vehicle.status === "告警" ? "warn" : "off"}>{vehicle.status}</Chip></dd>
              <dt>路径</dt><dd>{String(obj?.props["行驶路径"] ?? "—")}</dd>
              <dt>关联任务</dt><dd>{tasks.length ? tasks.slice(0, 3).map((t) => <div key={t.id}>{t.name} · {t.status}</div>) : <span className="text-[var(--cc-dim)]">无（按驾驶员=任务负责人关联）</span>}</dd>
            </dl>
            <Link href="/vehicles" className="cc-btn mb-2">在后台查看车辆</Link>
          </>
        )}
        {person && (
          <>
            <h4 className="cc-h mb-1">人员 · 业务库</h4>
            <dl className="cc-kv mb-2.5">
              <dt>姓名</dt><dd>{person.name}（{person.id}）</dd><dt>部门/岗位</dt><dd>{person.dept} · {person.position}</dd>
              <dt>授权区域</dt><dd>{person.zones}</dd><dt>状态</dt><dd><Chip tone={person.status === "在岗" ? "ok" : "warn"}>{person.status}</Chip></dd>
              <dt>工牌</dt><dd>{badge ? `${badge.no} · ${badge.status} · 电量 ${badge.battery}%` : "—"}</dd>
            </dl>
          </>
        )}
        {rw && (
          <>
            <h4 className="cc-h mb-1">跑道进出记录 · 业务库</h4>
            <dl className="cc-kv mb-2.5"><dt>记录</dt><dd>{rw.id} · {rw.subject}</dd><dt>授权</dt><dd>{rw.authNo}</dd><dt>进入/离开</dt><dd className="cc-num">{rw.enter.slice(11)} → {rw.leave.slice(11)}</dd><dt>说明</dt><dd>{String(obj?.props["说明"] ?? "")}</dd></dl>
          </>
        )}
        {obj && obj.alert_ids.length > 0 && !alert && (
          <div className="mb-2 text-[12px]"><span className="text-[var(--cc-dim)]">关联告警：</span>{obj.alert_ids.map((id) => <button key={id} className="mr-2 text-[var(--cc-ice)] hover:underline" onClick={() => actions.selectAlert(id, false)}>{id.slice(-3)}</button>)}</div>
        )}
      </div>
    </div>
  );
}

/* --------------------------------- timeline --------------------------------- */
export function Timeline() {
  const { alerts, now } = useApp();
  const mode = useCmd((s) => s.timeMode);
  const replayT = useCmd((s) => s.replayT);
  const playing = useCmd((s) => s.playing);
  const speed = useCmd((s) => s.speed);
  const camera = useCmd((s) => s.cameraMode);
  const end = bizNowMs(now);
  const start = end - REPLAY_SPAN_MS;
  const t = mode === "live" ? end : Math.min(Math.max(replayT, start), end);
  const events = useMemo(() => alerts.map((a) => ({ a, t: parseLocal(a.time) })).filter((e) => e.t >= start && e.t <= end).sort((x, y) => x.t - y.t), [alerts, start, end]);
  const jump = (dir: 1 | -1) => {
    const cand = dir === 1 ? events.find((e) => e.t > t + 500) : [...events].reverse().find((e) => e.t < t - 500);
    if (cand) { actions.enterReplay(cand.t); actions.selectAlert(cand.a.id, false); }
  };
  const pct = (x: number) => `${((x - start) / REPLAY_SPAN_MS) * 100}%`;
  return (
    <footer className="col-span-3 flex items-center gap-4 border-t border-[var(--cc-line)] bg-[var(--cc-navy)] px-4">
      <div className="flex items-center gap-1.5">
        <button className="cc-btn" aria-pressed={mode === "live"} onClick={actions.goLive} title="回到实时"><span className={cn("cc-dot", mode === "live" && "!bg-[var(--cc-ok)]")} />实时</button>
        <button className="cc-btn !px-2" onClick={() => jump(-1)} title="上一个事件" aria-label="上一个事件"><SkipBack size={15} strokeWidth={1.75} /></button>
        <button className="cc-btn !px-2.5" onClick={() => (mode === "live" ? actions.enterReplay(Math.max(start, end - 600000)) : actions.play(!playing))} aria-label={playing ? "暂停" : "播放"} title={playing ? "暂停" : "从当前回放时间播放"}>
          {playing ? <Pause size={15} strokeWidth={1.75} /> : <Play size={15} strokeWidth={1.75} />}
        </button>
        <button className="cc-btn !px-2" onClick={() => jump(1)} title="下一个事件" aria-label="下一个事件"><SkipForward size={15} strokeWidth={1.75} /></button>
        <div className="ml-1 flex" role="group" aria-label="回放速度">
          {[1, 4, 16, 60].map((v) => <button key={v} className="cc-btn !rounded-none !px-2 first:!rounded-l-[6px] last:!rounded-r-[6px]" data-active={speed === v} aria-pressed={speed === v} onClick={() => actions.setSpeed(v)}>{v}×</button>)}
        </div>
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-[3px] h-3">
          {events.map(({ a, t: et }) => (
            <span key={a.id} className="absolute top-0 h-3 w-[3px] -translate-x-1/2 rounded-sm" style={{ left: pct(et), background: a.risk === "high" ? "var(--cc-red)" : a.risk === "mid" ? "var(--cc-amber)" : "var(--cc-ice)", opacity: a.closed ? 0.4 : 0.95 }} />
          ))}
        </div>
        <input type="range" className="cc-range mt-3" min={start} max={end} step={1000} value={t} aria-label="时间轴" onChange={(e) => actions.scrub(Number(e.target.value))} />
        <div className="flex justify-between text-[10.5px] text-[var(--cc-mute)]"><span className="cc-num">{fmtHMS(start)}</span><span className="cc-num">{fmtHMS(start + REPLAY_SPAN_MS / 2)}</span><span className="cc-num">{fmtHMS(end)}</span></div>
      </div>
      <div className="flex items-center gap-1.5">
        <button className="cc-btn" aria-pressed={camera === "top"} onClick={() => actions.setCameraMode(camera === "top" ? "perspective" : "top")} title="顶视角 / 透视角"><ScanSearch size={15} strokeWidth={1.75} />{camera === "top" ? "顶视" : "透视"}</button>
        <button className="cc-btn" onClick={actions.resetScene} title="场景复位"><RotateCcw size={15} strokeWidth={1.75} />复位</button>
      </div>
    </footer>
  );
}

/* --------------------------------- overlays --------------------------------- */
export function LayerPanel() {
  const layers = useCmd((s) => s.layers);
  return (
    <div className="cc-panel cc-in absolute right-3 top-3 z-20 w-[290px] rounded-[8px] p-3 shadow-2xl">
      <div className="mb-2 flex items-center justify-between"><h3 className="cc-h">图层</h3><button className="cc-btn !h-6 !w-6 !justify-center !px-0" onClick={() => actions.setPanel("none")} aria-label="关闭"><X size={14} /></button></div>
      {LAYER_DEFS.map((l) => (
        <label key={l.key} className="flex cursor-pointer items-start gap-2.5 py-1.5">
          <input type="checkbox" checked={layers[l.key]} onChange={() => actions.toggleLayer(l.key)} className="mt-1 accent-[#5cd0e6]" />
          <span><span className="block text-[var(--cc-soft)]">{l.label}</span><span className="block text-[11px] text-[var(--cc-dim)]">{l.hint}</span></span>
        </label>
      ))}
    </div>
  );
}

const A = manifest.assets as unknown as { asset_id: string; asset_name: string; lod_level: string; glb_bytes: number; glb_sha256: string; preview_path: string; verification_status: string; tool_version: string; script_path: string; role: string; geometry_quality: { triangles: number; watertight: boolean }; checks: { ok: boolean }[]; dimensions: { x: number; y: number; z: number } }[];

export function DataPanel() {
  const [tab, setTab] = useState<"geo" | "assets" | "run">("geo");
  const st = useCmd((s) => s);
  const modes = st.snapshot?.objects.reduce<Record<string, number>>((m, o) => ((m[o.data_mode] = (m[o.data_mode] ?? 0) + 1), m), {}) ?? {};
  const tone = (s: string) => (s === "VERIFIED" ? "ok" : s === "PROVISIONAL" ? "sim" : s === "SIMULATED" ? "sim" : s === "UNVERIFIED" ? "warn" : "bad");
  return (
    <div className="cc-panel cc-in absolute inset-y-3 right-3 z-20 flex w-[min(720px,92%)] flex-col rounded-[8px] shadow-2xl">
      <div className="flex items-center gap-1 border-b border-[var(--cc-line)] px-3 pt-2">
        {([["geo", "地理数据就绪矩阵", Globe], ["assets", `三维资产 ${A.length}`, Boxes], ["run", "运行状态", Eye]] as const).map(([k, l, I]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("flex h-8 items-center gap-1.5 border-b-2 px-3 text-[12.5px]", tab === k ? "border-[var(--cc-cyan)] text-[var(--cc-soft)]" : "border-transparent text-[var(--cc-dim)]")}><I size={14} strokeWidth={1.75} />{l}</button>
        ))}
        <button className="cc-btn mb-1 ml-auto !h-6 !w-6 !justify-center !px-0" onClick={() => actions.setPanel("none")} aria-label="关闭"><X size={14} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 text-[12px]">
        {tab === "geo" && (
          <>
            <p className="mb-2 text-[var(--cc-dim)]">每份数据均记录来源、授权、空间参考、精度与验证状态。未经核实的在线地图不冒充机场 GIS；缺失项明确标记 MISSING。</p>
            <div className="space-y-1.5">
              {GEO_READINESS.map((r) => (
                <div key={r.id} className="rounded-[6px] border border-[var(--cc-line)] bg-[var(--cc-graphite)] p-2.5">
                  <div className="mb-1 flex items-center gap-2"><span className="font-medium text-[var(--cc-soft)]">{r.name}</span><Chip tone={tone(r.status)}>{r.status}</Chip></div>
                  <dl className="cc-kv"><dt>来源</dt><dd>{r.source}</dd><dt>授权</dt><dd>{r.license}</dd><dt>空间参考</dt><dd>{r.crs}</dd><dt>精度</dt><dd>{r.accuracy}</dd><dt>说明</dt><dd>{r.note}</dd></dl>
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "assets" && (
          <>
            <p className="mb-2 text-[var(--cc-dim)]">由 Sculta（{manifest.tool}）参数化脚本生产，经严格几何检查、GLB 重载检查与坐标轴校验后登记。航站楼不使用 Sculta 生成（无 BIM/CAD 资料，仅 OSM 轮廓拉伸 L1 体量）。</p>
            <div className="grid grid-cols-2 gap-2">
              {A.map((a) => (
                <div key={a.asset_id} className="flex gap-2.5 rounded-[6px] border border-[var(--cc-line)] bg-[var(--cc-graphite)] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.preview_path} alt={a.asset_name} width={64} height={64} className="h-16 w-16 shrink-0 rounded bg-[#e8ecf2]" />
                  <div className="min-w-0 text-[11.5px]"><div className="truncate font-medium text-[var(--cc-soft)]">{a.asset_id}</div><div className="truncate text-[var(--cc-dim)]">{a.asset_name} · {a.lod_level}</div>
                    <div className="cc-num text-[var(--cc-dim)]">{a.dimensions.x}×{a.dimensions.y}×{a.dimensions.z} m · {a.geometry_quality.triangles} 三角面 · {(a.glb_bytes / 1024).toFixed(0)} KB</div>
                    <div className="flex items-center gap-1.5"><Chip tone={a.verification_status === "FAILED" ? "bad" : "sim"}>{a.verification_status}</Chip><span className="cc-num text-[var(--cc-dim)]">{a.checks.filter((c) => c.ok).length}/{a.checks.length} 检查</span></div>
                    <div className="truncate font-mono text-[10px] text-[var(--cc-mute)]" title={a.glb_sha256}>sha256 {a.glb_sha256.slice(0, 16)}…</div></div>
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "run" && (
          <dl className="cc-kv !grid-cols-[150px_1fr] gap-y-1.5">
            <dt>三维引擎</dt><dd>Cesium · {st.engine.cesium}{st.engine.cesiumMsg ? ` — ${st.engine.cesiumMsg}` : ""}</dd>
            <dt>二维引擎</dt><dd>MapLibre · {st.engine.maplibre}{st.engine.maplibreMsg ? ` — ${st.engine.maplibreMsg}` : ""}</dd>
            <dt>实测帧率（本浏览器）</dt><dd className="cc-num">{st.fps ?? "—"} FPS（仅三维视图可见时有效；不代表其他设备）</dd>
            <dt>快照接口延迟</dt><dd className="cc-num">{st.feedLatencyMs ?? "—"} ms</dd>
            <dt>目标数 / 传感器</dt><dd className="cc-num">{st.snapshot?.objects.length ?? 0} / {st.snapshot?.sensors.length ?? 0}</dd>
            <dt>数据模式分布</dt><dd>{Object.entries(modes).map(([k, v]) => `${k} ${v}`).join(" · ") || "—"}</dd>
            <dt>仿真种子</dt><dd className="cc-num">{st.snapshot?.world.seed ?? "—"}（同一时刻、同一业务数据 → 同一结果）</dd>
            <dt>垂直基准</dt><dd>目标高度为 AGL；地形为 AMSL（Terrarium），未应用大地水准面改正 — UNVERIFIED</dd>
            <dt>权限</dt><dd>继承后台现状：当前后台为演示模式，未启用真实登录与 RBAC；操作审计沿用后台日志（用户 chenwei）。</dd>
          </dl>
        )}
      </div>
    </div>
  );
}

/* ------------------------------ scene overlays ------------------------------ */
export function SceneNotices() {
  const eng = useCmd((s) => s.engine);
  const view = useCmd((s) => s.view);
  const mode = useCmd((s) => s.timeMode);
  const feedError = useCmd((s) => s.feedError);
  const msgs: string[] = [];
  if (view === "3d" && eng.cesium === "error") msgs.push(`三维引擎不可用：${eng.cesiumMsg}。可切换到二维视图，后台管理不受影响。`);
  else if (view === "3d" && eng.cesiumMsg) msgs.push(eng.cesiumMsg);
  if (view === "2d" && eng.maplibreMsg) msgs.push(eng.maplibreMsg);
  if (feedError) msgs.push(`实时数据源异常：${feedError}（保留最后一帧）`);
  return (
    <>
      {mode === "replay" && <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2"><Chip tone="warn">回放模式 · 显示该时刻的目标状态（告警状态为当前值）</Chip></div>}
      {msgs.length > 0 && <div className="absolute left-3 top-3 z-10 max-w-[420px] space-y-1">{msgs.map((m, i) => <div key={i} className="rounded-[6px] border border-[rgba(224,164,58,0.4)] bg-[rgba(12,20,29,0.92)] px-3 py-2 text-[12px] text-[var(--cc-amber)]">{m}</div>)}</div>}
      {(view === "3d" ? eng.cesium === "loading" : eng.maplibre === "loading") && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-[13px] text-[var(--cc-dim)]">正在加载空间场景…</div>}
      <div className="pointer-events-none absolute bottom-2 right-3 z-10 max-w-[70%] text-right text-[10.5px] leading-tight text-[var(--cc-mute)]">
        © OpenStreetMap contributors · DEM: AWS Terrain Tiles · 机场几何为 OSM 暂定数据 · 三维模型：Sculta 参数化 · 仅供可视化辅助，不得用于航空安全决策
      </div>
      <div className="absolute bottom-6 left-3 z-10 flex flex-col gap-1 rounded-[6px] border border-[var(--cc-line)] bg-[rgba(10,17,25,0.82)] px-2.5 py-2 text-[11px]">
        <span className="flex items-center gap-2"><span className="cc-dot" data-risk="high" />高风险</span><span className="flex items-center gap-2"><span className="cc-dot" data-risk="mid" />中风险（需关注）</span><span className="flex items-center gap-2"><span className="cc-dot" />无告警 / 背景</span>
        <span className="flex items-center gap-2"><span className="h-[7px] w-[7px] rounded-full border border-dashed border-[var(--cc-mute)]" />离线</span><span className="flex items-center gap-2"><Box size={9} className="text-[var(--cc-cyan)]" />选中 / 定位</span>
      </div>
    </>
  );
}
