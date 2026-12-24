"use client";

import { BASE_STATIONS, type AlertItem, type Risk } from "../data/mock";

const COLOR: Record<Risk, string> = { high: "#a8382d", mid: "#c08a2b", low: "#3d74c4" };

export interface MapRunwayState {
  runway?: "idle" | "busy";
  taxiway?: "idle" | "busy";
}

/** Schematic airfield (not GIS). Pure SVG, muted palette. */
export function AirfieldMap({
  alerts,
  selected,
  onSelect,
  runwayState,
}: {
  alerts: AlertItem[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  runwayState?: MapRunwayState;
}) {
  const busy = runwayState?.runway === "busy";
  return (
    <svg viewBox="0 0 800 420" className="h-full w-full select-none" preserveAspectRatio="xMidYMid meet" role="img" aria-label="机场平面示意图">
      <defs>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e7e5df" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="800" height="420" fill="#f4f3ef" />
      <rect width="800" height="420" fill="url(#grid)" />

      {/* Low-altitude control zone */}
      <rect x="40" y="30" width="720" height="250" rx="12" fill="rgba(47,107,196,0.035)" stroke="#8fa3c0" strokeDasharray="6 5" />
      <text x="54" y="50" fontSize="11" fill="#6d82a1">低空管控区</text>

      {/* Clearance protection zone */}
      <rect x="70" y="140" width="660" height="130" rx="6" fill="rgba(192,138,43,0.05)" stroke="#bda772" strokeDasharray="6 5" />
      <text x="82" y="157" fontSize="11" fill="#9a8450">净空保护区</text>

      {/* North fence */}
      <line x1="60" y1="44" x2="740" y2="44" stroke="#8b94a3" strokeWidth="2" strokeDasharray="1 4" strokeLinecap="round" />
      <text x="612" y="38" fontSize="10" fill="#8b94a3">北侧围界</text>

      {/* Connectors */}
      {[140, 200, 400, 600].map((x, i) => (
        <g key={x}>
          <rect x={x - 4} y="222" width="8" height="44" fill="#aeb5c1" />
          <text x={x + 8} y="250" fontSize="9" fill="#7b8494">B{i + 1}</text>
        </g>
      ))}
      <rect x="596" y="276" width="8" height="24" fill="#aeb5c1" />

      {/* Taxiway A */}
      <rect x="90" y="266" width="620" height="10" fill="#aeb5c1" />
      <text x="96" y="294" fontSize="10" fill="#7b8494">滑行道 A</text>

      {/* Runway */}
      <rect x="90" y="190" width="620" height="32" rx="2" fill={busy ? "#4a5a74" : "#586377"} />
      <line x1="130" y1="206" x2="670" y2="206" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.5" strokeDasharray="14 10" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x="94" y={194 + i * 7.5} width="14" height="3" fill="#fff" fillOpacity="0.7" />
          <rect x="692" y={194 + i * 7.5} width="14" height="3" fill="#fff" fillOpacity="0.7" />
        </g>
      ))}
      <text x="114" y="210" fontSize="10" fill="#fff" fillOpacity="0.9" fontWeight="600">01</text>
      <text x="670" y="210" fontSize="10" fill="#fff" fillOpacity="0.9" fontWeight="600">19</text>
      <text x="340" y="184" fontSize="10" fill="#7b8494">跑道 01 / 19</text>

      {/* Apron + terminal */}
      <rect x="500" y="300" width="240" height="84" rx="3" fill="#e6e4dd" stroke="#cdc9bf" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <line key={i} x1={520 + i * 38} y1="318" x2={520 + i * 38} y2="342" stroke="#c4c0b5" />
      ))}
      <text x="512" y="372" fontSize="10" fill="#7b8494">机坪</text>
      <rect x="500" y="388" width="240" height="18" rx="2" fill="#c7cbd3" />
      <text x="580" y="401" fontSize="9" fill="#5b6472">航站楼</text>

      {/* Base stations */}
      {BASE_STATIONS.map((b) => (
        <g key={b.code}>
          <circle cx={b.pos[0]} cy={b.pos[1]} r="105" fill="rgba(31,91,181,0.045)" stroke="rgba(31,91,181,0.2)" strokeWidth="1" />
          <rect x={b.pos[0] - 5} y={b.pos[1] - 5} width="10" height="10" rx="2" fill="#0b1f3a" />
          <text x={b.pos[0] + 9} y={b.pos[1] + 4} fontSize="10" fill="#0b1f3a" fontWeight="500">{b.code.slice(4)}</text>
        </g>
      ))}

      {/* Alerts */}
      {alerts.map((a) => {
        const [x, y] = a.pos;
        const col = COLOR[a.risk];
        const sel = selected === a.id;
        const hot = a.risk === "high";
        return (
          <g key={a.id} className="cursor-pointer" onClick={() => onSelect?.(a.id)}>
            <title>{`${a.title} · ${a.area}`}</title>
            {hot && <circle cx={x} cy={y} r="6" fill={col} fillOpacity="0.5" className="pulse-ring" />}
            {sel && <circle cx={x} cy={y} r="12" fill="none" stroke="#0b1f3a" strokeWidth="1.5" />}
            <circle cx={x} cy={y} r="6.5" fill={col} stroke="#fff" strokeWidth="2" />
            {sel && (
              <g>
                <rect x={x - 46} y={y - 36} width="92" height="20" rx="3" fill="#0b1f3a" />
                <text x={x} y={y - 22} textAnchor="middle" fontSize="11" fill="#fff">{a.title}</text>
              </g>
            )}
          </g>
        );
      })}

      <text x="12" y="410" fontSize="10" fill="#a0a8b5">示意图 · 未接入 GIS</text>
    </svg>
  );
}
