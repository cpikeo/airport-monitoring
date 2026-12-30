import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, PanelLeft, PanelRight, WifiOff } from "lucide-react";
import type { AlertItem } from "../data/mock";
import { fmtDate, useApp } from "../store";
import { last, overdue } from "@/domain/runway";
import { RunwayOps, type MonitorMode, type ZoneFlags } from "./components/RunwayOps";
import { ObjectBar, SceneDock, ViewBar } from "./components/SceneTools";
import { Header } from "./components/Header";
import { LeftRail } from "./components/LeftRail";
import { RightRail, type AlertFilter, type RightTab } from "./components/RightRail";
import { Timeline } from "./components/Dock";
import { AirspaceSection } from "./components/AirspaceSection";
import { LIGHTING_LABEL, type LightingMode } from "./engine/atmosphere";
import { boundRecord } from "./binding";
import { DEFAULT_LAYERS, DEFAULT_SIM_MINUTE, INITIAL_TARGETS } from "./data/baoshanAirport";
import { ThreatLegend } from "./components/ThreatMark";
import { severityOf } from "./engine/threat/state";
import { AssetCard, AssetLibrary } from "./components/AssetInspector";
import { assetDef, targetAsset } from "./assets3d/catalog";
import type { BaoshanCesiumEngine, CameraTelemetry } from "./engine/engine";
import { loadCesium } from "./loadCesium";
import { WINDOW_MS, parseTime, safetyPosture, sortByUrgency, timeWindow } from "./model";
import type { CameraPresetKey, ImageryMode, LayerKey, SceneViewMode } from "./types";
import { ZPBS_ARP, formatCoord, interpolateWaypoints } from "./utils/geospatial";
import "./cockpit.css";

const SPEEDS = [1, 2, 5, 10];
/** 两栏随设计稿宽度在区间内伸缩：超宽屏保持约 15% / 18%，富余优先给地图 */
const railWidths = (w: number) => [Math.round(Math.min(384, Math.max(308, w * 0.16))), Math.round(Math.min(460, Math.max(364, w * 0.185)))] as const;
const BAND = { header: 58, section: 156, timeline: 50 };
const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 数字键 1–8 快捷视角 */
const VIEW_KEYS: CameraPresetKey[] = ["overview", "airport", "runway", "terminal", "airspace", "incident", "birds", "regional"];

/** 按 1920×1080 设计稿等比缩放 HUD；三维画布保持原生分辨率以保证拾取精度 */
function useStage() {
  const calc = () => {
    const scale = Math.max(0.74, Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    return { scale, w: window.innerWidth / scale, h: window.innerHeight / scale };
  };
  const [stage, setStage] = useState(calc);
  useEffect(() => {
    const on = () => setStage(calc());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return stage;
}

/** 比例尺取整到 1 / 2 / 5 序列 */
function ruler(metersPer100px: number) {
  const base = 10 ** Math.floor(Math.log10(metersPer100px));
  const nice = [5, 2, 1].map((k) => k * base).find((v) => v <= metersPer100px) ?? base;
  return { width: (nice / metersPer100px) * 100, label: nice >= 1000 ? `${nice / 1000} km` : `${nice} m` };
}

interface Hover {
  title: string;
  subtitle: string;
  risk?: string;
  x: number;
  y: number;
}

export default function Cockpit() {
  const { alerts, now, data, board } = useApp();
  const stage = useStage();
  const narrow = stage.w < 1280;
  const compactHead = stage.w < 1760;
  const [lighting, setLighting] = useState<LightingMode>("day");
  /* 减少动态偏好下默认冻结场景，用户可手动恢复 */
  const [frozen, setFrozen] = useState(prefersStill);
  const [sectionOpen, setSectionOpen] = useState(true);
  const [focus, setFocus] = useState<"alert" | "target">("alert");

  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BaoshanCesiumEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [camera, setCamera] = useState<CameraTelemetry>({ altitudeM: 1000, headingDeg: 298, metersPer100px: null });
  const [pointer, setPointer] = useState<{ lon: number; lat: number } | null>(null);
  const [tiles, setTiles] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine);

  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(DEFAULT_LAYERS);
  const [sceneMode, setSceneMode] = useState<SceneViewMode>("3D");
  const [imagery, setImagery] = useState<ImageryMode>("satellite");
  const [atmosphere, setAtmosphere] = useState(true);
  const [preset, setPreset] = useState<CameraPresetKey | null>("overview");
  const [immersive, setImmersive] = useState(false);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [autoTour, setAutoTour] = useState(false);
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [mode, setMode] = useState<MonitorMode>("air");
  const [zones, setZones] = useState<ZoneFlags>({ A: false, B: false, C: false });
  const [showJob, setShowJob] = useState(false);
  const [planRules, setPlanRules] = useState(false);
  /* 三维详情卡：target:<id> 或资产 ID */
  const [card, setCard] = useState<string | null>(null);
  const [library, setLibrary] = useState<string | null>(null);
  const [perf, setPerf] = useState<ReturnType<BaoshanCesiumEngine["metrics"]> | null>(null);
  const [showPerf, setShowPerf] = useState(false);

  const [tab, setTab] = useState<RightTab>("alerts");
  const [filter, setFilter] = useState<AlertFilter>("all");
  /* 未手动选中时，研判卡展示最紧急告警，但三维场景不弹出标签 */
  const [alertId, setAlertId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState("bird-flock-01");
  const [following, setFollowing] = useState(false);

  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [trajMinute, setTrajMinute] = useState(DEFAULT_SIM_MINUTE);

  const win = timeWindow(now);
  const winRef = useRef(win);
  const cursorRef = useRef(cursor);

  /* 回放时仅呈现游标时刻之前发生的告警 */
  const cursorMinute = cursor === null ? null : Math.floor(cursor / 60_000);
  const today = fmtDate(now).slice(0, 10);
  const visible = useMemo(
    () => (alerts.filter((a) => a.kind === mode && a.time.slice(0, 10) === today && (cursorMinute === null || parseTime(a.time) <= (cursorMinute + 1) * 60_000))),
    [alerts, cursorMinute, mode, today],
  );
  const selected = visible.find((a) => a.id === alertId) ?? sortByUrgency(visible)[0] ?? null;
  const posture = safetyPosture(visible);
  const frozenRef = useRef(frozen);
  const visibleRef = useRef<AlertItem[]>(visible);

  useEffect(() => {
    winRef.current = win;
    cursorRef.current = cursor;
    frozenRef.current = frozen;
    visibleRef.current = visible;
  });

  useEffect(() => {
    if (ready) engineRef.current?.setZones(zones);
  }, [ready, zones]);

  const planKey = JSON.stringify(planRules ? data.plans.filter((p) => p.state === "已发布").flatMap((p) => p.rules) : []);
  useEffect(() => {
    if (ready) engineRef.current?.setPlanRules(JSON.parse(planKey));
  }, [ready, planKey]);

  const lockLate = board.lock ? overdue(board.lock, board.now) > 0 : false;
  const lockPosition = board.lock ? (last(board.lock, "direction")?.data.position ?? "") : "";
  const lockLabel = board.lock ? `跑道锁定 · ${board.lock.unit} ${board.lock.reason}${lockLate ? " · 超时" : ""}` : "";
  const lockEntered = !!board.lock?.entered;
  useEffect(() => {
    if (ready) engineRef.current?.setRunwayOperation({ locked: !!lockLabel, entered: lockEntered, late: lockLate, position: lockPosition, label: lockLabel });
  }, [ready, lockLabel, lockEntered, lockLate, lockPosition]);

  /* ---------------------------- 引擎初始化 ---------------------------- */
  useEffect(() => {
    let cancelled = false;
    Promise.all([loadCesium(), import("./engine/engine")])
      .then(([, mod]) => {
        if (cancelled || !viewportRef.current) return;
        engineRef.current = new mod.BaoshanCesiumEngine(viewportRef.current, {
          onSelectAsset: (id) => {
            if (!/airfield|roads|vegetation/.test(id)) setCard(id);
          },
          onSelectTarget: (id) => {
            setFocus("target");
            setCard(`target:${id}`);
            setTargetId(id);
            setTab("targets");
            setDrawer("right");
            setPreset(null);
            engineRef.current?.setSelectedTarget(id);
          },
          onSelectAlert: (id) => {
            setFocus("alert");
            setAlertId(id);
            setTab("alerts");
            setFilter("all");
            setCard(null);
            setDrawer("right");
            setPreset(null);
            engineRef.current?.setSelectedTarget(null);
            engineRef.current?.focusAlert(id);
          },
          onSelectStation: (code) => engineRef.current?.focusStation(code),
          onSelectDevice: (id) => engineRef.current?.focusDevice(id),
          onHoverInfo: setHover,
          onCursor: setPointer,
          onCameraTelemetry: setCamera,
          onSceneIssue: setWarning,
          onTileProgress: setTiles,
        });
        /* 供验收脚本读取性能指标与导出资产 */
        Object.assign(window, { __twin: engineRef.current });
        setReady(true);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "三维引擎初始化失败");
      });
    return () => {
      cancelled = true;
      engineRef.current?.destroy();
      engineRef.current = null;
      setReady(false);
    };
  }, [attempt]);

  useEffect(() => {
    if (ready) engineRef.current?.setLayerVisibility(layers);
  }, [layers, ready]);

  useEffect(() => {
    if (ready) engineRef.current?.setLighting(lighting);
  }, [lighting, ready]);

  useEffect(() => {
    if (ready) engineRef.current?.setFrozen(frozen);
  }, [frozen, ready]);

  /* 仅当告警集合或状态变化时重建三维信标 */
  const signature = visible.map((a) => `${a.id}${a.status}${a.risk}`).join("|");
  useEffect(() => {
    if (!ready) return;
    /* 列表筛选同步到三维：不匹配项退为低干扰标识，而非消失 */
    const muted = new Set(
      visibleRef.current
        .filter((a) => !(filter === "all" || filter === "open" || (filter.startsWith("type:") ? a.type === filter.slice(5) : (filter === "done" ? a.status === "已关闭" : a.status === "误报"))))
        .map((a) => a.id),
    );
    engineRef.current?.setAlerts(visibleRef.current, alertId, muted);
  }, [signature, alertId, filter, ready]);

  /* ---------------------------- 动态目标与回放 ---------------------------- */
  const speed = SPEEDS[speedIdx];
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    let phase = DEFAULT_SIM_MINUTE - 70;
    const tick = (ts: number) => {
      const dt = Math.min((ts - last) / 1000, 0.25);
      last = ts;
      let minute: number;
      const c = cursorRef.current;
      if (c === null) {
        if (!frozenRef.current) phase = (phase + dt / 6) % 30;
        minute = 70 + phase;
      } else {
        const { start, end } = winRef.current;
        if (playing) {
          const next = c + dt * speed * 120_000;
          if (next >= end) {
            setCursor(null);
            setPlaying(false);
          } else {
            cursorRef.current = next;
            if (ts - lastUi > 200) setCursor(next);
          }
        }
        minute = Math.max(0, Math.min(180, (((cursorRef.current ?? end) - start) / WINDOW_MS) * 180));
      }
      engineRef.current?.updateDynamicPositions(minute);
      if (ts - lastUi > 500 || (playing && ts - lastUi > 200)) {
        lastUi = ts;
        setTrajMinute(minute);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const togglePlay = useCallback(() => {
    if (cursorRef.current === null) {
      cursorRef.current = winRef.current.start;
      setCursor(winRef.current.start);
      setPlaying(true);
    } else setPlaying((p) => !p);
  }, []);

  const goLive = () => {
    setPlaying(false);
    setCursor(null);
  };

  /* ---------------------------- 交互 ---------------------------- */
  const selectAlert = useCallback((a: AlertItem) => {
    setFocus("alert");
    setRightOpen(true);
    setDrawer("right");
    setAlertId(a.id);
    setTab("alerts");
    if (a.closed) setFilter("all");
    setCard(null);
    setFollowing(false);
    setPreset(null);
    engineRef.current?.setSelectedTarget(null);
    engineRef.current?.focusAlert(a.id);
  }, []);

  const selectTarget = (id: string) => {
    setFocus("target");
    setTargetId(id);
    setCard(`target:${id}`);
    setTab("targets");
    setFollowing(false);
    setPreset(null);
    engineRef.current?.focusTarget(id);
  };

  const applyPreset = useCallback((p: CameraPresetKey) => {
    setCard(null);
    setHover(null);
    if (p === "incident") {
      const top = sortByUrgency(visibleRef.current).find((a) => !a.closed);
      if (top) selectAlert(top);
      setPreset(p);
      return;
    }
    setPreset(p);
    setAlertId(null);
    setFollowing(false);
    setAutoTour(false);
    engineRef.current?.setSelectedTarget(null);
    engineRef.current?.flyToPreset(p);
    if (p === "birds") setTargetId("bird-flock-01");
  }, [selectAlert]);

  const home = useCallback(() => {
    setSceneMode("3D");
    engineRef.current?.setSceneMode("3D");
    applyPreset("overview");
  }, [applyPreset]);


  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  /* 自动巡航：按紧急程度轮播未闭环告警 */
  useEffect(() => {
    if (!autoTour || !ready) return;
    let i = 0;
    const next = () => {
      const queue = sortByUrgency(visibleRef.current).filter((a) => !a.closed);
      if (!queue.length) return;
      selectAlert(queue[i++ % queue.length]);
    };
    next();
    const id = setInterval(next, 8000);
    return () => clearInterval(id);
  }, [autoTour, ready, selectAlert]);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (e.code === "Space" && tag !== "BUTTON") {
        e.preventDefault();
        togglePlay();
      } else if (k === "r") home();
      else if (k === "h") setImmersive((v) => !v);
      else if (k === "f") toggleFullscreen();
      else if (k === "p") setShowPerf((v) => !v);
      else if (k === "m") setFrozen((v) => !v);
      else if (k === "v") setSectionOpen((v) => !v);
      else if (k === "l") setLighting((v) => (v === "day" ? "dusk" : v === "dusk" ? "night" : "day"));
      else if (VIEW_KEYS[Number(k) - 1]) applyPreset(VIEW_KEYS[Number(k) - 1]);
      else if (k === "escape") {
        setAutoTour(false);
        setFollowing(false);
        setDrawer(null);
        setCard(null);
        setLibrary(null);
        setAlertId(null);
        engineRef.current?.setSelectedTarget(null);
        engineRef.current?.setFollowTarget(null);
      }
    };
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("keydown", onKey);
    };
  }, [home, togglePlay, toggleFullscreen, applyPreset]);

  useEffect(() => {
    if (!showPerf) return;
    const read = () => setPerf(engineRef.current?.metrics() ?? null);
    const first = window.setTimeout(read, 0);
    const id = window.setInterval(read, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [showPerf]);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const toggleLayer = (k: LayerKey) => setLayers((l) => ({ ...l, [k]: !l[k] }));
  const scaleBar = camera.metersPer100px ? ruler(camera.metersPer100px * stage.scale) : null;
  const altitude = camera.altitudeM;

  const cardTarget = card?.startsWith("target:") ? INITIAL_TARGETS.find((t) => t.id === card.slice(7)) : undefined;
  const cardState = cardTarget && interpolateWaypoints(cardTarget.waypoints, trajMinute, cardTarget.headingDeg);
  const bound = cardTarget ? boundRecord(cardTarget, data) : null;
  const cardAsset = cardTarget ? targetAsset(cardTarget, (cardState?.alt ?? 0) > 6) : card && !card.startsWith("target:") ? card : null;

  const showLeft = !immersive && (narrow ? drawer === "left" : leftOpen);
  const showRight = !immersive && (narrow ? drawer === "right" : rightOpen);

  const [railL, railR] = railWidths(stage.w);
  const colL = showLeft && !narrow ? railL : 0;
  const colR = showRight && !narrow ? railR : 0;
  const bandHeight = immersive ? 0 : BAND.timeline + (sectionOpen ? BAND.section : 0);
  const sectionWidth = Math.round(stage.w - colL - colR);
  const layoutVars = {
    "--s": stage.scale,
    "--col-l": `${railL}px`,
    "--col-r": `${railR}px`,
    "--view-l": `${colL * stage.scale}px`,
    "--view-r": `${colR * stage.scale}px`,
    "--band": `${bandHeight}px`,
    "--view-b": `${(immersive ? 0 : BAND.timeline) * stage.scale}px`,
  } as React.CSSProperties;

  return (
    <div style={layoutVars} className={`ck ${narrow ? "is-narrow" : ""} ${compactHead ? "is-compact" : ""} ${stage.h < 1070 ? "is-short" : ""} ${immersive ? "is-immersive" : ""} ${leftOpen ? "" : "no-left"} ${rightOpen ? "" : "no-right"}`}>
      <div ref={viewportRef} className="ck-viewport" data-testid="cesium-viewport" onPointerDown={() => setAutoTour(false)} onPointerLeave={() => setHover(null)} />
      <div className="ck-shade" />

      {!ready && !error && (
        <div className="ck-boot">
          <b>正在构建数字孪生场景</b>
          <div className="ck-progress" />
          <span>IMAGERY · TERRAIN · AIRFIELD</span>
        </div>
      )}
      {error && (
        <div className="ck-boot">
          <b>三维场景暂不可用</b>
          <span>{error}</span>
          <button type="button" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>重新加载</button>
        </div>
      )}

      {library && <AssetLibrary initial={library} onClose={() => setLibrary(null)} />}

      {hover && (
        <div className="ck-tip" style={{ left: Math.min(hover.x + colL * stage.scale + 16, window.innerWidth - 280), top: hover.y + 16 }}>
          <b className={hover.risk === "high" ? "high" : ""}>{hover.title}</b>
          <span>{hover.subtitle}</span>
        </div>
      )}

      <div className="ck-hud" style={{ width: stage.w, height: stage.h, transform: `scale(${stage.scale})` }}>
        {!immersive && ready && (
          <div className="ck-threats-slot" style={{ left: colL + 14, top: 114 }}>
            <ThreatLegend
              alerts={visible}
              onPick={(s) => {
                const top = sortByUrgency(visibleRef.current).find((a) => !a.closed && severityOf(a.risk) === s);
                if (top) selectAlert(top);
              }}
            />
          </div>
        )}
        <Header
          alerts={visible}
          now={now}
          replaying={cursor !== null}
          level={posture.level}
          levelColor={posture.color}
          autoTour={autoTour}
          immersive={immersive}
          fullscreen={fullscreen}
          onAutoTour={() => setAutoTour((v) => !v)}
          onImmersive={() => setImmersive((v) => !v)}
          onFullscreen={toggleFullscreen}
          onHome={home}
        />

        <aside className={`ck-col ck-col-left ${showLeft ? "" : "is-hidden"}`} inert={!showLeft} aria-label="安全决策">
          <LeftRail
            alerts={visible}
            history={alerts.filter((a) => a.kind === mode)}
            mode={mode}
            now={new Date(cursor ?? now.getTime())}
            onStation={(code) => {
              setPreset(null);
              engineRef.current?.focusStation(code);
            }}
            onDevice={(id) => {
              setPreset(null);
              engineRef.current?.focusDevice(id);
            }}
            onType={(type) => {
              setFilter(`type:${type}`);
              setTab("alerts");
              if (narrow) setDrawer("right");
            }}
          />
        </aside>

        <aside className={`ck-col ck-col-right ${showRight ? "" : "is-hidden"}`} inert={!showRight} aria-label="事件处置">
          <RightRail
            alerts={visible}
            tab={tab}
            onTab={setTab}
            filter={filter}
            onFilter={setFilter}
            selected={selected}
            onSelectAlert={selectAlert}
            targetId={targetId}
            onSelectTarget={selectTarget}
            trajMinute={trajMinute}
            following={following}
            onFollow={() => {
              const next = !following;
              setFollowing(next);
              setPreset(null);
              engineRef.current?.setSelectedTarget(targetId);
              engineRef.current?.setFollowTarget(next ? targetId : null);
            }}
            onTrajectory={() => {
              setLayers((l) => ({ ...l, trajectories: true }));
              selectTarget(targetId);
            }}
          />
        </aside>

        {narrow && !immersive && (
          <div className="ck-drawers">
            <button type="button" onClick={() => setDrawer(drawer === "left" ? null : "left")} aria-label="态势面板" style={{ marginLeft: drawer === "left" ? 340 : 0 }}>
              <PanelLeft size={18} />
            </button>
            <button type="button" onClick={() => setDrawer(drawer === "right" ? null : "right")} aria-label="告警面板" style={{ marginRight: drawer === "right" ? 384 : 0 }}>
              <PanelRight size={18} />
            </button>
          </div>
        )}

        {!narrow && !immersive && (
          <>
            <button type="button" className="ck-collapse left" onClick={() => setLeftOpen(!leftOpen)} aria-label={leftOpen ? "收起态势面板" : "展开态势面板"}>
              {leftOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
            </button>
            <button type="button" className="ck-collapse right" onClick={() => setRightOpen(!rightOpen)} aria-label={rightOpen ? "收起处置面板" : "展开处置面板"}>
              {rightOpen ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            </button>
          </>
        )}

        <div className="ck-mapframe">
          <RunwayOps
            mode={mode}
            onMode={(m) => {
              setMode(m);
              setSceneMode(m === "air" ? "3D" : "2D");
              engineRef.current?.setSceneMode(m === "air" ? "3D" : "2D");
              setAlertId(null);
              setFilter("all");
            }}
            zones={zones}
            onZones={setZones}
            jobTarget={showJob}
            onJobClose={() => setShowJob(false)}
            planRules={planRules}
            onPlanRules={setPlanRules}
            onLocate={() => {
              setPreset(null);
              engineRef.current?.focusOperation();
            }}
          />
          {cardAsset && (
            <AssetCard
              assetId={cardAsset}
              title={cardTarget ? `${cardTarget.callsign} · ${cardTarget.name}` : assetDef(cardAsset).name}
              lines={
                cardTarget && cardState
                  ? [
                      ["高度 / 速度", `${Math.round(cardState.alt)} m · ${Math.round(cardState.speedMps * 3.6)} km/h`],
                      ["来源", `${cardTarget.source} · SIMULATED`],
                      ...(bound?.rows ?? []),
                    ]
                  : [["建模依据", assetDef(cardAsset).basis]]
              }
              link={bound ?? undefined}
              onClose={() => setCard(null)}
              onLibrary={() => setLibrary(cardAsset)}
            />
          )}
          {showPerf && perf && (
            <div className="ck-perf" role="status">
              {perf.fps} FPS · 模型 {perf.models}{perf.pending ? ` (+${perf.pending})` : ""} · 场景就绪 {perf.readyS ? `${perf.readyS.toFixed(1)} s` : "…"}
              {perf.heapMb !== null && ` · JS 内存 ${perf.heapMb} MB`}
            </div>
          )}
          <ViewBar
            onAssets={() => setLibrary("bld.terminal.t1")}
            active={preset}
            onPreset={applyPreset}
            onTour={() => {
              setSceneMode("3D");
              engineRef.current?.setSceneMode("3D");
              setPreset(null);
              engineRef.current?.playGlobalToAirportTour();
            }}
          />
          <div className="ck-look" role="group" aria-label="场景光照与动态">
            {(Object.keys(LIGHTING_LABEL) as LightingMode[]).map((m) => (
              <button type="button" key={m} className={lighting === m ? "is-on" : ""} aria-pressed={lighting === m} onClick={() => setLighting(m)}>
                {LIGHTING_LABEL[m]}
              </button>
            ))}
            <button type="button" className={`freeze ${frozen ? "is-on" : ""}`} aria-pressed={frozen} onClick={() => setFrozen((v) => !v)} title="冻结 / 恢复场景动态 (M)">
              {frozen ? "已冻结" : "冻结动态"}
            </button>
          </div>
          <SceneDock
            sceneMode={sceneMode}
            onSceneMode={(m) => {
              setSceneMode(m);
              setFollowing(false);
              setPreset(null);
              engineRef.current?.setSceneMode(m);
            }}
            layers={layers}
            onToggleLayer={toggleLayer}
            onLayerPreset={(p) => {
              const on: LayerKey[] =
                p === "birds"
                  ? ["runway", "terminal", "perimeter", "sensors", "aircraft", "birds", "riskZones", "trajectories", "alerts"]
                  : ["runway", "terminal", "aircraft", "birds", "alerts"];
              setLayers(
                p === "all"
                  ? { ...DEFAULT_LAYERS }
                  : (Object.fromEntries(Object.keys(DEFAULT_LAYERS).map((k) => [k, on.includes(k as LayerKey)])) as Record<LayerKey, boolean>),
              );
            }}
            imagery={imagery}
            onImagery={(m) => {
              setImagery(m);
              setWarning(null);
              engineRef.current?.setImageryMode(m);
            }}
            atmosphere={atmosphere}
            onAtmosphere={() => {
              setAtmosphere(!atmosphere);
              engineRef.current?.setAtmosphereEnabled(!atmosphere);
            }}
            heading={camera.headingDeg}
            onNorth={() => engineRef.current?.resetNorth()}
            onZoom={(d) => engineRef.current?.zoom(d)}
          />

          {(!online || warning) && (
            <div className="ck-alarm" role="status">
              <WifiOff size={14} />
              {!online ? "网络已断开 · OFFLINE，在线影像与地形停止更新" : warning}
            </div>
          )}

          {cursor !== null && !warning && online && (
            <div className="ck-alarm" role="status">
              历史回放 · 告警与航迹按时间回溯；处置状态与底部运行指标仍为当前值
            </div>
          )}

          {ready && tiles > 8 && (
            <div className="ck-tiles" role="status">
              <i />
              影像与地形加载中 · {tiles}
            </div>
          )}

          <ObjectBar layers={layers} onToggle={toggleLayer} openAlerts={visible.filter((a) => !a.closed).length} />

          <div className="ck-readout">
            <span>{pointer ? formatCoord(pointer.lon, pointer.lat) : `ARP ${formatCoord(ZPBS_ARP.lon, ZPBS_ARP.lat)}`} · WGS84</span>
            <span>视高 {altitude >= 10000 ? `${Math.round(altitude / 1000)} km` : `${altitude} m`}</span>
            <span>航向 {String(Math.round(camera.headingDeg) % 360).padStart(3, "0")}°</span>
            {scaleBar && (
              <span className="ck-ruler">
                <i style={{ width: scaleBar.width }} />
                {scaleBar.label}
              </span>
            )}
            <span className="sim">影像 © Esri · 路网 © OpenStreetMap · 目标与设备为模拟数据</span>
          </div>
        </div>

        <div className="ck-dock" hidden={immersive}>
          <button type="button" className="ck-sv-toggle" onClick={() => setSectionOpen((v) => !v)} aria-expanded={sectionOpen} title="收起 / 展开空地剖面 (V)">
            {sectionOpen ? "收起剖面" : "展开空地剖面"}
          </button>
          {sectionOpen && !immersive && (
            <AirspaceSection
              width={sectionWidth}
              height={BAND.section}
              alerts={visible}
              selectedAlert={selected}
              targetId={targetId}
              focus={focus}
              minute={trajMinute}
              layers={layers}
              onAlert={selectAlert}
              onTarget={selectTarget}
              onStation={(code) => {
                setPreset(null);
                engineRef.current?.focusStation(code);
              }}
              onDevice={(id) => {
                setPreset(null);
                engineRef.current?.focusDevice(id);
              }}
            />
          )}
          <Timeline
            start={win.start}
            nowMs={now.getTime()}
            cursor={cursor}
            playing={playing}
            speed={speed}
            alerts={alerts}
            selectedId={selected?.id ?? null}
            onPlay={togglePlay}
            onLive={goLive}
            onScrub={(ms) => {
              setPlaying(false);
              const next = ms >= now.getTime() ? null : ms;
              cursorRef.current = next;
              setCursor(next);
            }}
            onSpeed={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            onMarker={(a) => {
              const t = parseTime(a.time);
              if (cursorRef.current !== null && cursorRef.current < t) {
                cursorRef.current = t;
                setCursor(t);
              }
              selectAlert(a);
              setDrawer("right");
            }}
          />
        </div>
      </div>
    </div>
  );
}
