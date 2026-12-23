import React from 'react';
import { AppIcon } from '../../design-system/icons';
import { StatusTag } from '../../components/common/StatusTag';
import { ALERT_STATUS_FLOW, CATEGORY_META, DOMAIN_META, RISK_TONE, isAlertClosed } from '../../services/alertRules';
import type { AlertCategory, AlertDomain, AlertEvent, AlertStatus, ControlledZone, RiskLevel } from '../../types/domain';

export const RISK_COLOR: Record<RiskLevel, string> = { 高: '#C13A3A', 中: '#B97A16', 低: '#4C77A3' };

export const RiskBadge: React.FC<{ level: RiskLevel; adjusted?: boolean }> = ({ level, adjusted }) => (
  <span className="inline-flex items-center gap-1">
    <StatusTag label={`${level}风险`} tone={RISK_TONE[level]} icon={level === '高' ? 'alertTriangle' : level === '中' ? 'alertCircle' : 'info'} />
    {adjusted ? <span className="text-[11px] text-[#828B9B]">人工调整</span> : null}
  </span>
);

export const DomainChip: React.FC<{ domain: AlertDomain }> = ({ domain }) => (
  <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#E3E8F0] bg-[#F4F6FA] px-1.5 py-0.5 text-[11.5px] font-medium text-[#5A6578]">
    <AppIcon name={DOMAIN_META[domain].icon} size={14} />
    {DOMAIN_META[domain].short}
  </span>
);

export const CategoryIcon: React.FC<{ category: AlertCategory; size?: 'sm' | 'md' }> = ({ category, size = 'md' }) => (
  <span
    className={`grid shrink-0 place-items-center rounded-[6px] border border-[#E3E8F0] bg-white text-[#0F2A47] ${size === 'md' ? 'h-8 w-8' : 'h-6 w-6'}`}
    title={category}
  >
    <AppIcon name={CATEGORY_META[category].icon} size={size === 'md' ? 18 : 14} />
  </span>
);

/** 状态流程：待核实 → 已确认 → 处置中 → 待复核 → 已完成；误报/已排除作为核实阶段的分支结果 */
export const StatusFlow: React.FC<{ status: AlertStatus }> = ({ status }) => {
  const branch = status === '误报' || status === '已排除';
  const idx = branch ? 0 : ALERT_STATUS_FLOW.indexOf(status);
  return (
    <div>
      <ol className="flex items-center" aria-label="处置流程">
        {ALERT_STATUS_FLOW.map((s, i) => {
          const done = !branch && i < idx;
          const current = !branch && i === idx;
          const finished = status === '已完成' && i === idx;
          return (
            <li key={s} className="flex min-w-0 flex-1 items-center last:flex-none" aria-current={current ? 'step' : undefined}>
              <span className="flex flex-col items-center gap-1">
                <span
                  className={`grid h-[22px] w-[22px] place-items-center rounded-full border text-[11px] font-semibold tabular-nums transition-colors
                  ${finished ? 'border-[#1D7A5C] bg-[#1D7A5C] text-white' : done ? 'border-[#1A5FD0] bg-[#1A5FD0] text-white' : current ? 'border-[#1A5FD0] bg-white text-[#1A5FD0] ring-4 ring-[#1A5FD0]/12' : branch && i === 0 ? 'border-[#BEC7D6] bg-[#F4F6FA] text-[#828B9B]' : 'border-[#D5DCE8] bg-white text-[#A9B4C6]'}`}
                >
                  {done || finished ? <AppIcon name="check" size={14} strokeWidth={2.5} /> : i + 1}
                </span>
                <span className={`whitespace-nowrap text-[11.5px] ${current ? 'font-semibold text-[#141F33]' : done || finished ? 'text-[#5A6578]' : 'text-[#828B9B]'}`}>{s}</span>
              </span>
              {i < ALERT_STATUS_FLOW.length - 1 ? (
                <span aria-hidden className={`mx-1.5 mb-[18px] h-px flex-1 ${done ? 'bg-[#1A5FD0]' : 'bg-[#D5DCE8]'}`} />
              ) : null}
            </li>
          );
        })}
      </ol>
      {branch ? (
        <div className="mt-2 flex items-center gap-2 rounded-[5px] border border-[#E3E8F0] bg-[#F4F6FA] px-2.5 py-1.5 text-[12px] text-[#5A6578]">
          <AppIcon name="circleSlash" size={14} />
          核实阶段已判定为「{status}」，流程提前结束。
        </div>
      ) : null}
    </div>
  );
};

export const OpenIndicator: React.FC<{ alert: AlertEvent }> = ({ alert }) =>
  isAlertClosed(alert.status) ? null : (
    <span
      aria-hidden
      className="absolute bottom-0 left-0 top-0 w-[3px]"
      style={{ background: RISK_COLOR[alert.risk.level] }}
    />
  );

/**
 * 示意平面图上的位置/轨迹。
 * - 空中事件：绘制通感轨迹点（示意坐标）与运动方向；
 * - 地面事件：目前接口仅提供「区域级」定位，高亮区域，不伪造精确坐标。
 */
export const TrackMap: React.FC<{ zones: ControlledZone[]; alert: AlertEvent }> = ({ zones, alert }) => {
  const track = alert.airspace?.track ?? [];
  const zone = zones.find((z) => z.id === alert.zoneId);
  const color = RISK_COLOR[alert.risk.level];
  const last = track[track.length - 1];
  const prev = track[track.length - 2];
  const angle = last && prev ? (Math.atan2(last.y - prev.y, last.x - prev.x) * 180) / Math.PI : 0;
  return (
    <div className="overflow-hidden rounded-[10px] border border-[#E3E8F0] bg-[#ECEFF2]">
      <svg viewBox="0 0 1000 520" role="img" aria-label={`${alert.alertNo} 位置示意图`} className="block h-auto w-full">
        <defs>
          <pattern id="trk-grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path d="M50 0H0V50" fill="none" stroke="#DDE2E8" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="1000" height="520" fill="url(#trk-grid)" />
        {zones.map((z) => (
          <g key={z.id}>
            <rect
              x={z.schematicRect.x}
              y={z.schematicRect.y}
              width={z.schematicRect.w}
              height={z.schematicRect.h}
              rx="4"
              fill={z.id === alert.zoneId ? `${color}1F` : '#FFFFFF'}
              stroke={z.id === alert.zoneId ? color : '#C9CED6'}
              strokeWidth={z.id === alert.zoneId ? 2 : 1}
              strokeDasharray={z.id === alert.zoneId ? undefined : '4 4'}
            />
            <text x={z.schematicRect.x + 8} y={z.schematicRect.y + 18} fontSize="14" fill={z.id === alert.zoneId ? '#141F33' : '#828B9B'} fontWeight={z.id === alert.zoneId ? 600 : 400}>
              {z.code}
            </text>
          </g>
        ))}
        {track.length > 1 ? (
          <>
            <polyline points={track.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeDasharray="7 5" strokeLinecap="round" />
            {track.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={i === track.length - 1 ? 0 : 4} fill="#fff" stroke={color} strokeWidth="2" />
            ))}
            {last ? (
              <g transform={`translate(${last.x} ${last.y}) rotate(${angle})`}>
                <circle r="11" fill={color} opacity="0.18" />
                <path d="M-8 -7 L10 0 L-8 7 L-4 0 Z" fill={color} />
              </g>
            ) : null}
          </>
        ) : null}
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E8F0] bg-white px-3 py-1.5 text-[11.5px] text-[#828B9B]">
        <span>
          示意平面图（非 GIS 测绘）{zone ? ` · 高亮：${zone.name}` : ''}
        </span>
        <span>
          {track.length > 1
            ? `轨迹点 ${track.length} 个 · 箭头为当前位置与运动方向`
            : '地面事件当前仅提供区域级定位，精确坐标待接口提供'}
        </span>
      </div>
    </div>
  );
};

export const DemoNotice: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-[4px] border border-[#EBD3A3] bg-[#FAF1DF] px-1.5 py-0.5 text-[11.5px] font-medium text-[#8E5B0B] ${className}`}
    title="当前告警数据为演示数据，非真实监测结果"
  >
    <AppIcon name="info" size={14} />
    演示数据
  </span>
);
