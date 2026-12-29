/**
 * 空地剖面（跑道基准）：沿跑道中线的垂直切面，把空中与地面事件放进同一把尺子。
 * 横轴为里程，纵轴为场高（平方根刻度，兼顾地面与低空）。
 */
import { useEffect, useMemo, useState } from "react";
import { BASE_STATIONS, type AlertItem } from "../../data/mock";
import { INITIAL_DEVICES, INITIAL_TARGETS } from "../data/baoshanAirport";
import { APPROACH_LENGTH_M, APPROACH_SLOPE, HALF_RUNWAY, THRESHOLD_OFFSET_M, chainage, lateral, toDatum, zoneOf, type DatumPoint } from "../datum";
import { loadGround } from "../engine/terrain";
import { RISK_COLOR, schematicToGeo, sortByUrgency } from "../model";
import type { AirportTarget, LayerKey } from "../types";
import { ZPBS_ARP, enuToGeo, geoToEnu, interpolateWaypoints } from "../utils/geospatial";

const SPAN = 3600;
const TOP = 600;
const FLOOR = -30;
const PAD = { left: 44, right: 16, top: 34, bottom: 24 };
const rad = (ZPBS_ARP.runwayHeadingDeg * Math.PI) / 180;

const LAYER_OF: Record<string, LayerKey> = { vehicle: "vehicles", personnel: "personnel", bird: "birds", other: "facilities", aircraft: "aircraft", uav: "aircraft" };

/** 仅沿中线与两侧取 DEM，得到坝区剖面与山脊包络 */
function useTerrain() {
  const [profile, setProfile] = useState<{ along: number; centre: number; ridge: number }[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    loadGround()
      .then((ground) => {
        if (!alive) return;
        const at = (along: number, west: number) => {
          const g = enuToGeo({ east: along * Math.sin(rad) - west * Math.cos(rad), north: along * Math.cos(rad) + west * Math.sin(rad), up: 0 });
          return ground(g.lon, g.lat);
        };
        setProfile(
          Array.from({ length: 97 }, (_, i) => {
            const along = -SPAN + (i * SPAN) / 48;
            return { along, centre: at(along, 0), ridge: Math.max(...[-3000, -2200, -1500, -900, 900, 1500, 2200, 3000].map((w) => at(along, w))) };
          }),
        );
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  return { profile, failed };
}

interface Props {
  width: number;
  height: number;
  alerts: AlertItem[];
  selectedAlert: AlertItem | null;
  targetId: string;
  /** 当前焦点是目标还是告警 */
  focus: "alert" | "target";
  minute: number;
  layers: Record<LayerKey, boolean>;
  onAlert: (a: AlertItem) => void;
  onTarget: (id: string) => void;
  onStation: (code: string) => void;
  onDevice: (id: string) => void;
}

export function alertDatum(a: AlertItem): DatumPoint {
  const enu = geoToEnu({ ...schematicToGeo(a.pos), alt: 0 });
  return toDatum(enu.east, enu.north, a.altitude ?? 0);
}

export function targetDatum(t: AirportTarget, minute: number): DatumPoint {
  const s = interpolateWaypoints(t.waypoints, minute, t.headingDeg);
  return toDatum(s.east, s.north, Math.max(0, s.alt));
}

const press = (fn: () => void) => ({
  role: "button",
  tabIndex: 0,
  onClick: fn,
  onKeyDown: (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      fn();
    }
  },
});

export function AirspaceSection({ width, height, alerts, selectedAlert, targetId, focus, minute, layers, onAlert, onTarget, onStation, onDevice }: Props) {
  const { profile, failed } = useTerrain();
  const innerW = width - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const x = (along: number) => PAD.left + ((Math.max(-SPAN, Math.min(SPAN, along)) + SPAN) / (2 * SPAN)) * innerW;
  const root = (v: number) => Math.sign(v) * Math.sqrt(Math.abs(v));
  const y = (agl: number) => PAD.top + innerH - ((root(Math.max(FLOOR, Math.min(TOP, agl))) - root(FLOOR)) / (root(TOP) - root(FLOOR))) * innerH;
  const base = y(0);

  const terrain = useMemo(() => profile, [profile]);
  const line = (key: "centre" | "ridge") => terrain.map((p, i) => `${i ? "L" : "M"}${x(p.along).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");

  const open = alerts.filter((a) => !a.closed);
  const selTarget = INITIAL_TARGETS.find((t) => t.id === targetId);
  const readout =
    focus === "target" && selTarget
      ? { name: selTarget.callsign, at: targetDatum(selTarget, minute), color: selTarget.risk === "high" ? RISK_COLOR.high : selTarget.risk === "medium" ? RISK_COLOR.mid : "#dce7f2" }
      : selectedAlert
        ? { name: selectedAlert.title, at: alertDatum(selectedAlert), color: RISK_COLOR[selectedAlert.risk] }
        : null;

  return (
    <section className="ck-section-view" aria-label="空地剖面" style={{ width, height }}>
      <div className="ck-sv-head">
        <h2>空地剖面</h2>
        <span>跑道基准 · 纵轴场高 m</span>
        {readout && (
          <p role="status">
            <b style={{ color: readout.color }}>{readout.name}</b>
            <span>{chainage(readout.at.along)}</span>
            <span>侧距 {lateral(readout.at.west)}</span>
            <span>场高 {readout.at.agl < 1 ? "地面" : `${Math.round(readout.at.agl)} m`}</span>
            <em>{zoneOf(readout.at)}</em>
          </p>
        )}
        <small>{failed ? "地形 OFFLINE · 按平面显示" : "DEM 地形 PROVISIONAL · 进近面示意 · 目标 SIMULATED"}</small>
      </div>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 50, 150, 300, 600].map((h) => (
          <g key={h} className="ck-sv-grid">
            <line x1={PAD.left} x2={width - PAD.right} y1={y(h)} y2={y(h)} />
            <text x={PAD.left - 8} y={y(h) + 3.5} textAnchor="end">{h}</text>
          </g>
        ))}
        {terrain.length > 0 && (
          <g aria-hidden="true">
            <path className="ck-sv-ridge" d={line("ridge")} />
            <path className="ck-sv-land" d={`${line("centre")}L${x(SPAN)},${height - PAD.bottom}L${x(-SPAN)},${height - PAD.bottom}Z`} />
          </g>
        )}

        {layers.riskZones &&
          [-1, 1].map((dir) => {
            const s = dir * (HALF_RUNWAY + THRESHOLD_OFFSET_M);
            const end = s + dir * Math.min(APPROACH_LENGTH_M, SPAN - Math.abs(s));
            const d = Array.from({ length: 13 }, (_, i) => {
              const along = s + ((end - s) * i) / 12;
              return `${i ? "L" : "M"}${x(along)},${y(Math.abs(along - s) * APPROACH_SLOPE)}`;
            }).join("");
            return (
              <g key={dir} className="ck-sv-surface">
                <path d={d} />
                <text x={x(end) - dir * 4} y={y(Math.abs(end - s) * APPROACH_SLOPE) - 5} textAnchor={dir > 0 ? "end" : "start"}>进近面 2%</text>
              </g>
            );
          })}

        <line className="ck-sv-runway" x1={x(-HALF_RUNWAY)} x2={x(HALF_RUNWAY)} y1={base} y2={base} />
        {[-1, 1].map((d) => (
          <g key={d} className="ck-sv-end">
            <line x1={x(d * HALF_RUNWAY)} x2={x(d * HALF_RUNWAY)} y1={base - 6} y2={base + 6} />
            <text x={x(d * HALF_RUNWAY)} y={height - 8} textAnchor="middle">{d < 0 ? "01 端" : "19 端"}</text>
          </g>
        ))}
        {[-3000, -2000, -500, 500, 2000, 3000].map((a) => (
          <text key={a} className="ck-sv-k" x={x(a)} y={height - 8} textAnchor="middle">{chainage(a)}</text>
        ))}
        <text className="ck-sv-k" x={x(0)} y={height - 8} textAnchor="middle">← 南　　北 →</text>

        {layers.sensors && (
          <g>
            {INITIAL_DEVICES.filter((d) => d.type !== "weather").map((d, i) => {
              const at = toDatum(d.east, d.north);
              const yy = base + 5 + (i % 3) * 3.5;
              return (
                <g key={d.id} className={`ck-sv-cover ${d.status !== "online" ? "warn" : ""}`} {...press(() => onDevice(d.id))} aria-label={`${d.name}沿跑道覆盖范围`}>
                  <title>{`${d.code} 设计覆盖 ${d.coverageRadiusM} m（模拟台账，非实测）`}</title>
                  <line x1={x(at.along - d.coverageRadiusM)} x2={x(at.along + d.coverageRadiusM)} y1={yy} y2={yy} />
                </g>
              );
            })}
            {BASE_STATIONS.map((b) => {
              const e = geoToEnu({ ...schematicToGeo(b.pos), alt: 0 });
              const px = x(toDatum(e.east, e.north).along);
              return (
                <g key={b.code} className="ck-sv-station" {...press(() => onStation(b.code))} aria-label={b.name}>
                  <title>{`${b.name} ${b.code}`}</title>
                  <path d={`M${px},${base}V${y(22)}M${px - 4},${y(22)}H${px + 4}`} />
                </g>
              );
            })}
          </g>
        )}

        {INITIAL_TARGETS.filter((t) => t.category !== "other" && layers[LAYER_OF[t.category]]).map((t) => {
          const at = targetDatum(t, minute);
          const on = focus === "target" && t.id === targetId;
          const color = t.risk === "high" ? RISK_COLOR.high : t.risk === "medium" ? RISK_COLOR.mid : "#b9c8da";
          const px = x(at.along), py = y(at.agl);
          const air = at.agl > 6;
          const r = on ? 5 : t.risk === "low" ? 2.6 : 4;
          return (
            <g key={t.id} className={`ck-sv-target ${on ? "is-on" : ""}`} style={{ color }} {...press(() => onTarget(t.id))} aria-label={`${t.callsign} ${t.name}`}>
              <title>{`${t.callsign} · ${chainage(at.along)} · 侧距 ${lateral(at.west)} · 场高 ${Math.round(at.agl)} m`}</title>
              <circle cx={px} cy={py} r={9} className="hit" />
              {air && t.risk !== "low" && <line x1={px} x2={px} y1={py} y2={base} />}
              {t.category === "aircraft" ? (
                <path d={`M${px - 7},${py}L${px + 7},${py}M${px},${py - 3}L${px},${py + 3}M${px - 6},${py - 3}L${px - 6},${py}`} className="stroke" />
              ) : t.category === "vehicle" ? (
                <rect x={px - r} y={py - r * 0.8} width={r * 2} height={r * 1.6} />
              ) : (
                <circle cx={px} cy={py} r={r} />
              )}
              {on && <circle cx={px} cy={py} r={9} className="ring" />}
              {(on || t.risk === "high") && <text x={px + 9} y={py - 5}>{t.callsign}</text>}
            </g>
          );
        })}

        {layers.alerts &&
          sortByUrgency(open).reverse().map((a) => {
            const at = alertDatum(a);
            const on = focus === "alert" && selectedAlert?.id === a.id;
            const px = x(at.along), py = y(at.agl);
            const s = on ? 7 : 4.5;
            return (
              <g key={a.id} className={`ck-sv-alert ${on ? "is-on" : ""}`} style={{ color: RISK_COLOR[a.risk] }} {...press(() => onAlert(a))} aria-label={`告警 ${a.title} ${chainage(at.along)}`}>
                <title>{`${a.title} · ${a.status} · ${chainage(at.along)}`}</title>
                {on && <line x1={px} x2={px} y1={PAD.top} y2={height - PAD.bottom} />}
                <path
                  d={
                    a.risk === "high"
                      ? `M${px},${py - s}L${px + s},${py}L${px},${py + s}L${px - s},${py}Z`
                      : a.risk === "mid"
                        ? `M${px},${py - s}L${px + s},${py + s * 0.8}H${px - s}Z`
                        : `M${px - s / 2},${py - s}h${s}l${s / 2},${s}l${-s / 2},${s}h${-s}l${-s / 2},${-s}Z`
                  }
                />
              </g>
            );
          })}
      </svg>
    </section>
  );
}
