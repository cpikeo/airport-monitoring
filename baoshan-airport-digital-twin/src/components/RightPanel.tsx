import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Car,
  ChevronRight,
  Crosshair,
  Search,
} from 'lucide-react';
import { CATEGORY_LABELS, RISK_LABELS } from '../data/baoshanAirport';
import type {
  AirportTarget,
  AlertItem,
  IncidentLogEntry,
} from '../types/airport';
import {
  DISPOSAL_LABEL,
  DISPOSAL_ORDER,
  formatCoord,
  interpolateWaypoints,
} from '../utils/geospatial';

export type RightTab = 'alerts' | 'detail' | 'trace';

interface RightPanelProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  tab: RightTab;
  onTabChange: (tab: RightTab) => void;
  alerts: AlertItem[];
  targets: AirportTarget[];
  incidentLog: IncidentLogEntry[];
  selectedTargetId: string | null;
  selectedAlertId: string | null;
  simMinute: number;
  onSelectAlert: (alert: AlertItem) => void;
  onSelectTarget: (targetId: string) => void;
  onAdvanceStage: (alertId: string) => void;
  onViewTrajectory: (targetId: string) => void;
  onJumpToLog: (entry: IncidentLogEntry) => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  collapsed,
  onToggleCollapse,
  tab,
  onTabChange,
  alerts,
  targets,
  incidentLog,
  selectedTargetId,
  selectedAlertId,
  simMinute,
  onSelectAlert,
  onSelectTarget,
  onAdvanceStage,
  onViewTrajectory,
  onJumpToLog,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.id === selectedAlertId) || alerts[0] || null,
    [alerts, selectedAlertId]
  );

  const selectedTarget = useMemo(
    () =>
      targets.find((t) => t.id === selectedTargetId) ||
      (selectedAlert ? targets.find((t) => t.id === selectedAlert.targetId) : null) ||
      targets[0],
    [targets, selectedTargetId, selectedAlert]
  );

  const filteredTargets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return targets;
    return targets.filter(
      (t) =>
        t.callsign.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.zone.toLowerCase().includes(q)
    );
  }, [targets, searchQuery]);

  if (collapsed) {
    return null;
  }

  const livePos = interpolateWaypoints(
    selectedTarget.waypoints,
    simMinute,
    selectedTarget.headingDeg
  );

  const activeTrend = selectedAlert?.trend ?? [28, 34, 38, 42, 48, 52, 60, 66, 72, 64, 58, 55];

  return (
    <aside
      className="titanium-panel w-[300px] xl:w-[325px] h-full flex flex-col rounded-lg overflow-hidden shrink-0 z-20"
      aria-label="风险研判中心面板"
    >
      {/* Header */}
      <div className="px-3.5 pt-3 pb-2 border-b border-sky-200/12 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-[#38bdf8] shrink-0" aria-hidden="true" />
          <div className="leading-tight truncate">
            <h2 className="text-[13px] font-semibold text-[#e6f1fc] tracking-wide truncate">
              风险研判中心
            </h2>
            <p className="text-[9px] tracking-[0.18em] text-[#7f95b0] uppercase">
              Threat Intelligence
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="p-1 rounded text-[#8aa4c2] hover:text-[#e6f1fc] hover:bg-sky-300/10 transition-colors"
          aria-label="收起右侧研判面板"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="研判中心标签"
        className="grid grid-cols-3 gap-1 px-3 py-2 border-b border-sky-200/10 shrink-0"
      >
        {(
          [
            ['alerts', `实时告警 (${alerts.filter((a) => a.stage !== 'reviewed').length})`],
            ['detail', '目标详情'],
            ['trace', '事件追溯'],
          ] as Array<[RightTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => onTabChange(key)}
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

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scroll px-3.5 py-3 space-y-3">
        {tab === 'alerts' && (
          <>
            {/* Alert Queue */}
            <div className="space-y-2">
              {alerts.map((alert) => {
                const active = selectedAlert?.id === alert.id;
                const riskColor =
                  alert.risk === 'high'
                    ? 'text-[#fca5a5] border-red-400/55 bg-red-950/35'
                    : alert.risk === 'medium'
                    ? 'text-[#fcd34d] border-amber-400/45 bg-amber-950/25'
                    : 'text-[#93c5fd] border-sky-400/35 bg-slate-900/55';
                const Icon =
                  alert.category === 'vehicle'
                    ? Car
                    : alert.category === 'uav'
                    ? Crosshair
                    : AlertTriangle;

                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => onSelectAlert(alert)}
                    className={`w-full text-left p-2.5 rounded border transition-colors ${
                      active
                        ? riskColor
                        : 'titanium-subpanel hover:border-sky-300/35 text-[#d6e4f2]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            alert.risk === 'high'
                              ? 'text-[#ef4444]'
                              : alert.risk === 'medium'
                              ? 'text-[#f59e0b]'
                              : 'text-[#38bdf8]'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                            <span className="truncate">{alert.title}</span>
                            <span
                              className={`text-[10px] font-medium ${
                                alert.risk === 'high'
                                  ? 'text-[#f87171]'
                                  : alert.risk === 'medium'
                                  ? 'text-[#fbbf24]'
                                  : 'text-[#7dd3fc]'
                              }`}
                            >
                              · {RISK_LABELS[alert.risk]}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#9bb1c9] truncate mt-0.5">
                            {alert.location}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-[10px] text-[#8aa4c2] shrink-0">
                        {alert.timestamp}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Incident Detail */}
            {selectedAlert && (
              <div className="pt-2.5 border-t border-sky-200/12 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[#f1f6fc]">
                      <span>{selectedAlert.title}</span>
                      <span
                        className={`text-[10px] font-medium ${
                          selectedAlert.risk === 'high'
                            ? 'text-[#f87171]'
                            : selectedAlert.risk === 'medium'
                            ? 'text-[#fbbf24]'
                            : 'text-[#7dd3fc]'
                        }`}
                      >
                        {RISK_LABELS[selectedAlert.risk]}风险
                      </span>
                    </div>
                    <div className="text-[10px] text-[#8aa4c2] mt-0.5">
                      {selectedAlert.location}
                    </div>
                  </div>
                </div>

                {/* Telemetry Matrix */}
                <dl className="grid grid-cols-[72px_1fr] gap-y-1.5 text-[11px] pt-1">
                  <dt className="text-[#7f95b0]">位置坐标</dt>
                  <dd className="font-mono tabular-nums text-[#e6f1fc] text-right">
                    {formatCoord(livePos.geo.lon, livePos.geo.lat)}
                  </dd>
                  <dt className="text-[#7f95b0]">高度范围</dt>
                  <dd className="font-mono tabular-nums text-[#e6f1fc] text-right">
                    {selectedTarget.altitudeLabel}
                  </dd>
                  <dt className="text-[#7f95b0]">移动速度</dt>
                  <dd className="font-mono tabular-nums text-[#e6f1fc] text-right">
                    {Math.round(livePos.speedMps)} m/s
                  </dd>
                  <dt className="text-[#7f95b0]">航向方位</dt>
                  <dd className="font-mono tabular-nums text-[#e6f1fc] text-right">
                    {Math.round(livePos.headingDeg)}°
                  </dd>
                  <dt className="text-[#7f95b0]">数据来源</dt>
                  <dd className="text-[#cfe3f8] text-right">{selectedAlert.source}</dd>
                  <dt className="text-[#7f95b0]">更新时间</dt>
                  <dd className="font-mono tabular-nums text-[#e6f1fc] text-right">
                    {selectedAlert.timestamp}
                  </dd>
                </dl>

                {/* Closed-loop Disposal Workflow */}
                <div className="p-2 rounded titanium-subpanel space-y-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#9bb1c9]">处置闭环状态</span>
                    <button
                      type="button"
                      disabled={selectedAlert.stage === 'reviewed'}
                      onClick={() => onAdvanceStage(selectedAlert.id)}
                      className="text-[#7dd3fc] hover:text-[#e0f2fe] disabled:text-[#64748b] disabled:cursor-not-allowed font-medium"
                    >
                      {selectedAlert.stage === 'reviewed' ? '已闭环复核' : '推进至下一阶段 →'}
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {DISPOSAL_ORDER.map((st, idx) => {
                      const currentIdx = DISPOSAL_ORDER.indexOf(selectedAlert.stage);
                      const done = idx <= currentIdx;
                      return (
                        <div
                          key={st}
                          className={`text-center py-1 rounded text-[9px] font-medium border ${
                            idx === currentIdx
                              ? 'bg-[#0ea5e9]/25 border-sky-400/60 text-[#e0f2fe]'
                              : done
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-[#6ee7b7]'
                              : 'bg-slate-900/50 border-sky-200/10 text-[#6c829d]'
                          }`}
                        >
                          {DISPOSAL_LABEL[st]}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onViewTrajectory(selectedAlert.targetId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0ea5e9]/20 border border-sky-400/45 text-[11px] font-medium text-[#e0f2fe] hover:bg-[#0ea5e9]/30 transition-colors"
                  >
                    查看轨迹
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                {/* Risk Trend SVG Area Curve */}
                <div className="pt-2 border-t border-sky-200/12">
                  <div className="flex items-center justify-between text-[10px] mb-1.5">
                    <span className="text-[#cbd5e1] font-medium">风险趋势</span>
                    <span className="text-[#7f95b0]">近 30 分钟</span>
                  </div>
                  <RiskTrendChart values={activeTrend} risk={selectedAlert.risk} />
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'detail' && (
          <div className="space-y-3">
            {/* Search across all 32 air-ground targets */}
            <label className="relative block">
              <span className="sr-only">搜索机场空地目标</span>
              <Search className="w-3.5 h-3.5 text-[#7f95b0] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索航班 / 鸟群 / 车辆 / 人员..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded bg-slate-900/75 border border-sky-200/18 text-[11px] text-[#e6f1fc] placeholder:text-[#6f86a1] focus:outline-none focus:border-sky-400/60"
              />
            </label>

            {/* Focused Target Card */}
            <div className="p-2.5 rounded titanium-subpanel space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] text-[#7dd3fc]">{selectedTarget.callsign}</div>
                  <div className="text-[13px] font-semibold text-[#f1f6fc]">{selectedTarget.name}</div>
                </div>
                <span className="text-[10px] text-[#9bb1c9] whitespace-nowrap">
                  {CATEGORY_LABELS[selectedTarget.category]}
                </span>
              </div>
              <p className="text-[11px] text-[#a7bcd3] leading-relaxed">
                {selectedTarget.description}
              </p>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] pt-1 border-t border-sky-200/10">
                <div>
                  <dt className="text-[#7f95b0]">实时位置</dt>
                  <dd className="font-mono tabular-nums text-[#e6f1fc]">
                    {formatCoord(livePos.geo.lon, livePos.geo.lat)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7f95b0]">当前高度 / 速度</dt>
                  <dd className="font-mono tabular-nums text-[#e6f1fc]">
                    {Math.round(livePos.alt)}m · {Math.round(livePos.speedMps)}m/s
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7f95b0]">运行状态</dt>
                  <dd className="text-[#cfe3f8]">{selectedTarget.status}</dd>
                </div>
                <div>
                  <dt className="text-[#7f95b0]">数据属性</dt>
                  <dd className="text-[#fbbf24]">模拟演示数据</dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => onViewTrajectory(selectedTarget.id)}
                className="w-full py-1.5 rounded bg-[#0ea5e9]/20 border border-sky-400/45 text-[11px] font-medium text-[#e0f2fe] hover:bg-[#0ea5e9]/30 transition-colors"
              >
                三维镜头聚焦并显示轨迹
              </button>
            </div>

            {/* Target Selector List */}
            <div className="space-y-1">
              <div className="text-[10px] text-[#7f95b0]">
                全部目标清单 ({filteredTargets.length})
              </div>
              <div className="space-y-1 max-h-[260px] overflow-y-auto custom-scroll pr-1">
                {filteredTargets.map((t) => {
                  const sel = t.id === selectedTarget.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTarget(t.id)}
                      className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-left text-[11px] transition-colors ${
                        sel
                          ? 'bg-[#0ea5e9]/20 border border-sky-400/50 text-[#e0f2fe]'
                          : 'hover:bg-sky-200/5 border border-transparent text-[#c4d5e8]'
                      }`}
                    >
                      <span className="truncate pr-2">
                        <span className="font-mono text-[10px] text-[#7dd3fc] mr-1.5">
                          {t.callsign}
                        </span>
                        {t.name}
                      </span>
                      <span
                        className={`text-[9px] shrink-0 ${
                          t.risk === 'high'
                            ? 'text-[#f87171]'
                            : t.risk === 'medium'
                            ? 'text-[#fbbf24]'
                            : 'text-[#7f95b0]'
                        }`}
                      >
                        {RISK_LABELS[t.risk]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'trace' && (
          <div className="space-y-2">
            <div className="text-[11px] text-[#8aa4c2]">
              点击任一历史事件可跳转至对应回放时刻并定位三维目标。
            </div>
            {incidentLog.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onJumpToLog(entry)}
                className="w-full text-left p-2.5 rounded titanium-subpanel hover:border-sky-400/45 transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-mono tabular-nums text-[#7dd3fc]">{entry.timestamp}</span>
                  <span
                    className={`font-medium ${
                      entry.risk === 'high'
                        ? 'text-[#f87171]'
                        : entry.risk === 'medium'
                        ? 'text-[#fbbf24]'
                        : 'text-[#8aa4c2]'
                    }`}
                  >
                    {RISK_LABELS[entry.risk]}风险 · {DISPOSAL_LABEL[entry.stage]}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[#e6f1fc]">{entry.title}</div>
                <div className="text-[10px] text-[#8aa4c2] leading-snug">{entry.operatorNote}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};

const RiskTrendChart: React.FC<{ values: number[]; risk: 'high' | 'medium' | 'low' }> = ({
  values,
  risk,
}) => {
  const width = 260;
  const height = 74;
  const padX = 18;
  const padY = 10;
  const innerW = width - padX - 6;
  const innerH = height - padY * 2;

  const strokeColor = risk === 'high' ? '#ef4444' : risk === 'medium' ? '#f59e0b' : '#38bdf8';
  const points = values.map((v, i) => {
    const x = padX + (i / Math.max(values.length - 1, 1)) * innerW;
    const y = padY + (1 - Math.max(0, Math.min(100, v)) / 100) * innerH;
    return { x, y, v };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${height - padY} L${points[0].x.toFixed(1)},${height - padY} Z`;
  const peak = points.reduce((best, p) => (p.v > best.v ? p : best), points[0]);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[76px]" role="img" aria-label="近30分钟风险趋势折线图">
      <defs>
        <linearGradient id={`trend-grad-${risk}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((t, idx) => {
        const y = padY + t * innerH;
        const lbl = idx === 0 ? '高' : idx === 1 ? '中' : '低';
        return (
          <g key={lbl}>
            <line
              x1={padX}
              y1={y}
              x2={width - 6}
              y2={y}
              stroke="rgba(148,184,224,0.16)"
              strokeDasharray="3 3"
            />
            <text x="2" y={y + 3} fontSize="9" fill="#7f95b0">
              {lbl}
            </text>
          </g>
        );
      })}
      <path d={areaPath} fill={`url(#trend-grad-${risk})`} />
      <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2" strokeLinejoin="round" />
      <circle cx={peak.x} cy={peak.y} r="3.5" fill="#fef2f2" stroke={strokeColor} strokeWidth="2" />
    </svg>
  );
};
