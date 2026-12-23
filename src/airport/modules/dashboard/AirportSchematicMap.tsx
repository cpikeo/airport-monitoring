import React, { useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { SCHEMATIC_NOTICE_TEXT } from '../../design-system/tokens';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { isAlertClosed } from '../../services/alertRules';
import { StatusTag, mapStatusToTone } from '../../components/common/StatusTag';

interface SelectedPinInfo {
  kind: 'badge' | 'terminal' | 'station';
  id: string;
  title: string;
  subtitle: string;
  status: string;
  zoneName: string;
  extra: string;
}

export const AirportSchematicMap: React.FC = () => {
  const {
    state,
    getPersonnelName,
    getZoneName,
    setActiveRoute,
    jumpToEntity,
  } = useAirportStore();

  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedPin, setSelectedPin] = useState<SelectedPinInfo | null>(null);

  const onlineBadges = state.badges.filter((b) => b.schematicPos && b.issueStatus === '已发放');
  const onlineTerminals = state.terminals.filter((t) => t.schematicPos && t.vehicleId);

  const hasZoneAlert = (zoneId: string) =>
    state.alerts.some(
      (a) => a.zoneId === zoneId && !isAlertClosed(a.status)
    );

  const getZoneRiskSeverity = (zoneId: string) => {
    const zoneAlerts = state.alerts.filter(
      (a) => a.zoneId === zoneId && !isAlertClosed(a.status)
    );
    if (zoneAlerts.some((a) => a.risk.level === '高')) return '严重';
    if (zoneAlerts.some((a) => a.risk.level === '中')) return '预警';
    if (zoneAlerts.some((a) => a.risk.level === '低')) return '提示';
    return '正常';
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col rounded-[10px] border border-[#E3E8F0] bg-[#ECEFF2] overflow-hidden">
      {/* Explicit Schematic Disclosure Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 shrink-0 bg-white/90 border-b border-[#E3E8F0] text-[12px]">
        <div className="flex items-center gap-2 text-[#141F33] font-medium">
          <AppIcon name="runwayRadar" size={14} className="text-[#1A5FD0]" />
          <span>{SCHEMATIC_NOTICE_TEXT}</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#5A6578]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1D7A5C] inline-block" /> 正常目标
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B97A16] inline-block" /> 预警
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C13A3A] inline-block" /> 告警
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#1A5FD0] inline-block" /> 5G-A 基站
          </span>
        </div>
      </div>

      {/* Interactive SVG Airfield Schematic */}
      <div
        className="relative w-full flex-1 min-h-0 aspect-[1000/490] xl:aspect-auto"
        style={{
          backgroundImage:
            'linear-gradient(#DDE1E6 1px, transparent 1px), linear-gradient(90deg, #DDE1E6 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          backgroundPosition: 'center center',
        }}
      >
        <svg
          viewBox="40 70 920 410"
          className="w-full h-full block"
          role="img"
          aria-label="保山机场跑道与滑行道防侵入示意平面图"
        >
          {/* Subtle Airfield Grid Background */}
          <defs>
            <pattern id="airfieldGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#DDE1E6"
                strokeWidth="0.75"
              />
            </pattern>
          </defs>
          

          {/* Runway Spine (01 - 19) Schematic Strip */}
          <rect
            x="90"
            y="128"
            width="800"
            height="56"
            rx="4"
            fill="#3B4859"
            stroke="#0F2A47"
            strokeWidth="1.5"
          />
          <line
            x1="120"
            y1="156"
            x2="860"
            y2="156"
            stroke="#E2E8F0"
            strokeWidth="2"
            strokeDasharray="16 12"
          />
          <text x="106" y="161" fill="#FFFFFF" fontSize="13" fontWeight="700" fontFamily="monospace">
            01
          </text>
          <text x="860" y="161" fill="#FFFFFF" fontSize="13" fontWeight="700" fontFamily="monospace">
            19
          </text>

          {/* Taxiway Connectors */}
          <path
            d="M 220 184 L 220 255 M 490 184 L 490 255 M 760 184 L 760 255"
            stroke="#475569"
            strokeWidth="18"
          />
          <rect x="160" y="254" width="660" height="34" rx="4" fill="#475569" />
          <line
            x1="180"
            y1="271"
            x2="800"
            y2="271"
            stroke="#FBBF24"
            strokeWidth="1.5"
            strokeDasharray="10 8"
          />

          {/* Apron & Gate Connector */}
          <path d="M 380 288 L 380 350 M 610 288 L 610 350" stroke="#64748B" strokeWidth="16" />

          {/* Controlled Zone Interactive Overlays */}
          {state.zones.map((zone) => {
            const { x, y, w, h } = zone.schematicRect;
            const sev = getZoneRiskSeverity(zone.id);
            const active = selectedZoneId === zone.id;
            const strokeColor =
              sev === '严重'
                ? '#C13A3A'
                : sev === '预警'
                  ? '#B97A16'
                  : sev === '提示'
                    ? '#4C77A3'
                    : '#1D7A5C';
            const fillColor =
              sev === '严重'
                ? 'rgba(209,75,75,0.13)'
                : sev === '预警'
                  ? 'rgba(198,141,50,0.12)'
                  : 'rgba(56,103,201,0.06)';

            return (
              <g
                key={zone.id}
                onClick={() => setSelectedZoneId(active ? null : zone.id)}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx="6"
                  fill={fillColor}
                  stroke={active ? '#1A5FD0' : strokeColor}
                  strokeWidth={active ? 2.5 : 1.5}
                  strokeDasharray={sev === '正常' ? '5 4' : undefined}
                />
                <g transform={`translate(${x + 8}, ${y - 24})`}>
                  <rect
                    width={158}
                    height={22}
                    rx="5"
                    fill="#141F33"
                    fillOpacity="0.88"
                  />
                  <circle
                    cx="12"
                    cy="11"
                    r="4"
                    fill={hasZoneAlert(zone.id) ? strokeColor : '#1D7A5C'}
                  />
                  <text
                    x="22"
                    y="15"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {zone.name} · {sev}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 5G-A Base Stations */}
          {state.baseStations.map((bs) => (
            <g
              key={bs.id}
              transform={`translate(${bs.schematicPos.x}, ${bs.schematicPos.y})`}
              className="cursor-pointer"
              onClick={() =>
                setSelectedPin({
                  kind: 'station',
                  id: bs.id,
                  title: `${bs.name} (${bs.code})`,
                  subtitle: `覆盖率 ${bs.signalCoverage}% · 模拟时延 ${bs.latencyMs}ms`,
                  status: bs.online ? '在线' : '离线',
                  zoneName: getZoneName(bs.zoneId),
                  extra: `当前接入终端/工牌 ${bs.connectedCount} 台`,
                })
              }
            >
              <rect
                x="-9"
                y="-9"
                width="18"
                height="18"
                rx="4"
                fill="#1A5FD0"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <text
                x="0"
                y="4"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="9"
                fontWeight="700"
              >
                5G
              </text>
            </g>
          ))}

          {/* Live Tracked Badges (Personnel) */}
          {onlineBadges.map((badge) => {
            if (!badge.schematicPos) return null;
            const holderName = getPersonnelName(badge.holderId);
            const hasDanger = state.alerts.some(
              (a) => a.ground?.deviceId === badge.id && !isAlertClosed(a.status) && a.risk.level === '高'
            );
            const color = hasDanger
              ? '#C13A3A'
              : badge.onlineStatus === '异常'
                ? '#B97A16'
                : '#1D7A5C';

            return (
              <g
                key={badge.id}
                transform={`translate(${badge.schematicPos.x}, ${badge.schematicPos.y})`}
                className="cursor-pointer"
                onClick={() =>
                  setSelectedPin({
                    kind: 'badge',
                    id: badge.id,
                    title: `工牌 ${badge.code} · ${holderName}`,
                    subtitle: `电量 ${badge.battery}% · 信号 ${badge.signalDbm} dBm`,
                    status: hasDanger ? '严重' : badge.onlineStatus,
                    zoneName: getZoneName(badge.zoneId),
                    extra: `最近上报：${badge.lastReportAt}（${badge.dataSource}）`,
                  })
                }
              >
                <circle cx="0" cy="0" r="11" fill={color} fillOpacity="0.22" />
                <circle cx="0" cy="0" r="6.5" fill={color} stroke="#FFFFFF" strokeWidth="2" />
                <text
                  x="10"
                  y="4"
                  fill="#141F33"
                  fontSize="11"
                  fontWeight="600"
                  style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: '3px' }}
                >
                  {holderName} ({badge.code})
                </text>
              </g>
            );
          })}

          {/* Live Tracked Terminals (Vehicles) */}
          {onlineTerminals.map((trm) => {
            if (!trm.schematicPos) return null;
            const veh = state.vehicles.find((v) => v.id === trm.vehicleId);
            const hasWarn = state.alerts.some(
              (a) => a.ground?.deviceId === trm.id && !isAlertClosed(a.status)
            );
            const color = hasWarn ? '#B97A16' : '#1A5FD0';

            return (
              <g
                key={trm.id}
                transform={`translate(${trm.schematicPos.x}, ${trm.schematicPos.y})`}
                className="cursor-pointer"
                onClick={() =>
                  setSelectedPin({
                    kind: 'terminal',
                    id: trm.id,
                    title: `${veh?.plateNumber || trm.code} · ${veh?.vehicleType || '保障车辆'}`,
                    subtitle: `终端 ${trm.code} · 信号 ${trm.signalQuality} (${trm.rssiDbm} dBm)`,
                    status: hasWarn ? '预警' : trm.onlineStatus,
                    zoneName: getZoneName(trm.zoneId),
                    extra: `定位置信度：${trm.positioningConfidence}`,
                  })
                }
              >
                <rect
                  x="-8"
                  y="-8"
                  width="16"
                  height="16"
                  rx="4"
                  fill={color}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x="12"
                  y="4"
                  fill="#141F33"
                  fontSize="11"
                  fontWeight="600"
                  style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: '3px' }}
                >
                  {veh?.plateNumber || trm.code}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Selected Entity Inspection Floating Card */}
        {selectedPin ? (
          <div className="absolute bottom-3 left-3 z-10 w-[310px] max-w-[calc(100%-24px)] rounded-[10px] border border-[#E3E8F0] bg-white p-3 shadow-[0_8px_24px_-4px_rgba(16,24,40,0.14)]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <StatusTag label={selectedPin.status} tone={mapStatusToTone(selectedPin.status)} />
                  <span className="text-[13px] font-semibold text-[#141F33] truncate">
                    {selectedPin.title}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#5A6578]">{selectedPin.subtitle}</p>
                <p className="mt-0.5 text-[11px] text-[#828B9B]">
                  区域：{selectedPin.zoneName} · {selectedPin.extra}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPin(null)}
                aria-label="关闭目标定位卡"
                className="p-1 rounded text-[#828B9B] hover:bg-[#F4F6FA]"
              >
                <AppIcon name="close" size={14} />
              </button>
            </div>
            <div className="mt-2.5 pt-2 border-t border-[#EBEFF5] flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (selectedPin.kind === 'badge') {
                    jumpToEntity('badges', selectedPin.id);
                  } else if (selectedPin.kind === 'terminal') {
                    jumpToEntity('terminals', selectedPin.id);
                  } else {
                    setActiveRoute('runway-access');
                  }
                }}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1A5FD0] hover:underline"
              >
                <span>前往关联台账详情</span>
                <AppIcon name="arrowRight" size={14} />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
