/* 模拟定位轨迹（SIMULATED）：按业务对象确定性生成，仅用于演示回放，不代表实测。 */
import { RUNWAY_ENDS } from "../cockpit/data/baoshanSurvey";
import { schematicToGeo } from "../cockpit/model";
import type { AlertItem } from "../data/mock";
import type { LL, Shape } from "../components/GeoMap";

export const ZONES = {
  跑道禁区: [[99.16939, 25.06338], [99.17094, 25.06304], [99.16581, 25.04074], [99.16426, 25.04108]] as LL[],
  缓冲区: [[99.16862, 25.06355], [99.17171, 25.06287], [99.16658, 25.04057], [99.16349, 25.04125]] as LL[],
};
export const zoneShapes: Shape[] = [
  { kind: "area", pts: ZONES["缓冲区"], color: "#e8a03a", fill: 0.08 },
  { kind: "area", pts: ZONES["跑道禁区"], color: "#d9534f", fill: 0.1 },
];

export interface TrackPoint { time: string; lon: number; lat: number; speed: number; heading: number; alt?: number; gap?: boolean }
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const M_LAT = 1 / 110750, M_LON = 1 / 100900;
const clock = (base: string, sec: number) => new Date(Date.parse(base.replace(" ", "T").slice(0, 19).padEnd(19, ":00") + "Z") + sec * 1000).toISOString().slice(0, 19).replace("T", " ");

export function alertTrack(a: AlertItem): TrackPoint[] {
  const h = hash(a.id);
  const g = schematicToGeo(a.pos);
  const dir = (h % 360) * (Math.PI / 180);
  return Array.from({ length: 41 }, (_, i) => {
    const d = (i - 16) * 9; // 第 16 点为触发点
    const wob = Math.sin(i / 4 + (h % 7)) * 14;
    return {
      time: clock(a.time, (i - 16) * 5),
      lon: g.lon + (Math.cos(dir) * d - Math.sin(dir) * wob) * M_LON,
      lat: g.lat + (Math.sin(dir) * d + Math.cos(dir) * wob) * M_LAT,
      speed: +(a.kind === "air" ? 7 + ((i + h) % 5) : 1.4 + ((i + h) % 4) * 0.3).toFixed(1),
      heading: Math.round((90 - (dir * 180) / Math.PI + 360) % 360),
      alt: a.kind === "air" ? Math.round((a.altitude ?? 80) + Math.sin(i / 5) * 8) : undefined,
      gap: i > 27 && i < 31 && h % 2 === 0,
    };
  });
}

/** 作业轨迹：沿跑道在进入与退出（或当前）时刻之间往返 */
export function jobTrack(key: string, from: string, to: string): TrackPoint[] {
  const h = hash(key);
  const [n, s] = RUNWAY_ENDS as LL[];
  const off = ((h % 5) - 2) * 6;
  const span = Math.max(60, (Date.parse(to + ":00Z") - Date.parse(from + ":00Z")) / 1000);
  return Array.from({ length: 41 }, (_, i) => {
    const k = 0.15 + 0.7 * Math.sin((i / 40) * Math.PI) * (0.6 + (h % 4) * 0.1);
    return {
      time: clock(from, Math.round((span * i) / 40)),
      lon: s[0] + (n[0] - s[0]) * k + off * M_LON * (i < 20 ? 1 : -1),
      lat: s[1] + (n[1] - s[1]) * k,
      speed: +(3 + ((i + h) % 6) * 0.7).toFixed(1),
      heading: i < 20 ? 12 : 192,
    };
  });
}
