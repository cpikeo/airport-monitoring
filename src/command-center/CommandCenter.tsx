"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import "./command-center.css";
import type { AirportPlatformState } from "@/airport/types/domain";
import { computeDashboardMetrics } from "@/airport/services/domainLogic";
import { computeMetrics, type Trust } from "@/lib/metrics/metrics";
import { bizDate, formatBiz, resolveRange, type CustomRange, type RangeKey } from "@/lib/metrics/time";
import { buildSpatialObjects } from "@/lib/spatial/objects";
import { FACILITIES, ZONE_GEOMETRY } from "@/lib/spatial/airport";
import { useSnapshot } from "./useSnapshot";
import { buildDetail } from "./detail";
import { getMapPlan } from "./mapConfig";
import SpatialEngine, { zoneExtentM } from "./SpatialEngine";
import { BottomPanel, DetailPanel, LayerPanel, MetricsPanel, RightPanel, TopBar } from "./panels";
import { DEFAULT_LAYERS, type Basemap, type CameraCommand, type CameraPose, type EngineStatus, type FocusRequest, type LayerId, type LayerState } from "./types";

const CC_RETURN_KEY = "airport:cc-return";
const DAY = 86_400_000;

function readUrl() {
  const q = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const cam = q.get("cam")?.split(",").map(Number);
  const off = new Set((q.get("off") ?? "").split(",").filter(Boolean));
  const range = (["today", "7d", "30d", "custom"] as const).find((r) => r === q.get("range")) ?? "7d";
  const base = (["satellite", "vector", "relief"] as const).find((b) => b === q.get("base")) ?? "satellite";
  const pose: CameraPose | null = cam && cam.length === 6 && cam.every(Number.isFinite)
    ? { lon: cam[0], lat: cam[1], h: cam[2], heading: cam[3], pitch: cam[4], roll: cam[5] } : null;
  return {
    sel: q.get("sel"), zone: q.get("zone"), range: range as RangeKey, from: q.get("from"), to: q.get("to"),
    compare: q.get("cmp") !== "0", base: base as Basemap, off, pose, immersive: q.get("mode") === "immersive",
  };
}

export default function CommandCenter() {
  const snap = useSnapshot();
  const [init] = useState(readUrl);
  const plan = useMemo(() => getMapPlan(), []);

  const [rangeKey, setRangeKey] = useState<RangeKey>(init.range);
  const [custom, setCustom] = useState<CustomRange>(() => ({
    from: init.from ?? bizDate(Date.now() - 6 * DAY), to: init.to ?? bizDate(Date.now()),
  }));
  const [compare, setCompare] = useState(init.compare);
  const [selectedId, setSelectedId] = useState<string | null>(init.sel);
  const [zoneFilter, setZoneFilter] = useState<string | null>(init.zone);
  const [basemap, setBasemap] = useState<Basemap>(init.base);
  const [layers, setLayers] = useState<LayerState>(() => ({
    ...DEFAULT_LAYERS,
    visible: { ...DEFAULT_LAYERS.visible, ...Object.fromEntries([...init.off].map((k) => [k, false])) } as LayerState["visible"],
  }));
  const [layersOpen, setLayersOpen] = useState(false);
  const [immersive, setImmersive] = useState(init.immersive);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const [engine, setEngine] = useState<EngineStatus | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [tick, setTick] = useState(() => Date.now());

  // 5 秒节拍：仅用于「数据新鲜度」判断与「x 秒前」显示
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const snapshot = snap.snapshot;
  const now = snapshot?.serverTime ?? tick;
  const state = snapshot?.state ?? null;

  const range = useMemo(() => resolveRange(rangeKey, now, custom), [rangeKey, now, custom]);
  const result = useMemo(() => (state ? computeMetrics(state, range, now) : null), [state, range, now]);
  const objects = useMemo(() => (state ? buildSpatialObjects(state) : []), [state]);
  const posture = useMemo(
    () => (state ? computeDashboardMetrics(state as unknown as AirportPlatformState).safetyPosture : "—"),
    [state],
  );
  const zoneLevels = useMemo(() => Object.fromEntries((state?.zones ?? []).map((z) => [z.id, z.level])), [state]);

  const dataRef = useRef({ objects, state });
  useEffect(() => {
    dataRef.current = { objects, state };
  }, [objects, state]);

  /* 总体可信等级：链路 > 新鲜度 > 数据来源 */
  const trust: Trust = useMemo(() => {
    if (!snap.lastOkAt) return "UNKNOWN";
    if (snap.status === "error" && snap.fails >= 2) return "OFFLINE";
    if (tick - snap.lastOkAt > snap.intervalSec * 3000) return "STALE";
    const ts = result ? Object.values(result.metrics).map((m) => m.trust) : [];
    if (ts.length && ts.every((t) => t === "LIVE")) return "LIVE";
    if (ts.includes("SIMULATED")) return "SIMULATED";
    return "UNKNOWN";
  }, [snap.lastOkAt, snap.status, snap.fails, snap.intervalSec, tick, result]);

  /* URL 状态：刷新/分享可恢复选中、范围、图层、底图、相机 */
  const poseRef = useRef<CameraPose | null>(init.pose);
  const writeUrl = useCallback(() => {
    const q = new URLSearchParams();
    if (selectedId) q.set("sel", selectedId);
    if (zoneFilter) q.set("zone", zoneFilter);
    q.set("range", rangeKey);
    if (rangeKey === "custom") { q.set("from", custom.from); q.set("to", custom.to); }
    if (!compare) q.set("cmp", "0");
    if (basemap !== "satellite") q.set("base", basemap);
    const off = (Object.keys(layers.visible) as LayerId[]).filter((k) => !layers.visible[k]);
    if (off.length && off.join() !== "L6") q.set("off", off.join(","));
    if (immersive) q.set("mode", "immersive");
    const p = poseRef.current;
    if (p) q.set("cam", [p.lon.toFixed(6), p.lat.toFixed(6), p.h.toFixed(1), p.heading.toFixed(4), p.pitch.toFixed(4), p.roll.toFixed(4)].join(","));
    window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}`);
  }, [selectedId, zoneFilter, rangeKey, custom, compare, basemap, layers.visible, immersive]);
  const writeUrlRef = useRef(writeUrl);
  useEffect(() => {
    writeUrlRef.current = writeUrl;
  }, [writeUrl]);
  useEffect(() => writeUrl(), [writeUrl]);

  const onPose = useCallback((p: CameraPose) => {
    poseRef.current = p;
    writeUrlRef.current();
  }, []);

  /* 选中 → 定位 */
  const focusOn = useCallback((id: string) => {
    const { objects: objs, state: st } = dataRef.current;
    let objId = id;
    if (id.startsWith("device:badge:") && st) objId = `person:${st.badges.find((b) => b.id === id.slice(13))?.holderId}`;
    if (id.startsWith("device:terminal:") && st) objId = `vehicle:${st.terminals.find((t) => t.id === id.slice(16))?.vehicleId}`;
    const o = objs.find((x) => x.id === objId);
    if (o?.pos) return setFocus({ lon: o.pos.lon, lat: o.pos.lat, range: o.pos.precision === "zone" ? 900 : o.kind === "alert" ? 650 : 450, nonce: Date.now() });
    if (id.startsWith("zone:")) {
      const g = ZONE_GEOMETRY[id.slice(5)];
      if (g) return setFocus({ lon: g.centroid[0], lat: g.centroid[1], range: zoneExtentM(id.slice(5)), nonce: Date.now() });
    }
    const f = FACILITIES.find((x) => x.id === id);
    if (f) return setFocus({ lon: f.lon, lat: f.lat, range: 380, nonce: Date.now() });
    // 告警无点位时，退回所属区域
    if (id.startsWith("alert:") && st) {
      const zid = st.alerts.find((a) => a.id === id.slice(6))?.zoneId;
      const g = zid ? ZONE_GEOMETRY[zid] : null;
      if (g && zid) setFocus({ lon: g.centroid[0], lat: g.centroid[1], range: zoneExtentM(zid), nonce: Date.now() });
    }
  }, []);

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) focusOn(id);
  }, [focusOn]);

  // 深层链接恢复选中时，首批数据到达后执行一次定位
  const restored = useRef(false);
  useEffect(() => {
    if (!restored.current && snapshot && init.sel && !init.pose) {
      restored.current = true;
      focusOn(init.sel);
    }
  }, [snapshot, init.sel, init.pose, focusOn]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelectedId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const detail = useMemo(
    () => (selectedId && state ? buildDetail(selectedId, state, objects, now) : null),
    [selectedId, state, objects, now],
  );

  /* 跳转后台：保存返回地址，使后台可「返回指挥中心」并恢复上下文 */
  const goAdmin = useCallback((href: string) => {
    window.sessionStorage.setItem(CC_RETURN_KEY, window.location.pathname + window.location.search);
    window.location.href = href;
  }, []);
  const onRootClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    if (a && a.getAttribute("href")?.startsWith("/admin")) window.sessionStorage.setItem(CC_RETURN_KEY, window.location.pathname + window.location.search);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  };

  /* ───────── 状态页 ───────── */
  if (snap.status === "forbidden") {
    return (
      <div className="cc-root"><div className="cc-overlay"><div className="cc-overlay-card">
        <h2>无权限访问运行指挥中心</h2>
        <p>{snap.error}。指挥中心与后台共用账号与权限体系；请切换到具备「安全运行总览」权限的账号，或联系管理员授权。</p>
        <a className="cc-btn primary" href="/admin#/dashboard">前往运行管理</a>{" "}
        <Link className="cc-btn" href="/">返回入口</Link>
      </div></div></div>
    );
  }
  if (!snapshot || !result || !state) {
    return (
      <div className="cc-root"><div className="cc-overlay" style={{ background: "transparent" }}><div className="cc-overlay-card">
        {snap.status === "error" ? (<>
          <h2>无法连接业务数据服务</h2><p>{snap.error}</p>
          <button className="cc-btn primary" onClick={snap.refresh}>重试</button>
        </>) : (<><h2>正在同步运行数据…</h2><p>读取后台同一数据源（只读快照）。</p></>)}
      </div></div></div>
    );
  }

  const engineBad = engine && (engine.phase === "error" || engine.imagery === "error");
  const stale = trust === "STALE" || trust === "OFFLINE";

  return (
    <div className={`cc-root ${immersive ? "cc-immersive" : ""}`} onClickCapture={onRootClick}>
      <SpatialEngine
        objects={objects} zoneFilter={zoneFilter} zoneLevels={zoneLevels} selectedId={selectedId} layers={layers} basemap={basemap}
        focus={focus} cameraCommand={cameraCommand} initialPose={init.pose} retryNonce={retryNonce}
        onPick={select} onStatus={setEngine} onPose={onPose}
      />

      <TopBar
        posture={posture} activeAlerts={result.metrics.alertsPending.value ?? 0} trust={trust} status={snap.status} error={snap.error}
        lastOkAt={snap.lastOkAt} tick={tick} paused={snap.paused} immersive={immersive}
        onImmersive={() => setImmersive((v) => !v)} onFullscreen={toggleFullscreen} actor={snapshot.actor.name}
      />

      {snap.status === "error" && (
        <div className="cc-banner">数据刷新失败：{snap.error}。当前显示 {formatBiz(snap.lastOkAt ?? 0).slice(11)} 的数据，将自动退避重试。</div>
      )}
      {snap.status !== "error" && stale && <div className="cc-banner warn">数据已超过 {snap.intervalSec * 3}s 未更新（STALE）{snap.paused ? "：刷新已暂停" : ""}。</div>}

      <MetricsPanel result={result} />
      <RightPanel st={state} objects={objects} selectedId={selectedId} zoneFilter={zoneFilter} onSelect={select} onZoneFilter={setZoneFilter} />
      <BottomPanel
        result={result} rangeKey={rangeKey} custom={custom} compare={compare}
        onRange={setRangeKey} onCustom={setCustom} onCompare={setCompare}
        intervalSec={snap.intervalSec} paused={snap.paused} status={snap.status} error={snap.error}
        onInterval={snap.setIntervalSec} onPause={snap.setPaused} onRefresh={snap.refresh}
        layersOpen={layersOpen} onLayers={() => setLayersOpen((v) => !v)}
      />
      {detail && <DetailPanel d={detail} onSelect={select} onClose={() => setSelectedId(null)} onLocate={() => selectedId && focusOn(selectedId)} onAdmin={goAdmin} />}

      <div className="cc-tools">
        <div className="cc-toolrow">
          <button className="cc-btn" onClick={() => setCameraCommand({ type: "home", nonce: Date.now() })} title="复位到机场全局视角">复位</button>
          <button className="cc-btn" onClick={() => setCameraCommand({ type: "top", nonce: Date.now() })}>俯视</button>
          <button className="cc-btn" onClick={() => setCameraCommand({ type: "oblique", nonce: Date.now() })}>斜视</button>
          <button className={`cc-btn ${layersOpen ? "on" : ""}`} onClick={() => setLayersOpen((v) => !v)}>图层</button>
        </div>
        {layersOpen && engine && (
          <LayerPanel layers={layers} onLayers={setLayers} basemap={basemap} onBasemap={setBasemap} engine={engine} providerName={plan.providerName} />
        )}
      </div>

      <div
        className="cc-note" role="note" tabIndex={0}
        title={`底图：${plan.providerName}。轮廓：OSM 公开参考（众包，未经机场确认，非测绘成果）。管控区域边界、基站/人员/车辆位置、塔台/机库/航站楼 3D 模型均为模拟（SIMULATED），不代表真实位置、精度与高程。DEM：${engine?.terrain === "ok" ? "已启用" : "不可用/未启用（贴椭球面显示）"}。${plan.provider === "esri-dev-fallback" ? "开发预览回退底图，生产请配置天地图 Key。" : ""}`}
      >
        <b>空间数据说明</b>
        <span>底图 {plan.providerName}</span>
        <span>OSM 轮廓为公开参考，非测绘</span>
        <span className="warn">管控边界 · 设备点位 · 3D 模型为模拟</span>
        {plan.provider === "esri-dev-fallback" ? <span className="warn">开发预览底图</span> : null}
      </div>

      {engineBad && (
        <div className="cc-overlay" style={{ background: "rgba(6,10,18,0.55)", pointerEvents: "none" }}>
          <div className="cc-overlay-card" style={{ pointerEvents: "auto" }}>
            <h2>{engine?.phase === "error" ? "三维地图无法加载" : "地图影像加载失败"}</h2>
            <p>
              {engine?.message ?? `影像瓦片连续请求失败（${engine?.tileErrors} 次）。可能是网络中断、Key 无效/配额不足或域名未在白名单。`}
              业务数据与后台不受影响。
            </p>
            <button className="cc-btn primary" onClick={() => setRetryNonce((n) => n + 1)}>重试加载地图</button>
          </div>
        </div>
      )}
    </div>
  );
}
