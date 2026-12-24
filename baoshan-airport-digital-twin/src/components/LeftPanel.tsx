import React, { useState } from 'react';
import {
  ChevronLeft,
  Crosshair,
  Eye,
  LocateFixed,
  Play,
  Radar,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  INITIAL_DEVICES,
  LAYER_META,
} from '../data/baoshanAirport';
import type {
  ImageryMode,
  LayerKey,
  SceneViewMode,
  TargetCategory,
  TargetSummary,
} from '../types/airport';

type LeftTab = 'overview' | 'layers' | 'devices' | 'settings';

interface LeftPanelProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  summary: TargetSummary;
  layers: Record<LayerKey, boolean>;
  onToggleLayer: (key: LayerKey) => void;
  onApplyLayerPreset: (preset: 'all' | 'birds' | 'minimal') => void;
  sceneMode: SceneViewMode;
  onChangeSceneMode: (mode: SceneViewMode) => void;
  imageryMode: ImageryMode;
  onChangeImageryMode: (mode: ImageryMode) => void;
  atmosphereEnabled: boolean;
  onToggleAtmosphere: () => void;
  isFollowing: boolean;
  onQuickLocate: () => void;
  onQuickFollow: () => void;
  onQuickReset: () => void;
  onQuickReplay: () => void;
  onStartGlobalTour: () => void;
  onSelectCategory: (cat: TargetCategory) => void;
  onFocusDevice: (deviceId: string) => void;
}

const ORDERED_CATEGORIES: TargetCategory[] = [
  'bird',
  'uav',
  'aircraft',
  'vehicle',
  'personnel',
  'other',
];

const QUICK_LAYER_KEYS: LayerKey[] = [
  'facilities',
  'runway',
  'terminal',
  'perimeter',
  'sensors',
  'riskZones',
  'trajectories',
];

export const LeftPanel: React.FC<LeftPanelProps> = ({
  collapsed,
  onToggleCollapse,
  summary,
  layers,
  onToggleLayer,
  onApplyLayerPreset,
  sceneMode,
  onChangeSceneMode,
  imageryMode,
  onChangeImageryMode,
  atmosphereEnabled,
  onToggleAtmosphere,
  isFollowing,
  onQuickLocate,
  onQuickFollow,
  onQuickReset,
  onQuickReplay,
  onStartGlobalTour,
  onSelectCategory,
  onFocusDevice,
}) => {
  const [tab, setTab] = useState<LeftTab>('overview');

  if (collapsed) {
    return null;
  }

  // SVG Donut ring geometry
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <aside
      className="titanium-panel w-[290px] xl:w-[310px] h-full flex flex-col rounded-lg overflow-hidden shrink-0 z-20"
      aria-label="空间态势控制面板"
    >
      {/* Header */}
      <div className="px-3.5 pt-3 pb-2 border-b border-sky-200/12 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Radar className="w-4 h-4 text-[#38bdf8] shrink-0" aria-hidden="true" />
          <div className="leading-tight truncate">
            <h2 className="text-[13px] font-semibold text-[#e6f1fc] tracking-wide truncate">
              空间态势控制
            </h2>
            <p className="text-[9px] tracking-[0.18em] text-[#7f95b0] uppercase">
              Spatial Operations
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="p-1 rounded text-[#8aa4c2] hover:text-[#e6f1fc] hover:bg-sky-300/10 transition-colors"
          aria-label="收起左侧控制面板"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="控制面板标签"
        className="grid grid-cols-4 gap-1 px-3 py-2 border-b border-sky-200/10 shrink-0"
      >
        {(
          [
            ['overview', '态势总览'],
            ['layers', '图层控制'],
            ['devices', '设备监测'],
            ['settings', '场景设置'],
          ] as Array<[LeftTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`py-1.5 px-1 text-[11px] font-medium rounded whitespace-nowrap transition-colors ${
              tab === key
                ? 'bg-[#134e6f]/65 text-[#e0f2fe] border border-sky-400/50'
                : 'text-[#8aa4c2] hover:text-[#d6e6f5] border border-transparent hover:bg-sky-200/5'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scroll px-3.5 py-3 space-y-3.5">
        {tab === 'overview' && (
          <>
            {/* Target Donut & Inventory */}
            <div className="flex items-center gap-3.5">
              <div className="relative w-[96px] h-[96px] shrink-0">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="rgba(148,184,224,0.14)"
                    strokeWidth="9"
                  />
                  {ORDERED_CATEGORIES.map((cat) => {
                    const count = summary.byCategory[cat];
                    const pct = summary.total > 0 ? count / summary.total : 0;
                    const dash = pct * circumference;
                    const seg = (
                      <circle
                        key={cat}
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={CATEGORY_COLORS[cat]}
                        strokeWidth="9"
                        strokeDasharray={`${Math.max(dash - 1.5, 0)} ${circumference}`}
                        strokeDashoffset={-offset}
                        strokeLinecap="butt"
                      />
                    );
                    offset += dash;
                    return seg;
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                  <span className="font-mono tabular-nums text-[22px] font-semibold text-[#f1f6fc]">
                    {summary.total}
                  </span>
                  <span className="text-[10px] text-[#8aa4c2] mt-1">总目标</span>
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                {ORDERED_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onSelectCategory(cat)}
                    className="w-full flex items-center justify-between text-[11px] py-0.5 px-1 rounded hover:bg-sky-300/10 transition-colors"
                  >
                    <span className="flex items-center gap-1.5 text-[#cbd5e1] truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                        aria-hidden="true"
                      />
                      {CATEGORY_LABELS[cat]}
                    </span>
                    <span className="font-mono tabular-nums text-[#e6f1fc] font-medium">
                      {summary.byCategory[cat]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Risk Distribution Bar */}
            <div className="pt-2 border-t border-sky-200/10">
              <div className="text-[11px] font-medium text-[#cbd5e1] mb-2">风险等级分布</div>
              <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-800/80 mb-2">
                <div
                  className="bg-[#ef4444]"
                  style={{ width: `${(summary.byRisk.high / Math.max(summary.total, 1)) * 100}%` }}
                />
                <div
                  className="bg-[#f59e0b]"
                  style={{ width: `${(summary.byRisk.medium / Math.max(summary.total, 1)) * 100}%` }}
                />
                <div
                  className="bg-[#38bdf8]"
                  style={{ width: `${(summary.byRisk.low / Math.max(summary.total, 1)) * 100}%` }}
                />
              </div>
              <div className="grid grid-cols-3 text-[11px] font-mono tabular-nums">
                <div>
                  <span className="text-[#ef4444] mr-1">高</span>
                  <span className="text-[#f1f6fc] font-semibold">{summary.byRisk.high}</span>
                </div>
                <div className="text-center">
                  <span className="text-[#f59e0b] mr-1">中</span>
                  <span className="text-[#f1f6fc] font-semibold">{summary.byRisk.medium}</span>
                </div>
                <div className="text-right">
                  <span className="text-[#38bdf8] mr-1">低</span>
                  <span className="text-[#f1f6fc] font-semibold">{summary.byRisk.low}</span>
                </div>
              </div>
            </div>

            {/* Quick Layer Toggles */}
            <div className="pt-2 border-t border-sky-200/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-medium text-[#cbd5e1]">图层管理</span>
                <button
                  type="button"
                  onClick={() => setTab('layers')}
                  className="text-[10px] text-[#7dd3fc] hover:text-[#bae6fd] transition-colors"
                >
                  全部展开
                </button>
              </div>
              <div className="space-y-1.5">
                {QUICK_LAYER_KEYS.map((key) => {
                  const meta = LAYER_META.find((l) => l.key === key)!;
                  const on = layers[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      onClick={() => onToggleLayer(key)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-sky-200/5 transition-colors text-left"
                    >
                      <span className="text-[11px] text-[#d4e2f0]">{meta.label}</span>
                      <span
                        className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                          on ? 'bg-[#0ea5e9] justify-end' : 'bg-slate-700/80 justify-start'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* View Mode Toggle */}
            <div className="pt-2 border-t border-sky-200/10">
              <div className="text-[11px] font-medium text-[#cbd5e1] mb-2">视图模式</div>
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-slate-900/75 border border-sky-200/12">
                <button
                  type="button"
                  onClick={() => onChangeSceneMode('3D')}
                  className={`py-1.5 text-[11px] font-medium rounded transition-colors ${
                    sceneMode === '3D' || sceneMode === '2.5D'
                      ? 'bg-[#0ea5e9]/25 text-[#e0f2fe] border border-sky-400/55'
                      : 'text-[#8aa4c2] hover:text-[#d6e6f5]'
                  }`}
                >
                  三维视图
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSceneMode('2D')}
                  className={`py-1.5 text-[11px] font-medium rounded transition-colors ${
                    sceneMode === '2D'
                      ? 'bg-[#0ea5e9]/25 text-[#e0f2fe] border border-sky-400/55'
                      : 'text-[#8aa4c2] hover:text-[#d6e6f5]'
                  }`}
                >
                  二维视图
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'layers' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onApplyLayerPreset('all')}
                className="py-1.5 text-[10px] rounded titanium-subpanel text-[#cfe3f8] hover:border-sky-400/50 transition-colors"
              >
                全部开启
              </button>
              <button
                type="button"
                onClick={() => onApplyLayerPreset('birds')}
                className="py-1.5 text-[10px] rounded titanium-subpanel text-[#fca5a5] hover:border-red-400/50 transition-colors"
              >
                鸟情专题
              </button>
              <button
                type="button"
                onClick={() => onApplyLayerPreset('minimal')}
                className="py-1.5 text-[10px] rounded titanium-subpanel text-[#9bb2cc] hover:border-sky-400/40 transition-colors"
              >
                精简底图
              </button>
            </div>
            {(['base', 'safety', 'dynamic'] as const).map((group) => (
              <div key={group} className="space-y-1">
                <div className="text-[10px] text-[#7f95b0] font-medium tracking-wider pt-1">
                  {group === 'base' ? '空间基础底座' : group === 'safety' ? '安全监测专题' : '实时动态目标'}
                </div>
                {LAYER_META.filter((l) => l.group === group).map((meta) => {
                  const on = layers[meta.key];
                  return (
                    <button
                      key={meta.key}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      onClick={() => onToggleLayer(meta.key)}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded titanium-subpanel hover:border-sky-300/35 transition-colors"
                    >
                      <span className="text-[11px] text-[#d8e5f2]">{meta.label}</span>
                      <span
                        className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                          on ? 'bg-[#0ea5e9] justify-end' : 'bg-slate-700/80 justify-start'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white" />
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {tab === 'devices' && (
          <div className="space-y-2">
            <div className="text-[11px] text-[#8aa4c2]">
              共接入 {INITIAL_DEVICES.length} 台地面监测设备，点击可定位至三维场景。
            </div>
            {INITIAL_DEVICES.map((dev) => (
              <div
                key={dev.id}
                className="p-2.5 rounded titanium-subpanel space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#e6f1fc] truncate">
                      {dev.name}
                    </div>
                    <div className="text-[10px] font-mono text-[#7f95b0]">
                      {dev.code} · R={dev.coverageRadiusM}m
                    </div>
                  </div>
                  <span
                    className={`text-[10px] shrink-0 font-medium ${
                      dev.status === 'online' ? 'text-[#34d399]' : 'text-[#f59e0b]'
                    }`}
                  >
                    {dev.status === 'online' ? '在线' : '波动'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#8aa4c2]">
                  <span className="font-mono tabular-nums">
                    在线率 {dev.uptimePct}% · {dev.dataMode === 'pending' ? '待接入' : '模拟演示'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onFocusDevice(dev.id)}
                    className="text-[#7dd3fc] hover:text-[#e0f2fe] flex items-center gap-0.5"
                  >
                    <Eye className="w-3 h-3" />
                    定位
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'settings' && (
          <div className="space-y-3.5">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#cbd5e1] mb-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#38bdf8]" />
                影像底图源
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['satellite', '卫星影像'],
                    ['dark', '深空底图'],
                    ['offline', '离线网格'],
                  ] as Array<[ImageryMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeImageryMode(mode)}
                    className={`py-1.5 text-[10px] rounded transition-colors ${
                      imageryMode === mode
                        ? 'bg-[#0ea5e9]/25 text-[#e0f2fe] border border-sky-400/55'
                        : 'titanium-subpanel text-[#8aa4c2] hover:text-[#d6e6f5]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={atmosphereEnabled}
              onClick={onToggleAtmosphere}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded titanium-subpanel"
            >
              <span className="text-[11px] text-[#d8e5f2]">大气散射与远景雾效</span>
              <span
                className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                  atmosphereEnabled ? 'bg-[#0ea5e9] justify-end' : 'bg-slate-700/80 justify-start'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-white" />
              </span>
            </button>

            <button
              type="button"
              onClick={onStartGlobalTour}
              className="w-full py-2 rounded bg-[#0ea5e9]/20 border border-sky-400/45 text-[11px] font-medium text-[#e0f2fe] hover:bg-[#0ea5e9]/30 transition-colors"
            >
              播放「全球 → 保山 → 机场」三级漫游
            </button>

            <div className="p-2.5 rounded titanium-subpanel space-y-1.5 text-[10px] leading-relaxed text-[#95adc7]">
              <div className="text-[#cfe3f8] font-medium">数据接入状态说明</div>
              <div>真实引擎：CesiumJS 1.148 三维地球 + Esri 全球影像底图</div>
              <div>真实坐标：保山云瑞机场 ZPBS (25.0533°N, 99.1683°E)</div>
              <div>模拟演示：32 个空地目标、鸟群轨迹、雷达告警及时间轴回放</div>
              <div>待接入：ADS-B 实时流、探鸟雷达网关及原仓库私有 API</div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Quick Action Row */}
      <div className="px-3 py-2.5 border-t border-sky-200/12 shrink-0">
        <div className="text-[10px] text-[#7f95b0] mb-1.5">快捷操作</div>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: '定位', icon: LocateFixed, onClick: onQuickLocate, active: false },
            { label: '跟随', icon: Crosshair, onClick: onQuickFollow, active: isFollowing },
            { label: '重置', icon: RotateCcw, onClick: onQuickReset, active: false },
            { label: '回放', icon: Play, onClick: onQuickReplay, active: false },
          ].map(({ label, icon: Icon, onClick, active }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded border text-[10px] transition-colors ${
                active
                  ? 'bg-[#0ea5e9]/25 border-sky-400/60 text-[#e0f2fe]'
                  : 'bg-slate-900/60 border-sky-200/12 text-[#b8cce0] hover:border-sky-300/40 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
