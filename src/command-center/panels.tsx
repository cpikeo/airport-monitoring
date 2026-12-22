"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Metric, MetricsResult, Trust } from "@/lib/metrics/metrics";
import { formatBiz, type CustomRange, type RangeKey } from "@/lib/metrics/time";
import { isAlertClosed } from "@/airport/services/alertRules";
import type { SpatialObject } from "@/lib/spatial/objects";
import { ZONE_GEOMETRY } from "@/lib/spatial/airport";
import { TrendChart } from "./TrendChart";
import type { DetailModel } from "./detail";
import type { SnapshotState, SyncStatus } from "./useSnapshot";
import { INTERVALS } from "./useSnapshot";
import { LAYER_META, type Basemap, type EngineStatus, type LayerId, type LayerState } from "./types";

export const TRUST_TEXT: Record<Trust, string> = { LIVE: "LIVE 实时", SIMULATED: "SIMULATED 模拟", STALE: "STALE 过期", OFFLINE: "OFFLINE 离线", UNKNOWN: "UNKNOWN 未知" };
export const TrustBadge = ({ t, short }: { t: Trust; short?: boolean }) => (
  <span className={`cc-trust ${t}`} title={TRUST_TEXT[t]}>{short ? t : TRUST_TEXT[t]}</span>
);

/** 独立时钟：只重绘自己（Asia/Shanghai），卸载即清理 */
export function Clock() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="cc-clock cc-mono" title="机场所在地时间 Asia/Shanghai">{now ? formatBiz(now) : "—"}</span>;
}

/* ───────────────────────── 顶栏 ───────────────────────── */
export interface TopBarProps {
  posture: string; activeAlerts: number; trust: Trust; status: SyncStatus; error: string | null; lastOkAt: number | null;
  tick: number; paused: boolean; immersive: boolean; onImmersive: () => void; onFullscreen: () => void; actor?: string;
}
export function TopBar(p: TopBarProps) {
  const age = p.lastOkAt ? Math.max(0, Math.round((p.tick - p.lastOkAt) / 1000)) : null;
  const conn =
    p.status === "error" ? { c: "alarm", t: "数据链路异常" } : p.status === "syncing" || p.status === "loading" ? { c: "warn", t: "同步中" } : p.paused ? { c: "warn", t: "已暂停刷新" } : { c: "ok", t: "已连接" };
  const postureTone = p.posture === "一级预警" ? "alarm" : p.posture === "重点关注" ? "warn" : "ok";
  return (
    <header className="cc-top">
      <div className="cc-brand">
        <b>保山云瑞机场 · ZPBS</b>
        <small>AIRPORT OPERATIONAL INTELLIGENCE</small>
      </div>
      <div className="cc-top-mid">
        <Clock />
        <span className={`cc-chip ${postureTone}`}><i />运行态势 · {p.posture}</span>
        <span className={`cc-chip ${p.activeAlerts ? "alarm" : "ok"}`}><i />待处置告警 {p.activeAlerts}</span>
        <span className={`cc-chip ${conn.c}`}><i />{conn.t}</span>
        <span className="cc-chip" title={p.error ?? undefined}>
          数据更新 {p.lastOkAt ? formatBiz(p.lastOkAt).slice(11) : "—"}{age !== null ? ` · ${age}s 前` : ""}
        </span>
        <TrustBadge t={p.trust} />
      </div>
      <div className="cc-top-right">
        {p.actor ? <span className="cc-chip" title="当前登录账号（与后台共用会话）">{p.actor}</span> : null}
        <button className={`cc-btn ${p.immersive ? "on" : ""}`} onClick={p.onImmersive} title="隐藏面板，沉浸查看三维场景">沉浸</button>
        <button className="cc-btn" onClick={p.onFullscreen}>全屏</button>
        <a className="cc-btn primary" href="/admin#/dashboard" title="进入运行管理后台">运行管理 →</a>
        <Link className="cc-btn" href="/" title="返回产品入口">入口</Link>
      </div>
    </header>
  );
}

/* ───────────────────────── 左侧：运行数据 ───────────────────────── */
const ORDER = ["access", "personnel", "vehicles", "alertsNew", "alertsPending", "inspections", "auth", "stations", "badges", "terminals"];

function delta(m: Metric) {
  if (m.scope !== "时间范围") return null;
  if (m.comparison === "insufficient") return <span className="cc-delta na" title="历史数据未覆盖上一周期，不以补零代替">同期数据不足</span>;
  if (m.comparison !== "ok" || m.value === null || m.previous === null) return <span className="cc-delta na">上期无可比数据</span>;
  const d = Math.round((m.value - m.previous) * 10) / 10;
  return <span className="cc-delta" style={{ color: "var(--ice)" }}>较上期 {d > 0 ? "+" : ""}{d}{m.unit === "%" ? " pt" : ""}</span>;
}

export function MetricsPanel({ result }: { result: MetricsResult }) {
  const [open, setOpen] = useState<string | null>(null);
  const keys = ORDER.filter((k) => result.metrics[k]);
  // 同一可信等级只在面板标题展示一次；个别指标与主等级不同时才在卡片上单独标注
  const counts = new Map<string, number>();
  keys.forEach((k) => counts.set(result.metrics[k].trust, (counts.get(result.metrics[k].trust) ?? 0) + 1));
  const dominant = ([...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "UNKNOWN") as Metric["trust"];
  const openMetric = open ? result.metrics[open] : null;
  return (
    <aside className="cc-panel cc-left" aria-label="运行数据">
      <div className="cc-panel-h"><b>运行数据</b><span className="cc-panel-h-r">{result.range.label}<TrustBadge t={dominant} short /></span></div>
      <div className="cc-scroll">
        <div className="cc-kpis">
          {keys.map((k) => {
            const m = result.metrics[k];
            return (
              <button key={k} type="button" className={`cc-kpi ${open === k ? "on" : ""}`} aria-expanded={open === k}
                onClick={() => setOpen(open === k ? null : k)} title="查看口径、来源与过滤条件">
                <span className="cc-kpi-name">{m.name}{m.trust !== dominant && <TrustBadge t={m.trust} short />}</span>
                <span className={`cc-kpi-val cc-mono ${m.value === null ? "null" : ""}`}>
                  {m.value === null ? "—" : m.value}{m.value !== null && <small>{m.unit}</small>}
                </span>
                <span className="cc-kpi-sub">
                  {m.detail ? <span className="cc-mono">{m.detail}</span> : <span>{m.scope === "当前快照" ? "当前快照" : result.range.label}</span>}
                  {delta(m)}
                </span>
              </button>
            );
          })}
        </div>
        {openMetric && (
          <dl className="cc-spec cc-spec-block">
            <dt>指标</dt><dd>{openMetric.name}</dd>
            <dt>公式</dt><dd>{openMetric.formula}</dd>
            <dt>来源</dt><dd>{openMetric.source}</dd>
            <dt>过滤</dt><dd>{openMetric.filter}</dd>
            <dt>空值</dt><dd>{openMetric.nullRule}</dd>
            <dt>时间</dt><dd>Asia/Shanghai · {openMetric.scope}</dd>
            <dd><a className="cc-link" href={`/admin#/${openMetric.drill.route}`}>在后台查看明细 →</a></dd>
          </dl>
        )}
      </div>
    </aside>
  );
}

/* ───────────────────────── 右侧：事件与设备 ───────────────────────── */
type Tab = "alerts" | "targets" | "devices" | "zones";
export interface RightProps {
  st: SnapshotState; objects: SpatialObject[]; selectedId: string | null; zoneFilter: string | null;
  onSelect: (id: string) => void; onZoneFilter: (z: string | null) => void;
}

const riskCls = (l: string) => (l === "高" ? "alarm" : l === "中" ? "attention" : "normal");
const devCls = (s: string) => (s === "在线" ? "normal" : s === "异常" ? "attention" : "offline");
const devTag = (s: string) => (s === "在线" ? "ok" : s === "异常" ? "warn" : "");

export function RightPanel({ st, objects, selectedId, zoneFilter, onSelect, onZoneFilter }: RightProps) {
  const [tab, setTab] = useState<Tab>("alerts");
  const [q, setQ] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(true);
  const zoneName = (id: string) => st.zones.find((z) => z.id === id)?.name ?? id;
  const inZone = (zid: string | null | undefined) => !zoneFilter || zid === zoneFilter;

  const pendingAccess = st.runwayAccessRecords.filter((r) => r.status === "待审批").length;
  const pendingAuth = st.authorizations.filter((a) => a.status === "待审批").length;
  const toVerify = st.alerts.filter((a) => a.status === "待核实").length;
  const inspTodo = st.inspections.filter((i) => i.status === "待整改" || i.status === "待复核").length;

  const alerts = st.alerts
    .filter((a) => inZone(a.zoneId) && (!onlyOpen || !isAlertClosed(a.status)))
    .sort((a, b) => Number(isAlertClosed(a.status)) - Number(isAlertClosed(b.status)) || (b.triggeredAt > a.triggeredAt ? 1 : -1));

  const targets = objects.filter((o) => (o.kind === "person" || o.kind === "vehicle") && inZone(o.zoneId) && (!q || `${o.label}${o.sub ?? ""}`.includes(q)));
  const online = (b: { onlineStatus: string }) => b.onlineStatus === "在线";
  const stationsOn = st.baseStations.filter((s) => s.online).length;

  return (
    <aside className="cc-panel cc-right" aria-label="事件与设备">
      <div className="cc-panel-h"><b>事件与设备</b>{zoneFilter ? <button className="cc-link" onClick={() => onZoneFilter(null)}>区域筛选：{zoneName(zoneFilter)} ✕</button> : <span>全部区域</span>}</div>
      <div className="cc-todo">
        <a href="/admin#/alerts" className={toVerify ? "hot" : ""}><b className="cc-mono">{toVerify}</b>待核实告警</a>
        <a href="/admin#/runway-access" className={pendingAccess ? "hot" : ""}><b className="cc-mono">{pendingAccess}</b>待审批进出</a>
        <a href="/admin#/authorizations" className={pendingAuth ? "hot" : ""}><b className="cc-mono">{pendingAuth}</b>待审批授权</a>
        <a href="/admin#/inspections" className={inspTodo ? "hot" : ""}><b className="cc-mono">{inspTodo}</b>整改/复核</a>
      </div>
      <div className="cc-tabs" role="tablist">
        {([["alerts", "告警"], ["targets", "目标"], ["devices", "设备"], ["zones", "区域"]] as Array<[Tab, string]>).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`cc-tab ${tab === k ? "on" : ""}`} onClick={() => setTab(k)}>{l}</button>
        ))}
        {tab === "alerts" && <button className="cc-tab" style={{ marginLeft: "auto" }} onClick={() => setOnlyOpen((v) => !v)}>{onlyOpen ? "仅未闭环" : "含已闭环"}</button>}
      </div>
      <div className="cc-scroll">
        {tab === "alerts" && (alerts.length === 0 ? <div className="cc-empty">{st.alerts.length === 0 ? "暂无告警记录" : "当前筛选下无告警"}</div> : alerts.map((a) => (
          <button key={a.id} className={`cc-item ${selectedId === `alert:${a.id}` ? "sel" : ""}`} onClick={() => onSelect(`alert:${a.id}`)}>
            <div className="cc-item-t"><span><i className={`cc-dot ${isAlertClosed(a.status) ? "offline" : riskCls(a.risk.level)}`} />{a.category}</span><span className={`cc-tag ${isAlertClosed(a.status) ? "" : a.risk.level === "高" ? "alarm" : "warn"}`}>{a.risk.level}风险 · {a.status}</span></div>
            <div className="cc-item-s"><span className="cc-mono">{a.triggeredAt.slice(5, 16)}</span><span>{zoneName(a.zoneId)}</span><span>{a.source}</span></div>
          </button>
        )))}
        {tab === "targets" && (<>
          <input className="cc-input" placeholder="搜索姓名 / 工号 / 车牌" value={q} onChange={(e) => setQ(e.target.value)} />
          {targets.length === 0 ? <div className="cc-empty">当前无在场目标</div> : targets.map((o) => (
            <button key={o.id} className={`cc-item ${selectedId === o.id ? "sel" : ""}`} onClick={() => onSelect(o.id)}>
              <div className="cc-item-t"><span><i className={`cc-dot ${o.status}`} />{o.kind === "person" ? "人员" : "车辆"} {o.label}</span><span className={`cc-tag ${o.pos ? "" : "warn"}`}>{o.pos ? "有定位" : "无定位"}</span></div>
              <div className="cc-item-s"><span>{o.sub}</span><span>{zoneName(o.zoneId ?? "")}</span>{!o.pos && <span>{o.noPosReason}</span>}</div>
            </button>
          ))}
        </>)}
        {tab === "devices" && (<>
          <div className="cc-sect">5G-A 基站 · 在线 {stationsOn}/{st.baseStations.length}</div>
          {st.baseStations.filter((s) => inZone(s.zoneId)).map((s) => (
            <button key={s.id} className={`cc-item ${selectedId === `station:${s.id}` ? "sel" : ""}`} onClick={() => onSelect(`station:${s.id}`)}>
              <div className="cc-item-t"><span><i className={`cc-dot ${s.online ? "normal" : "offline"}`} />{s.name}</span><span className={`cc-tag ${s.online ? "ok" : ""}`}>{s.online ? "在线" : "离线"}</span></div>
              <div className="cc-item-s"><span>{s.code}</span><span>{zoneName(s.zoneId)}</span></div>
            </button>
          ))}
          <div className="cc-sect">工牌 · 在线 {st.badges.filter(online).length}/{st.badges.length}</div>
          {st.badges.filter((b) => inZone(b.zoneId)).map((b) => (
            <button key={b.id} className={`cc-item ${selectedId === `device:badge:${b.id}` ? "sel" : ""}`} onClick={() => onSelect(`device:badge:${b.id}`)}>
              <div className="cc-item-t"><span><i className={`cc-dot ${devCls(b.onlineStatus)}`} />{b.code}</span><span className={`cc-tag ${devTag(b.onlineStatus)}`}>{b.onlineStatus}</span></div>
              <div className="cc-item-s"><span>{st.personnel.find((p) => p.id === b.holderId)?.name ?? "未绑定"}</span><span>电量 {b.battery}%</span><span className="cc-mono">{b.lastReportAt.slice(5, 16)}</span></div>
            </button>
          ))}
          <div className="cc-sect">车载终端 · 在线 {st.terminals.filter(online).length}/{st.terminals.length}</div>
          {st.terminals.filter((t) => inZone(t.zoneId)).map((t) => (
            <button key={t.id} className={`cc-item ${selectedId === `device:terminal:${t.id}` ? "sel" : ""}`} onClick={() => onSelect(`device:terminal:${t.id}`)}>
              <div className="cc-item-t"><span><i className={`cc-dot ${devCls(t.onlineStatus)}`} />{t.code}</span><span className={`cc-tag ${devTag(t.onlineStatus)}`}>{t.onlineStatus}</span></div>
              <div className="cc-item-s"><span>{st.vehicles.find((v) => v.id === t.vehicleId)?.plateNumber ?? "未绑定"}</span><span>信号{t.signalQuality}</span><span className="cc-mono">{t.lastHeartbeatAt.slice(5, 16)}</span></div>
            </button>
          ))}
        </>)}
        {tab === "zones" && st.zones.map((z) => {
          const objs = objects.filter((o) => o.zoneId === z.id);
          const open = st.alerts.filter((a) => a.zoneId === z.id && !isAlertClosed(a.status)).length;
          const g = ZONE_GEOMETRY[z.id];
          return (
            <button key={z.id} className={`cc-item ${selectedId === `zone:${z.id}` ? "sel" : ""}`} onClick={() => { onSelect(`zone:${z.id}`); onZoneFilter(z.id); }}>
              <div className="cc-item-t"><span><i className={`cc-dot ${open ? "alarm" : "normal"}`} />{z.name}</span><span className="cc-tag">{z.level}</span></div>
              <div className="cc-item-s"><span>人员 {objs.filter((o) => o.kind === "person").length}</span><span>车辆 {objs.filter((o) => o.kind === "vehicle").length}</span><span>基站 {objs.filter((o) => o.kind === "station").length}</span><span style={{ color: open ? "var(--alarm)" : undefined }}>告警 {open}</span>{g?.quality === "SIMULATED" && <span style={{ color: "var(--amber)" }}>模拟边界</span>}</div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

/* ───────────────────────── 底部：时间与趋势 ───────────────────────── */
export interface BottomProps {
  result: MetricsResult; rangeKey: RangeKey; custom: CustomRange; compare: boolean;
  onRange: (k: RangeKey) => void; onCustom: (c: CustomRange) => void; onCompare: (v: boolean) => void;
  intervalSec: number; paused: boolean; status: SyncStatus; error: string | null;
  onInterval: (s: number) => void; onPause: (p: boolean) => void; onRefresh: () => void;
  layersOpen: boolean; onLayers: () => void;
}
export function BottomPanel(p: BottomProps) {
  const { series } = p.result;
  const charts: Array<{ s: (typeof series)[string]; kind: "bar" | "line" }> = [
    { s: series.alerts, kind: "bar" }, { s: series.access, kind: "bar" }, { s: series.inspections, kind: "line" },
  ];
  return (
    <section className="cc-panel cc-bottom" aria-label="时间与趋势">
      <div className="cc-bottom-bar">
        {([["today", "今日"], ["7d", "近 7 天"], ["30d", "近 30 天"], ["custom", "自定义"]] as Array<[RangeKey, string]>).map(([k, l]) => (
          <button key={k} className={`cc-btn ${p.rangeKey === k ? "on" : ""}`} onClick={() => p.onRange(k)}>{l}</button>
        ))}
        {p.rangeKey === "custom" && (<>
          <input type="date" className="cc-date" value={p.custom.from} max={p.custom.to} onChange={(e) => p.onCustom({ ...p.custom, from: e.target.value })} aria-label="起始日期" />
          <span style={{ color: "var(--dim)" }}>–</span>
          <input type="date" className="cc-date" value={p.custom.to} min={p.custom.from} onChange={(e) => p.onCustom({ ...p.custom, to: e.target.value })} aria-label="结束日期" />
        </>)}
        <button className={`cc-btn ${p.compare ? "on" : ""}`} onClick={() => p.onCompare(!p.compare)} title="叠加等长的上一周期">上一周期对比</button>
        <span className="sp" />
        <button className="cc-btn" onClick={p.onRefresh} disabled={p.status === "syncing" || p.status === "loading"}>{p.status === "syncing" ? "刷新中…" : "立即刷新"}</button>
        <button className={`cc-btn ${p.paused ? "on" : ""}`} onClick={() => p.onPause(!p.paused)}>{p.paused ? "恢复刷新" : "暂停刷新"}</button>
        {INTERVALS.map((s) => (
          <button key={s} className={`cc-btn ${p.intervalSec === s ? "on" : ""}`} onClick={() => p.onInterval(s)} title={`每 ${s} 秒自动刷新`}>{s}s</button>
        ))}
      </div>
      <div className="cc-charts">
        {charts.map(({ s, kind }) => (
          <div key={s.key} className="cc-chart">
            <h4><span>{s.name}（{p.result.range.bucket === "hour" ? "按小时" : "按日"}）</span><span>{s.trust === "SIMULATED" ? "模拟" : ""}</span></h4>
            <div className="body">
              {s.available ? <TrendChart series={s} kind={kind} compare={p.compare} /> : <div className="na">{s.reason}</div>}
              {s.available && p.compare && s.comparison === "insufficient" && <div className="cc-hint">上一周期历史不足，未绘制对比</div>}
            </div>
          </div>
        ))}
        <div className="cc-chart">
          <h4><span>{series.devices.name}</span><span>UNKNOWN</span></h4>
          <div className="body"><div className="na">{series.devices.reason}</div></div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 图层管理 ───────────────────────── */
export interface LayerPanelProps {
  layers: LayerState; onLayers: (l: LayerState) => void; basemap: Basemap; onBasemap: (b: Basemap) => void; engine: EngineStatus; providerName: string;
}
export function LayerPanel({ layers, onLayers, basemap, onBasemap, engine, providerName }: LayerPanelProps) {
  const set = (patch: Partial<LayerState>) => onLayers({ ...layers, ...patch });
  const move = (id: LayerId, dir: -1 | 1) => {
    const o = [...layers.order];
    const i = o.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    set({ order: o });
  };
  const ids: LayerId[] = ["L0", "L1", "L2", "L3", "L4", "L5", "L6"];
  const state = (id: LayerId) =>
    id === "L0" ? (engine.imagery === "ok" ? "已加载" : engine.imagery === "error" ? "加载失败" : "加载中") :
    id === "L1" ? (engine.terrain === "ok" ? engine.terrainName || "DEM 已启用" : engine.terrain === "unavailable" ? engine.terrainName : engine.terrain === "loading" ? "加载中" : "已关闭") :
    id === "L4" ? (engine.modelsFailed ? `${engine.modelsFailed} 个模型缺失` : "GLB 就绪 · 模拟资产") : LAYER_META[id].data;
  return (
    <div className="cc-layers" role="dialog" aria-label="图层管理">
      <div className="cc-panel-h"><b>图层管理</b><span>LAYER MANAGER</span></div>
      <div className="cc-seg">
        {([["satellite", "卫星"], ["vector", "矢量"], ["relief", "地形晕渲"]] as Array<[Basemap, string]>).map(([k, l]) => (
          <button key={k} className={basemap === k ? "on" : ""} onClick={() => onBasemap(k)}>{l}</button>
        ))}
      </div>
      {ids.map((id) => {
        const m = LAYER_META[id];
        const orderable = id === "L0" || id === "L2";
        return (
          <div key={id} className="cc-layer">
            <button className={`cc-eye ${layers.visible[id] ? "on" : ""}`} aria-pressed={layers.visible[id]} aria-label={`${m.name} 显隐`} onClick={() => set({ visible: { ...layers.visible, [id]: !layers.visible[id] } })}>{layers.visible[id] ? "◉" : "○"}</button>
            <span>{m.code} · {m.name}</span>
            <span style={{ display: "flex", gap: "0.2em" }}>
              <button className="cc-eye" disabled={!orderable} title={orderable ? "上移" : "该图层按空间类型固定叠放"} onClick={() => move(id, -1)}>↑</button>
              <button className="cc-eye" disabled={!orderable} onClick={() => move(id, 1)}>↓</button>
            </span>
            {id !== "L1" && <input type="range" min={0.1} max={1} step={0.05} value={layers.opacity[id]} aria-label={`${m.name} 透明度`} onChange={(e) => set({ opacity: { ...layers.opacity, [id]: Number(e.target.value) } })} />}
            <span className="meta">{state(id)}</span>
          </div>
        );
      })}
      <div className="cc-sect">L5 对象类型</div>
      <div className="cc-links">
        {(["person", "vehicle", "station", "alert"] as const).map((k) => (
          <button key={k} className="cc-link" style={{ opacity: layers.filter[k] ? 1 : 0.4 }} onClick={() => set({ filter: { ...layers.filter, [k]: !layers.filter[k] } })}>
            {{ person: "人员", vehicle: "车辆", station: "基站", alert: "告警" }[k]}
          </button>
        ))}
      </div>
      <div className="cc-status-l">
        底图服务：{providerName}<br />
        影像：{engine.imagery === "ok" ? "正常" : engine.imagery === "error" ? "失败" : "加载中"}（瓦片错误 {engine.tileErrors}）<br />
        地形：{engine.terrain === "ok" ? "DEM 已启用" : engine.terrainName || "—"}
      </div>
    </div>
  );
}

/* ───────────────────────── 详情 ───────────────────────── */
export function DetailPanel({ d, onSelect, onClose, onLocate, onAdmin }: {
  d: DetailModel; onSelect: (id: string) => void; onClose: () => void; onLocate: () => void; onAdmin: (href: string) => void;
}) {
  return (
    <section className="cc-panel cc-detail" aria-label="对象详情">
      <div className="cc-detail-h">
        <div><h3>{d.title}</h3>{d.subtitle && <p>{d.subtitle}</p>}</div>
        <div style={{ textAlign: "right" }}>
          {d.badge && <span className={`cc-tag ${d.badge.tone === "alarm" ? "alarm" : d.badge.tone === "warn" ? "warn" : d.badge.tone === "ok" ? "ok" : ""}`}>{d.badge.text}</span>}
          <div><button className="cc-link" style={{ marginTop: "0.4em" }} onClick={onClose} aria-label="关闭详情">关闭 ✕</button></div>
        </div>
      </div>
      <div className="cc-scroll" style={{ paddingTop: "0.3em" }}>
        <dl style={{ margin: 0 }}>
          {d.rows.map((r) => (<div key={r.k} className="cc-row"><dt>{r.k}</dt><dd className={r.tone}>{r.v}</dd></div>))}
        </dl>
        {d.related.length > 0 && (<><div className="cc-sect">关联对象</div><div className="cc-links">{d.related.map((r) => (<button key={r.id} className="cc-link" onClick={() => onSelect(r.id)}>{r.label}</button>))}</div></>)}
        {d.history.length > 0 && (<><div className="cc-sect">历史记录</div><div className="cc-hist"><ul>{d.history.map((h) => (<li key={h.id}>{h.id.startsWith("alert:") ? <button className="cc-link" style={{ border: 0, padding: 0 }} onClick={() => onSelect(h.id)}>{h.text}</button> : <span>{h.text}</span>}<span className="cc-mono">{h.time}</span></li>))}</ul></div></>)}
        {d.spatial.length > 0 && <div className="cc-spatial">{d.spatial.map((s, i) => (<div key={i}>{s}</div>))}</div>}
      </div>
      <div className="cc-readonly">指挥中心为只读研判视图；处置、审批与变更须在后台完成（鉴权 + 审计）。</div>
      <div className="cc-actions">
        <button className="cc-btn" onClick={onLocate}>定位</button>
        {d.admin && <button className="cc-btn primary" onClick={() => onAdmin(d.admin!.href)}>{d.admin.label} →</button>}
      </div>
    </section>
  );
}
