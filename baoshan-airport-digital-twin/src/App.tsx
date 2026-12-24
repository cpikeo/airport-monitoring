import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BaoshanCesiumEngine } from './cesium/engine';
import { LeftPanel } from './components/LeftPanel';
import { RightPanel, type RightTab } from './components/RightPanel';
import { TimelineBar } from './components/TimelineBar';
import { TopBar } from './components/TopBar';
import { ViewportHud } from './components/ViewportHud';
import {
  DEFAULT_LAYERS,
  DEFAULT_SIM_MINUTE,
  INITIAL_ALERTS,
  INITIAL_DEVICES,
  INITIAL_INCIDENT_LOG,
  INITIAL_TARGETS,
  SIMULATION_DURATION_MIN,
} from './data/baoshanAirport';
import type {
  AlertItem,
  CameraPresetKey,
  ImageryMode,
  IncidentLogEntry,
  LayerKey,
  SceneViewMode,
  TargetCategory,
} from './types/airport';
import { nextDisposalStage, summarizeTargets } from './utils/geospatial';

const SPEED_STEPS = [1, 2, 5, 10];

export default function App() {
  const cesiumContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BaoshanCesiumEngine | null>(null);

  const [initError, setInitError] = useState<string | null>(null);
  const [imageryWarning, setImageryWarning] = useState<string | null>(null);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(DEFAULT_LAYERS);
  const [sceneMode, setSceneMode] = useState<SceneViewMode>('3D');
  const [imageryMode, setImageryMode] = useState<ImageryMode>('satellite');
  const [atmosphereEnabled, setAtmosphereEnabled] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('overview');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>('alerts');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [alerts, setAlerts] = useState<AlertItem[]>(INITIAL_ALERTS);
  const [incidentLog, setIncidentLog] = useState<IncidentLogEntry[]>(INITIAL_INCIDENT_LOG);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>('bird-flock-01');
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>('al-bird-01');
  const [isFollowing, setIsFollowing] = useState(false);

  // Playback state
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [loop, setLoop] = useState(true);
  const [simMinute, setSimMinute] = useState(DEFAULT_SIM_MINUTE);
  const simMinuteRef = useRef(DEFAULT_SIM_MINUTE);

  const [hoverInfo, setHoverInfo] = useState<{
    id: string;
    title: string;
    subtitle: string;
    risk?: string;
    x: number;
    y: number;
  } | null>(null);

  const [cameraTelemetry, setCameraTelemetry] = useState({
    altitudeM: 1280,
    headingDeg: 316,
    pitchDeg: -27,
    tierLabel: 'LEVEL 03 · 机场数字孪生',
  });

  const summary = useMemo(() => summarizeTargets(INITIAL_TARGETS), []);
  const deviceOnlinePct = useMemo(() => {
    const avg =
      INITIAL_DEVICES.reduce((acc, d) => acc + d.uptimePct, 0) /
      Math.max(INITIAL_DEVICES.length, 1);
    return avg;
  }, []);
  const activeAlertCount = useMemo(
    () => alerts.filter((a) => a.stage !== 'reviewed').length,
    [alerts]
  );

  // Initialize CesiumJS Viewer once
  useEffect(() => {
    const el = cesiumContainerRef.current;
    if (!el) return;

    try {
      const engine = new BaoshanCesiumEngine(el, {
        onSelectTarget: (targetId) => {
          if (targetId) {
            setSelectedTargetId(targetId);
            const matchedAlert = INITIAL_ALERTS.find((a) => a.targetId === targetId);
            if (matchedAlert) {
              setSelectedAlertId(matchedAlert.id);
              setRightTab('alerts');
            } else {
              setRightTab('detail');
            }
          }
        },
        onSelectDevice: () => {
          setLeftCollapsed(false);
        },
        onHoverInfo: (info) => {
          setHoverInfo(info);
        },
        onCameraTelemetry: (telemetry) => {
          setCameraTelemetry(telemetry);
        },
        onImageryError: (msg) => {
          setImageryWarning(msg);
        },
      });
      engineRef.current = engine;
    } catch (err) {
      setInitError(err instanceof Error ? err.message : 'Cesium 三维引擎初始化失败');
    }

    return () => {
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  // Sync layer visibility to Cesium CustomDataSources
  useEffect(() => {
    engineRef.current?.setLayerVisibility(layers);
  }, [layers]);

  // Listen for browser fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Playback loop (updates Cesium smoothly, throttles React state updates to ~5Hz)
  const speed = SPEED_STEPS[speedIdx];
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiTs = lastTs;

    const tick = (now: number) => {
      const dtSec = Math.min((now - lastTs) / 1000, 0.25);
      lastTs = now;
      // 1x = 1 simulated minute per 6 real seconds so aircraft & bird trajectories glide smoothly
      let next = simMinuteRef.current + (dtSec * speed) / 6;
      if (next >= SIMULATION_DURATION_MIN) {
        if (loop) {
          next = 0;
        } else {
          next = SIMULATION_DURATION_MIN;
          setPlaying(false);
        }
      }
      simMinuteRef.current = next;
      engineRef.current?.updateDynamicPositions(next);

      if (now - lastUiTs > 200) {
        lastUiTs = now;
        setSimMinute(next);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, speed, loop]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'r' || e.key === 'R') {
        setIsFollowing(false);
        setActivePreset('overview');
        engineRef.current?.flyToPreset('overview');
      } else if (e.key === 'Escape') {
        setIsFollowing(false);
        engineRef.current?.setFollowTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleLayer = useCallback((key: LayerKey) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleApplyLayerPreset = useCallback((preset: 'all' | 'birds' | 'minimal') => {
    if (preset === 'all') {
      setLayers({ ...DEFAULT_LAYERS });
    } else if (preset === 'birds') {
      setLayers({
        facilities: false,
        runway: true,
        terminal: true,
        perimeter: true,
        sensors: true,
        aircraft: true,
        vehicles: false,
        personnel: false,
        birds: true,
        riskZones: true,
        trajectories: true,
        alerts: true,
      });
    } else {
      setLayers({
        facilities: false,
        runway: true,
        terminal: true,
        perimeter: false,
        sensors: false,
        aircraft: true,
        vehicles: false,
        personnel: false,
        birds: true,
        riskZones: false,
        trajectories: false,
        alerts: false,
      });
    }
  }, []);

  const handleScrub = useCallback((minute: number) => {
    simMinuteRef.current = minute;
    setSimMinute(minute);
    engineRef.current?.updateDynamicPositions(minute);
  }, []);

  const handleChangeSceneMode = useCallback((mode: SceneViewMode) => {
    setSceneMode(mode);
    setIsFollowing(false);
    engineRef.current?.setSceneMode(mode);
  }, []);

  const handleChangeImageryMode = useCallback((mode: ImageryMode) => {
    setImageryMode(mode);
    setImageryWarning(null);
    engineRef.current?.setImageryMode(mode);
  }, []);

  const handleToggleAtmosphere = useCallback(() => {
    setAtmosphereEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setAtmosphereEnabled(next);
      return next;
    });
  }, []);

  const handleSelectPreset = useCallback((preset: CameraPresetKey) => {
    setActivePreset(preset);
    setIsFollowing(false);
    engineRef.current?.flyToPreset(preset);
    if (preset === 'birds') {
      setSelectedTargetId('bird-flock-01');
      setSelectedAlertId('al-bird-01');
    }
  }, []);

  const handleStartGlobalTour = useCallback(() => {
    setIsFollowing(false);
    setSceneMode('3D');
    engineRef.current?.playGlobalToAirportTour();
  }, []);

  const handleSelectAlert = useCallback((alert: AlertItem) => {
    setSelectedAlertId(alert.id);
    setSelectedTargetId(alert.targetId);
    setRightCollapsed(false);
    setRightTab('alerts');
    setIsFollowing(false);
    engineRef.current?.focusTarget(alert.targetId);
  }, []);

  const handleSelectTarget = useCallback((targetId: string) => {
    setSelectedTargetId(targetId);
    setIsFollowing(false);
    engineRef.current?.focusTarget(targetId);
  }, []);

  const handleSelectCategory = useCallback((cat: TargetCategory) => {
    const first = INITIAL_TARGETS.find((t) => t.category === cat);
    if (!first) return;
    setSelectedTargetId(first.id);
    setRightCollapsed(false);
    setRightTab('detail');
    engineRef.current?.focusTarget(first.id);
  }, []);

  const handleViewTrajectory = useCallback((targetId: string) => {
    setLayers((prev) => ({ ...prev, trajectories: true }));
    setSelectedTargetId(targetId);
    engineRef.current?.focusTarget(targetId);
  }, []);

  const handleAdvanceStage = useCallback((alertId: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, stage: nextDisposalStage(a.stage) } : a))
    );
    setIncidentLog((prev) => {
      const targetAlert = alerts.find((a) => a.id === alertId);
      if (!targetAlert) return prev;
      const nextStage = nextDisposalStage(targetAlert.stage);
      return [
        {
          id: `log-step-${Date.now()}`,
          minute: simMinuteRef.current,
          timestamp: targetAlert.timestamp,
          title: `${targetAlert.title} · 流程推进`,
          targetId: targetAlert.targetId,
          risk: targetAlert.risk,
          stage: nextStage,
          operatorNote: '值班席位已确认状态流转并同步三维场景标记。',
        },
        ...prev,
      ];
    });
  }, [alerts]);

  const handleJumpToLog = useCallback((entry: IncidentLogEntry) => {
    handleScrub(entry.minute);
    setSelectedTargetId(entry.targetId);
    engineRef.current?.focusTarget(entry.targetId);
  }, [handleScrub]);

  const handleQuickLocate = useCallback(() => {
    const targetId = selectedTargetId || 'bird-flock-01';
    engineRef.current?.focusTarget(targetId);
  }, [selectedTargetId]);

  const handleQuickFollow = useCallback(() => {
    setIsFollowing((prev) => {
      const next = !prev;
      const targetId = selectedTargetId || 'ac-mu5723';
      engineRef.current?.setFollowTarget(next ? targetId : null);
      return next;
    });
  }, [selectedTargetId]);

  const handleQuickReset = useCallback(() => {
    setIsFollowing(false);
    setActivePreset('overview');
    setSceneMode('3D');
    engineRef.current?.setSceneMode('3D');
    engineRef.current?.flyToPreset('overview');
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#050a12] text-[#e6eef8]"
      data-state={playing ? 'replaying' : 'live'}
    >
      {/* Top Aerospace Command Bar */}
      <TopBar
        simMinute={simMinute}
        activeAlertCount={activeAlertCount}
        deviceOnlinePct={deviceOnlinePct}
        flightGuaranteePct={99.2}
        onAlertClick={() => {
          setRightCollapsed(false);
          setRightTab('alerts');
          handleSelectAlert(alerts[0]);
        }}
        onBrandClick={handleQuickReset}
      />

      {/* Main 3D Command Deck */}
      <div className="flex-1 min-h-0 flex gap-2.5 p-2.5 overflow-hidden relative">
        {/* Left Spatial Operations Panel */}
        <LeftPanel
          collapsed={leftCollapsed}
          onToggleCollapse={() => setLeftCollapsed(true)}
          summary={summary}
          layers={layers}
          onToggleLayer={handleToggleLayer}
          onApplyLayerPreset={handleApplyLayerPreset}
          sceneMode={sceneMode}
          onChangeSceneMode={handleChangeSceneMode}
          imageryMode={imageryMode}
          onChangeImageryMode={handleChangeImageryMode}
          atmosphereEnabled={atmosphereEnabled}
          onToggleAtmosphere={handleToggleAtmosphere}
          isFollowing={isFollowing}
          onQuickLocate={handleQuickLocate}
          onQuickFollow={handleQuickFollow}
          onQuickReset={handleQuickReset}
          onQuickReplay={() => setPlaying((p) => !p)}
          onStartGlobalTour={handleStartGlobalTour}
          onSelectCategory={handleSelectCategory}
          onFocusDevice={(devId) => engineRef.current?.focusDevice(devId)}
        />

        {/* Center Full-Bleed CesiumJS 3D Viewport + Bottom Timeline */}
        <main className="flex-1 min-w-0 h-full flex flex-col gap-2.5 relative">
          <div className="flex-1 min-h-0 relative rounded-lg overflow-hidden border border-sky-200/20 bg-[#050a12]">
            {/* Real CesiumJS 3D Canvas */}
            <div
              ref={cesiumContainerRef}
              className="absolute inset-0 w-full h-full"
              data-testid="cesium-viewport"
            />

            {initError && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#060f1c]/95 p-6 text-center">
                <div className="max-w-md space-y-2">
                  <div className="text-[15px] font-semibold text-[#fca5a5]">
                    三维地球渲染初始化异常
                  </div>
                  <p className="text-[12px] text-[#9bb1c9]">{initError}</p>
                </div>
              </div>
            )}

            <ViewportHud
              sceneMode={sceneMode}
              activePreset={activePreset}
              leftCollapsed={leftCollapsed}
              rightCollapsed={rightCollapsed}
              isFullscreen={isFullscreen}
              cameraTelemetry={cameraTelemetry}
              hoverInfo={hoverInfo}
              imageryWarning={imageryWarning}
              onChangeSceneMode={handleChangeSceneMode}
              onSelectPreset={handleSelectPreset}
              onStartGlobalTour={handleStartGlobalTour}
              onResetNorth={() => engineRef.current?.resetNorth()}
              onExpandLeft={() => setLeftCollapsed(false)}
              onExpandRight={() => setRightCollapsed(false)}
              onToggleFullscreen={handleToggleFullscreen}
            />
          </div>

          <TimelineBar
            simMinute={simMinute}
            playing={playing}
            speed={speed}
            loop={loop}
            alerts={alerts}
            onTogglePlay={() => setPlaying((p) => !p)}
            onScrub={handleScrub}
            onCycleSpeed={() => setSpeedIdx((i) => (i + 1) % SPEED_STEPS.length)}
            onToggleLoop={() => setLoop((l) => !l)}
            onClickMarker={(alert) => {
              handleScrub(alert.minute);
              handleSelectAlert(alert);
            }}
          />
        </main>

        {/* Right Threat Intelligence Panel */}
        <RightPanel
          collapsed={rightCollapsed}
          onToggleCollapse={() => setRightCollapsed(true)}
          tab={rightTab}
          onTabChange={setRightTab}
          alerts={alerts}
          targets={INITIAL_TARGETS}
          incidentLog={incidentLog}
          selectedTargetId={selectedTargetId}
          selectedAlertId={selectedAlertId}
          simMinute={simMinute}
          onSelectAlert={handleSelectAlert}
          onSelectTarget={handleSelectTarget}
          onAdvanceStage={handleAdvanceStage}
          onViewTrajectory={handleViewTrajectory}
          onJumpToLog={handleJumpToLog}
        />
      </div>

      {/* Quiet Footer with Honest Data Provenance */}
      <footer className="h-7 px-4 border-t border-sky-200/12 bg-[#060d18] flex items-center justify-between gap-4 text-[10px] text-[#7f95b0] shrink-0 overflow-hidden">
        <div className="flex items-center gap-3 whitespace-nowrap">
          <span className="font-display font-semibold tracking-[0.14em] text-[#cbd5e1]">
            BAOSHAN AIRPORT
          </span>
          <span aria-hidden="true">·</span>
          <span className="hidden sm:inline">Smarter Airport. A Safer Sky.</span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 truncate whitespace-nowrap">
          <span className="text-[#7dd3fc]">CesiumJS 3D 地理引擎 (真实)</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#cbd5e1]">ZPBS 坐标 25.0533°N 99.1683°E</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#fbbf24]">业务目标/鸟情态势 (模拟演示)</span>
          <span aria-hidden="true" className="hidden md:inline">
            ·
          </span>
          <span className="hidden md:inline text-[#94a3b8]">ADS-B / 探鸟雷达网关 (待接入)</span>
        </div>
      </footer>
    </div>
  );
}
