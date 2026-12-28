import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanelLeft, PanelRight } from "lucide-react";
import type { AlertItem } from "../data/mock";
import { useApp } from "../store";
import { CameraDock, SceneDock } from "./components/SceneTools";
import { Header } from "./components/Header";
import { LeftRail } from "./components/LeftRail";
import { RightRail, type AlertFilter, type RightTab } from "./components/RightRail";
import { ResourceStrip, Timeline } from "./components/Dock";
import { DEFAULT_LAYERS, DEFAULT_SIM_MINUTE, INITIAL_TARGETS } from "./data/baoshanAirport";
import type { BaoshanCesiumEngine } from "./engine/engine";
import { loadCesium } from "./loadCesium";
import { WINDOW_MS, parseTime, safetyPosture, sortByUrgency, timeWindow } from "./model";
import type { CameraPresetKey, ImageryMode, LayerKey, SceneViewMode } from "./types";
import "./cockpit.css";

const SPEEDS = [1, 2, 5, 10];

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

interface Hover {
  id: string;
  title: string;
  subtitle: string;
  risk?: string;
  x: number;
  y: number;
}

export default function Cockpit() {
  const { alerts, now } = useApp();
  const stage = useStage();
  const narrow = stage.w < 1280;
  const compactHead = stage.w < 1760;

  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BaoshanCesiumEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [heading, setHeading] = useState(315);
  const [altitude, setAltitude] = useState(1500);

  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(DEFAULT_LAYERS);
  const [sceneMode, setSceneMode] = useState<SceneViewMode>("3D");
  const [imagery, setImagery] = useState<ImageryMode>("satellite");
  const [atmosphere, setAtmosphere] = useState(true);
  const [preset, setPreset] = useState<CameraPresetKey | null>("overview");
  const [immersive, setImmersive] = useState(false);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [autoTour, setAutoTour] = useState(false);

  const [tab, setTab] = useState<RightTab>("alerts");
  const [filter, setFilter] = useState<AlertFilter>("open");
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
  winRef.current = win;
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;

  /* 回放时仅呈现游标时刻之前发生的告警 */
  const cursorMinute = cursor === null ? null : Math.floor(cursor / 60_000);
  const visible = useMemo(
    () => (cursorMinute === null ? alerts : alerts.filter((a) => parseTime(a.time) <= (cursorMinute + 1) * 60_000)),
    [alerts, cursorMinute],
  );
  const selected = visible.find((a) => a.id === alertId) ?? sortByUrgency(visible)[0] ?? null;
  const posture = safetyPosture(visible);

  /* ---------------------------- 引擎初始化 ---------------------------- */
  useEffect(() => {
    let cancelled = false;
    setError(null);
    Promise.all([loadCesium(), import("./engine/engine")])
      .then(([, mod]) => {
        if (cancelled || !viewportRef.current) return;
        engineRef.current = new mod.BaoshanCesiumEngine(viewportRef.current, {
          onSelectTarget: (id) => {
            if (!id) return;
            setTargetId(id);
            setTab("targets");
            setDrawer("right");
          },
          onSelectAlert: (id) => {
            setAlertId(id);
            setTab("alerts");
            setFilter("all");
            setDrawer("right");
            engineRef.current?.focusAlert(id);
          },
          onSelectStation: (code) => engineRef.current?.focusStation(code),
          onHoverInfo: setHover,
          onCameraTelemetry: (t) => {
            setHeading(t.headingDeg);
            setAltitude(t.altitudeM);
          },
          onImageryError: setWarning,
        });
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

  /* 仅当告警集合或状态变化时重建三维信标 */
  const signature = visible.map((a) => `${a.id}${a.status}${a.risk}`).join("|");
  const visibleRef = useRef<AlertItem[]>(visible);
  visibleRef.current = visible;
  useEffect(() => {
    if (ready) engineRef.current?.setAlerts(visibleRef.current, alertId);
  }, [signature, alertId, ready]);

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
        phase = (phase + dt / 6) % 30;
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
    setAlertId(a.id);
    setTab("alerts");
    if (a.closed) setFilter("all");
    setFollowing(false);
    setPreset(null);
    engineRef.current?.focusAlert(a.id);
  }, []);

  const selectTarget = (id: string) => {
    setTargetId(id);
    setFollowing(false);
    setPreset(null);
    engineRef.current?.focusTarget(id);
  };

  const applyPreset = useCallback((p: CameraPresetKey) => {
    setPreset(p);
    setFollowing(false);
    setAutoTour(false);
    engineRef.current?.flyToPreset(p);
    if (p === "birds") setTargetId("bird-flock-01");
  }, []);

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
      else if (k === "escape") {
        setAutoTour(false);
        setFollowing(false);
        setDrawer(null);
        engineRef.current?.setFollowTarget(null);
      }
    };
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("keydown", onKey);
    };
  }, [home, togglePlay, toggleFullscreen]);

  const showLeft = !immersive && (!narrow || drawer === "left");
  const showRight = !immersive && (!narrow || drawer === "right");

  return (
    <div className={`ck ${narrow ? "is-narrow" : ""} ${compactHead ? "is-compact" : ""} ${immersive ? "is-immersive" : ""}`}>
      <div ref={viewportRef} className="ck-viewport" data-testid="cesium-viewport" onPointerDown={() => setAutoTour(false)} />
      <div className="ck-vignette" />

      {!ready && !error && (
        <div className="ck-boot">
          <div className="ck-radar" />
          <b>正在构建数字孪生场景</b>
          <span>LOADING 3D GEOSPATIAL ENGINE</span>
        </div>
      )}
      {error && (
        <div className="ck-boot">
          <b>三维场景暂不可用</b>
          <span>{error}</span>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>重新加载</button>
        </div>
      )}

      {hover && (
        <div className="ck-tip" style={{ left: Math.min(hover.x + 16, window.innerWidth - 260), top: hover.y + 16 }}>
          <b className={hover.risk === "high" ? "high" : ""}>{hover.title}</b>
          <span>{hover.subtitle}</span>
        </div>
      )}

      <div className="ck-hud" style={{ width: stage.w, height: stage.h, transform: `scale(${stage.scale})` }}>
        <Header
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

        <aside className={`ck-col ck-col-left ${showLeft ? "" : "is-hidden"}`} inert={!showLeft}>
          <LeftRail
            alerts={visible}
            now={new Date(cursor ?? now.getTime())}
            compact={stage.h < 990}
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

        <aside className={`ck-col ck-col-right ${showRight ? "" : "is-hidden"}`} inert={!showRight}>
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
              engineRef.current?.setFollowTarget(next ? targetId : null);
            }}
            onTrajectory={() => {
              setLayers((l) => ({ ...l, trajectories: true }));
              selectTarget(INITIAL_TARGETS.find((t) => t.id === targetId)?.id ?? targetId);
            }}
          />
        </aside>

        {narrow && !immersive && (
          <div className="ck-drawer-toggles">
            <button type="button" onClick={() => setDrawer(drawer === "left" ? null : "left")} aria-label="态势面板">
              <PanelLeft size={18} />
            </button>
            <button type="button" onClick={() => setDrawer(drawer === "right" ? null : "right")} aria-label="告警面板">
              <PanelRight size={18} />
            </button>
          </div>
        )}

        <CameraDock
          active={preset}
          onPreset={applyPreset}
          onTour={() => {
            setSceneMode("3D");
            setPreset(null);
            engineRef.current?.playGlobalToAirportTour();
          }}
        />
        <SceneDock
          sceneMode={sceneMode}
          onSceneMode={(m) => {
            setSceneMode(m);
            setFollowing(false);
            engineRef.current?.setSceneMode(m);
          }}
          layers={layers}
          onToggleLayer={(k) => setLayers((l) => ({ ...l, [k]: !l[k] }))}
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
          heading={heading}
          onNorth={() => engineRef.current?.resetNorth()}
        />

        <div className="ck-coords">
          <span>25.0533°N 99.1683°E</span>
          <span>场高 1662 m</span>
          <span>视高 {altitude >= 10000 ? `${Math.round(altitude / 1000)} km` : `${altitude} m`}</span>
          <span>航向 {String(Math.round(heading)).padStart(3, "0")}°</span>
          <span className="sim">演示数据 · 设备与 GIS 为模拟适配器</span>
          {warning && <span className="warn">{warning}</span>}
        </div>

        <div className="ck-bottom">
          <ResourceStrip />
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
