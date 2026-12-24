import React from 'react';
import {
  Compass,
  Globe2,
  MapPin,
  Maximize2,
  Minimize2,
  PanelLeftOpen,
  PanelRightOpen,
} from 'lucide-react';
import type { CameraPresetKey, SceneViewMode } from '../types/airport';
import { ZPBS_ARP } from '../utils/geospatial';

interface ViewportHudProps {
  sceneMode: SceneViewMode;
  activePreset: CameraPresetKey;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  isFullscreen: boolean;
  cameraTelemetry: {
    altitudeM: number;
    headingDeg: number;
    pitchDeg: number;
    tierLabel: string;
  };
  hoverInfo: {
    id: string;
    title: string;
    subtitle: string;
    risk?: string;
    x: number;
    y: number;
  } | null;
  imageryWarning: string | null;
  onChangeSceneMode: (mode: SceneViewMode) => void;
  onSelectPreset: (preset: CameraPresetKey) => void;
  onStartGlobalTour: () => void;
  onResetNorth: () => void;
  onExpandLeft: () => void;
  onExpandRight: () => void;
  onToggleFullscreen: () => void;
}

const CAMERA_PRESETS: Array<{ key: CameraPresetKey; label: string }> = [
  { key: 'global', label: '全球' },
  { key: 'regional', label: '保山' },
  { key: 'overview', label: '全景' },
  { key: 'runway', label: '跑道' },
  { key: 'terminal', label: '航站楼' },
  { key: 'birds', label: '鸟情' },
];

export const ViewportHud: React.FC<ViewportHudProps> = ({
  sceneMode,
  activePreset,
  leftCollapsed,
  rightCollapsed,
  isFullscreen,
  cameraTelemetry,
  hoverInfo,
  imageryWarning,
  onChangeSceneMode,
  onSelectPreset,
  onStartGlobalTour,
  onResetNorth,
  onExpandLeft,
  onExpandRight,
  onToggleFullscreen,
}) => {
  const formattedAlt =
    cameraTelemetry.altitudeM >= 10000
      ? `${(cameraTelemetry.altitudeM / 1000).toFixed(0)} km`
      : `${cameraTelemetry.altitudeM} m`;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3">
      {/* Top Row over Canvas */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-left Airport Coordinate Badge + collapsed left expander */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {leftCollapsed && (
            <button
              type="button"
              onClick={onExpandLeft}
              className="titanium-panel p-2 rounded-lg text-[#cfe3f8] hover:border-sky-400/60 transition-colors"
              aria-label="展开左侧控制面板"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          <div className="titanium-panel px-3 py-1.5 rounded-lg flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#7dd3fc] shrink-0" aria-hidden="true" />
            <div className="leading-tight whitespace-nowrap">
              <div className="text-[12px] font-semibold text-[#f1f6fc]">
                {ZPBS_ARP.nameZh}{' '}
                <span className="font-mono text-[10px] text-[#7dd3fc] ml-1">{ZPBS_ARP.icao}</span>
              </div>
              <div className="font-mono tabular-nums text-[10px] text-[#8aa4c2]">
                {ZPBS_ARP.lat.toFixed(4)}°N · {ZPBS_ARP.lon.toFixed(4)}°E · {ZPBS_ARP.elevationMsl}m
              </div>
            </div>
          </div>
        </div>

        {/* Top-right View Controls Toolbar */}
        <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
          <div className="titanium-panel p-1 rounded-lg flex items-center gap-1">
            {(['2D', '2.5D', '3D'] as SceneViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeSceneMode(mode)}
                className={`px-2 py-1 rounded text-[11px] font-mono font-medium transition-colors ${
                  sceneMode === mode
                    ? 'bg-[#0ea5e9]/30 text-[#e0f2fe] border border-sky-400/60'
                    : 'text-[#8aa4c2] hover:text-white border border-transparent'
                }`}
              >
                {mode}
              </button>
            ))}
            <div className="h-4 w-px bg-sky-200/15 mx-0.5" />
            <button
              type="button"
              onClick={onResetNorth}
              className="p-1.5 rounded text-[#b6cce2] hover:text-white hover:bg-sky-300/10 transition-colors"
              aria-label="正北朝向重置"
              title="正北重置"
            >
              <Compass
                className="w-3.5 h-3.5 transition-transform"
                style={{ transform: `rotate(${-cameraTelemetry.headingDeg}deg)` }}
              />
            </button>
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="p-1.5 rounded text-[#b6cce2] hover:text-white hover:bg-sky-300/10 transition-colors"
              aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
              title={isFullscreen ? '退出全屏' : '全屏'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
            {rightCollapsed && (
              <button
                type="button"
                onClick={onExpandRight}
                className="p-1.5 rounded text-[#cfe3f8] hover:bg-sky-300/10 transition-colors"
                aria-label="展开右侧研判面板"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="px-2.5 py-1 rounded bg-[#060f1c]/82 border border-sky-200/15 font-mono tabular-nums text-[9.5px] text-[#9bb1c9] whitespace-nowrap">
            {cameraTelemetry.tierLabel} · ALT {formattedAlt} · HDG {cameraTelemetry.headingDeg}°
          </div>
        </div>
      </div>

      {/* Warning banner only when imagery tile fetch fails */}
      {imageryWarning && (
        <div className="self-center pointer-events-auto px-3 py-1 rounded bg-amber-950/90 border border-amber-400/50 text-[11px] text-[#fde68a]">
          {imageryWarning}
        </div>
      )}

      {/* Bottom Camera Scale Presets */}
      <div className="flex items-end justify-center pointer-events-none pb-5">
        <div className="titanium-panel px-1.5 py-1 rounded-lg flex items-center gap-1 pointer-events-auto">
          {CAMERA_PRESETS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => onSelectPreset(key)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                activePreset === key
                  ? 'bg-[#0ea5e9]/28 text-[#e0f2fe] border border-sky-400/55'
                  : 'text-[#9bb2cc] hover:text-white border border-transparent hover:bg-sky-200/5'
              }`}
            >
              {label}
            </button>
          ))}
          <div className="h-4 w-px bg-sky-200/15 mx-0.5" />
          <button
            type="button"
            onClick={onStartGlobalTour}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-[#7dd3fc] hover:text-[#e0f2fe] hover:bg-sky-300/10 whitespace-nowrap transition-colors"
            title="从全球三维地球连续飞入保山云瑞机场"
          >
            <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
            漫游
          </button>
        </div>
      </div>

      {/* Hover Tooltip inside Viewport */}
      {hoverInfo && (
        <div
          className="fixed z-40 pointer-events-none px-2.5 py-1.5 rounded bg-[#06101e]/95 border border-sky-400/45 shadow-xl max-w-[240px]"
          style={{
            left: Math.min(hoverInfo.x + 14, window.innerWidth - 260),
            top: Math.max(12, hoverInfo.y - 54),
          }}
        >
          <div className="text-[11px] font-semibold text-[#f1f6fc] truncate">
            {hoverInfo.title}
          </div>
          <div className="text-[10px] text-[#9bb1c9] truncate mt-0.5">
            {hoverInfo.subtitle}
          </div>
        </div>
      )}
    </div>
  );
};
