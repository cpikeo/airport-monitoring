import type { RiskLevel, Station, Zone } from '../data/types';

export interface MapObject {
  id: string; kind: 'person' | 'vehicle' | 'drone' | 'bird' | 'unknown' | 'fod';
  label: string; x: number; y: number; risk?: RiskLevel | null;
}
export interface MapLayers { zones: boolean; stations: boolean; people: boolean; vehicles: boolean; airspace: boolean }
export const ALL_LAYERS: MapLayers = { zones: true, stations: true, people: true, vehicles: true, airspace: true };

const PAL = {
  light: { bg: '#f4f7fb', grid: '#e6ebf2', ground: '#eaeff6', asphalt: '#c9d2df', mark: '#ffffff', text: '#43516a', zoneText: '#43516a', building: '#d9e0ea', stroke: '#b5c0d0' },
  dark: { bg: '#071426', grid: '#0f2240', ground: '#0a1b34', asphalt: '#1a2d4a', mark: '#4a6288', text: '#9db1cf', zoneText: '#8fa6c9', building: '#12284a', stroke: '#2a4268' },
};
const ZONE_C = { 一级禁区: '#c4372f', 二级管控区: '#b2700d', 三级工作区: '#2457b8' } as const;
const RISK_C: Record<RiskLevel, string> = { 高: '#e5483f', 中: '#e19a1f', 低: '#2aa37a' };

export function AirportMap({
  zones, stations, objects, zoneRisk = {}, selectedId, onSelect, dark, layers = ALL_LAYERS, highlightZone, compact, showLabels = true, sweep,
}: {
  zones: Zone[]; stations: Station[]; objects: MapObject[]; zoneRisk?: Record<string, RiskLevel>;
  selectedId?: string | null; onSelect?: (id: string) => void; dark?: boolean; layers?: MapLayers; highlightZone?: string | null; compact?: boolean; showLabels?: boolean; sweep?: boolean;
}) {
  const P = dark ? PAL.dark : PAL.light;
  const vis = (o: MapObject) => (o.kind === 'person' ? layers.people : o.kind === 'vehicle' ? layers.vehicles : layers.airspace);
  return (
    <svg viewBox="0 0 1000 520" className="h-full w-full select-none" role="img" aria-label="机场飞行区示意平面图" preserveAspectRatio="xMidYMid meet">
      <defs>
        <pattern id={`grid-${dark ? 'd' : 'l'}`} width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke={P.grid} strokeWidth="1" /></pattern>
        <radialGradient id="cov" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#3b73e0" stopOpacity={dark ? 0.28 : 0.16} /><stop offset="1" stopColor="#3b73e0" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1000" height="520" fill={P.bg} />
      <rect width="1000" height="520" fill={`url(#grid-${dark ? 'd' : 'l'})`} />
      <rect x="30" y="50" width="940" height="440" rx="18" fill={P.ground} stroke={P.stroke} strokeDasharray="4 6" strokeWidth="1" opacity={0.9} />

      {/* 5G-A 覆盖 */}
      {layers.stations && stations.map((s) => <circle key={`c${s.id}`} cx={s.pos.x} cy={s.pos.y} r={150} fill="url(#cov)" />)}

      {/* 跑道 */}
      <rect x="90" y="134" width="800" height="44" rx="3" fill={P.asphalt} />
      <line x1="110" y1="156" x2="870" y2="156" stroke={P.mark} strokeWidth="2" strokeDasharray="18 14" opacity={0.85} />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={`a${i}`} x="96" y={138 + i * 7} width="14" height="3.5" fill={P.mark} opacity={0.8} />)}
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={`b${i}`} x="870" y={138 + i * 7} width="14" height="3.5" fill={P.mark} opacity={0.8} />)}
      <text x="124" y="158" fontSize="12" fill={P.mark} fontWeight="700" opacity={0.9}>01</text>
      <text x="846" y="158" fontSize="12" fill={P.mark} fontWeight="700" opacity={0.9}>19</text>
      {/* 滑行道 + 联络道 */}
      <rect x="160" y="258" width="660" height="26" rx="3" fill={P.asphalt} />
      {[200, 480, 780].map((x) => <rect key={x} x={x - 9} y="178" width="18" height="80" fill={P.asphalt} />)}
      <line x1="170" y1="271" x2="810" y2="271" stroke="#e5b92e" strokeWidth="1.4" strokeDasharray="10 8" opacity={0.8} />
      {/* 机坪 / 航站楼 / 道口 */}
      <rect x="240" y="345" width="480" height="86" rx="4" fill={P.asphalt} opacity={0.75} />
      {[290, 380, 470, 560, 650].map((x) => <rect key={x} x={x} y="410" width="28" height="3" fill={P.mark} opacity={0.6} />)}
      <rect x="300" y="448" width="360" height="34" rx="6" fill={P.building} stroke={P.stroke} />
      <text x="480" y="469" textAnchor="middle" fontSize="12" fill={P.text}>航站楼</text>
      <path d="M820 284 V345" stroke={P.asphalt} strokeWidth="14" />
      <rect x="750" y="345" width="140" height="86" rx="4" fill={P.building} opacity={0.7} />

      {/* 管控区域 */}
      {layers.zones && zones.map((z) => {
        const col = ZONE_C[z.level];
        const risk = zoneRisk[z.id];
        const hl = highlightZone === z.id;
        return (
          <g key={z.id}>
            <rect x={z.rect.x} y={z.rect.y} width={z.rect.w} height={z.rect.h} rx="6" fill={col} fillOpacity={hl ? 0.26 : risk === '高' ? 0.18 : 0.09} stroke={col} strokeOpacity={hl ? 1 : 0.55} strokeWidth={hl ? 2.2 : 1.2} strokeDasharray={hl ? undefined : '6 5'} />
            {showLabels && <text x={z.rect.x + 8} y={z.rect.y + 15} fontSize={compact ? 12 : 11} fill={P.zoneText} fontWeight="600">{z.code}</text>}
            {risk && (
              <g transform={`translate(${z.rect.x + z.rect.w - 14} ${z.rect.y + 14})`}>
                <circle r="9" fill={RISK_C[risk]} opacity={0.2}><animate attributeName="r" values="6;16" dur="2s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.5;0" dur="2s" repeatCount="indefinite" /></circle>
                <circle r="5" fill={RISK_C[risk]} />
              </g>
            )}
          </g>
        );
      })}

      {/* 基站 */}
      {layers.stations && stations.map((s) => (
        <g key={s.id} transform={`translate(${s.pos.x} ${s.pos.y})`}>
          <path d="M0 -9 L8 6 H-8 Z" fill={s.online ? '#3b73e0' : '#a3adbd'} stroke={dark ? '#071426' : '#fff'} strokeWidth="1.5" />
          {showLabels && !compact && <text y="20" textAnchor="middle" fontSize="10" fill={P.text}>{s.code.replace('5GA-', '')}</text>}
        </g>
      ))}

      {sweep && <g transform="translate(500 260)" opacity="0.5"><g style={{ transformOrigin: '0 0', animation: 'sweep 7s linear infinite' }}><path d="M0 0 L420 -36 A420 420 0 0 1 420 36 Z" fill="#3b73e0" opacity="0.12" /></g></g>}

      {/* 目标 */}
      {objects.filter(vis).map((o) => {
        const sel = selectedId === o.id;
        const col = o.risk ? RISK_C[o.risk] : o.kind === 'person' ? '#3b73e0' : o.kind === 'vehicle' ? '#16a37a' : '#e19a1f';
        return (
          <g key={o.id} transform={`translate(${o.x} ${o.y})`} onClick={() => onSelect?.(o.id)} style={{ cursor: onSelect ? 'pointer' : 'default' }}>
            {(sel || o.risk === '高') && <circle r="10" fill={col} opacity="0.35"><animate attributeName="r" values="8;22" dur="1.8s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.5;0" dur="1.8s" repeatCount="indefinite" /></circle>}
            {o.kind === 'vehicle' ? <rect x="-6" y="-4.5" width="12" height="9" rx="2" fill={col} stroke={dark ? '#071426' : '#fff'} strokeWidth="1.5" />
              : o.kind === 'drone' || o.kind === 'unknown' ? <path d="M0 -8 L7 0 L0 8 L-7 0 Z" fill={col} stroke={dark ? '#071426' : '#fff'} strokeWidth="1.5" />
              : o.kind === 'bird' ? <path d="M-8 2 Q-4 -6 0 0 Q4 -6 8 2 Q4 -2 0 4 Q-4 -2 -8 2Z" fill={col} />
              : o.kind === 'fod' ? <rect x="-4" y="-4" width="8" height="8" transform="rotate(45)" fill={col} />
              : <circle r="5.5" fill={col} stroke={dark ? '#071426' : '#fff'} strokeWidth="1.5" />}
            {sel && <circle r="13" fill="none" stroke={col} strokeWidth="1.5" />}
            {(sel || (showLabels && !compact && o.risk)) && <text y="-14" textAnchor="middle" fontSize="11" fontWeight="600" fill={dark ? '#e6efff' : '#0e1a2e'} stroke={dark ? '#071426' : '#fff'} strokeWidth="3" paintOrder="stroke">{o.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}
