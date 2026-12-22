/**
 * 保山云瑞机场（ZPBS）空间基准与几何。
 *
 * 数据分级（务必在界面中保持一致的措辞）：
 *  - PUBLIC_REFERENCE：公开地图可核验的参考数据（OSM 跑道/滑行道/机坪/航站楼轮廓；Wikipedia/Wikidata 机场参考点）。
 *    精度未经机场确认，众包描绘，不是测绘成果。
 *  - SIMULATED：本平台为演示而放置的对象（管控区域边界、基站/人员/车辆位置、塔台/机库/航站楼 3D 模型）。
 *    不得声称与真实设施位置精确对齐。
 *
 * 机场正式 GIS / CAD / 测绘 / 控制点缺失：详见 README「空间数据真实性与阻塞项」。
 */
import { OSM_ZPBS, type LonLat as Pt } from "./data/zpbs-osm.ts";
import { alongAcrossToEn, bearingDeg, enuToLonLat, lonLatToEnu, type CRS, type GeoAnchor } from "../geo/coords.ts";

export type SpatialQuality = "PUBLIC_REFERENCE" | "SIMULATED";

/** 统一空间记录：可追溯原始坐标、参考系、转换方法、来源、精度 */
export interface SpatialRecord {
  lon: number;
  lat: number;
  /** 高度策略：贴地（DEM 可用时贴 DEM，否则贴椭球面）；未使用设施测绘高程 */
  heightRef: "CLAMP_TO_GROUND";
  originalCrs: CRS;
  original: unknown;
  targetCrs: "WGS84";
  method: string;
  source: string;
  quality: SpatialQuality;
  accuracy: string;
  /** 定位粒度：point=点位；zone=仅区域级；none=无定位 */
  precision: "point" | "zone";
  updatedAt: string | null;
}

/** 机场参考点（ARP）：Wikipedia / Wikidata Q986556，25°03′12″N 99°10′06″E。精度≈百米级，未经机场确认。 */
export const ARP = { lon: 99.16833, lat: 25.05333 } as const;
export const AIRPORT = {
  icao: "ZPBS",
  iata: "BSD",
  name: "保山云瑞机场",
  /** 机场标高 1662 m AMSL（Wikipedia）。仅作说明，不参与渲染高程 */
  elevationM: 1662,
  runway: { designator: "01/19", lengthM: 2400, widthM: 45 },
} as const;

const rw = OSM_ZPBS.runway.line;
const south = rw[0];
const north = rw[rw.length - 1];
/** 跑道轴线真方位（01 端→19 端，自正北顺时针）。由 OSM 跑道两端点计算，约 12°。 */
export const RUNWAY_BEARING = bearingDeg({ lon: south[0], lat: south[1] }, { lon: north[0], lat: north[1] });
/** 局部工程坐标系原点：OSM 跑道两端点中点 */
export const FRAME_ORIGIN: GeoAnchor = { lon: (south[0] + north[0]) / 2, lat: (south[1] + north[1]) / 2, h: 0 };
const RWY_LEN = Math.hypot(
  lonLatToEnu(FRAME_ORIGIN, north[0], north[1]).e - lonLatToEnu(FRAME_ORIGIN, south[0], south[1]).e,
  lonLatToEnu(FRAME_ORIGIN, north[0], north[1]).n - lonLatToEnu(FRAME_ORIGIN, south[0], south[1]).n,
);

export function toAlongAcross(p: Pt): { along: number; across: number } {
  const { e, n } = lonLatToEnu(FRAME_ORIGIN, p[0], p[1]);
  const b = (RUNWAY_BEARING * Math.PI) / 180;
  return { along: e * Math.sin(b) + n * Math.cos(b), across: -e * Math.cos(b) + n * Math.sin(b) };
}
export function fromAlongAcross(along: number, across: number): Pt {
  const { e, n } = alongAcrossToEn(along, across, RUNWAY_BEARING);
  const w = enuToLonLat(FRAME_ORIGIN, e, n, 0);
  return [w.lon, w.lat];
}

function rectPoly(a0: number, a1: number, c0: number, c1: number): Pt[] {
  return [fromAlongAcross(a0, c0), fromAlongAcross(a1, c0), fromAlongAcross(a1, c1), fromAlongAcross(a0, c1)];
}

/** 折线两侧各 halfW 米缓冲（顶点法线平均，适用于缓弯滑行道） */
export function bufferPolyline(line: Pt[], halfW: number): Pt[] {
  const aa = line.map(toAlongAcross);
  const left: Pt[] = [];
  const right: Pt[] = [];
  aa.forEach((p, i) => {
    const a = aa[Math.max(0, i - 1)];
    const b = aa[Math.min(aa.length - 1, i + 1)];
    const dx = b.along - a.along, dy = b.across - a.across;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    left.push(fromAlongAcross(p.along + nx * halfW, p.across + ny * halfW));
    right.push(fromAlongAcross(p.along - nx * halfW, p.across - ny * halfW));
  });
  return [...left, ...right.reverse()];
}

export interface ZoneGeometry {
  id: string;
  polygon: Pt[];
  quality: SpatialQuality;
  basis: string;
  /** 在区域内取点 (u,v∈[0,1])：u 沿主轴，v 沿横轴 */
  sample: (u: number, v: number) => Pt;
  centroid: Pt;
}

const clamp01 = (x: number) => Math.max(0.08, Math.min(0.92, x));

function bboxZone(id: string, polygon: Pt[], quality: SpatialQuality, basis: string): ZoneGeometry {
  const aa = polygon.map(toAlongAcross);
  const a0 = Math.min(...aa.map((p) => p.along)), a1 = Math.max(...aa.map((p) => p.along));
  const c0 = Math.min(...aa.map((p) => p.across)), c1 = Math.max(...aa.map((p) => p.across));
  const sample = (u: number, v: number) => fromAlongAcross(a0 + clamp01(u) * (a1 - a0), c0 + clamp01(v) * (c1 - c0));
  return { id, polygon, quality, basis, sample, centroid: sample(0.5, 0.5) };
}

function polylineZone(id: string, line: Pt[], halfW: number, quality: SpatialQuality, basis: string): ZoneGeometry {
  const aa = line.map(toAlongAcross);
  const seg: number[] = [0];
  for (let i = 1; i < aa.length; i++) seg.push(seg[i - 1] + Math.hypot(aa[i].along - aa[i - 1].along, aa[i].across - aa[i - 1].across));
  const total = seg[seg.length - 1] || 1;
  const sample = (u: number, v: number) => {
    const d = clamp01(u) * total;
    let i = 1;
    while (i < seg.length - 1 && seg[i] < d) i++;
    const t = (d - seg[i - 1]) / Math.max(1e-6, seg[i] - seg[i - 1]);
    const al = aa[i - 1].along + t * (aa[i].along - aa[i - 1].along);
    const ac = aa[i - 1].across + t * (aa[i].across - aa[i - 1].across);
    const dx = aa[i].along - aa[i - 1].along, dy = aa[i].across - aa[i - 1].across;
    const len = Math.hypot(dx, dy) || 1;
    const off = (clamp01(v) - 0.5) * 2 * halfW * 0.8;
    return fromAlongAcross(al - (dy / len) * off, ac + (dx / len) * off);
  };
  return { id, polygon: bufferPolyline(line, halfW), quality, basis, sample, centroid: sample(0.5, 0.5) };
}

const HALF = RWY_LEN / 2;
export const ZONE_GEOMETRY: Record<string, ZoneGeometry> = {
  "zone-rwy01": bboxZone("zone-rwy01", rectPoly(-HALF, 0, -75, 75), "SIMULATED",
    "模拟管控边界：以 OSM 跑道轴线与端点为基准，取 01 端至跑道中点、两侧各 75 m 的升降带近似；真实管控边界待机场提供。"),
  "zone-rwy19": bboxZone("zone-rwy19", rectPoly(0, HALF, -75, 75), "SIMULATED",
    "模拟管控边界：以 OSM 跑道轴线与端点为基准，取跑道中点至 19 端、两侧各 75 m 的升降带近似；真实管控边界待机场提供。"),
  "zone-twy-a": polylineZone("zone-twy-a", OSM_ZPBS.parallelTaxiway.line as unknown as Pt[], 35, "SIMULATED",
    "模拟管控边界：OSM 平行滑行道中心线（way 950012250）两侧各 35 m 缓冲；真实边界待机场提供。"),
  "zone-apron-n": bboxZone("zone-apron-n", OSM_ZPBS.apron.ring as unknown as Pt[], "PUBLIC_REFERENCE",
    "OSM 机坪轮廓（way 142693963）；管控范围是否等同于该轮廓待机场确认。"),
  "zone-south-gate": bboxZone("zone-south-gate", rectPoly(-HALF - 210, -HALF - 90, 160, 260), "SIMULATED",
    "模拟位置：公开地图无道口资料，按跑道南端外侧近似放置，仅用于演示联动。"),
};

export function zoneGeometry(id: string): ZoneGeometry | null {
  return ZONE_GEOMETRY[id] ?? null;
}

export interface Facility {
  id: string;
  name: string;
  kind: "terminal" | "tower" | "hangar";
  lon: number;
  lat: number;
  /** 模型纵轴与跑道平行：heading = 方位 − 90°（模型 +X 为长轴，Cesium 约定 +X = 东） */
  headingDeg: number;
  model: string;
  quality: "SIMULATED";
  basis: string;
}

function centroid(ring: Pt[]): Pt {
  const pts = ring.slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] ? -1 : undefined);
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}
const termC = centroid(OSM_ZPBS.terminal.ring as unknown as Pt[]);
const termAA = toAlongAcross(termC);
const apronC = ZONE_GEOMETRY["zone-apron-n"].centroid;
const apronAA = toAlongAcross(apronC);
const fac = (id: string, name: string, kind: Facility["kind"], p: Pt, model: string, basis: string): Facility => ({
  id, name, kind, lon: p[0], lat: p[1], headingDeg: RUNWAY_BEARING - 90, model, quality: "SIMULATED", basis,
});

export const FACILITIES: Facility[] = [
  fac("facility:terminal", "航站楼（模拟体量）", "terminal", termC, "/models/terminal.glb",
    "位置取 OSM 航站楼轮廓（way 564039899）质心；3D 体量为 Sculta 生成的示意模型（96×30×11 m），与真实建筑外形、高度无对应关系。"),
  fac("facility:tower", "空管塔台（模拟）", "tower", fromAlongAcross(termAA.along + 110, termAA.across - 45), "/models/tower.glb",
    "公开地图无塔台点位：按航站楼东北侧近似放置，仅示意。"),
  fac("facility:hangar", "机库（模拟）", "hangar", fromAlongAcross(apronAA.along - 130, apronAA.across + 70), "/models/hangar.glb",
    "公开地图无机库点位：按机坪南侧近似放置，仅示意。"),
];

export const AIRPORT_REFERENCE_LAYERS = {
  runway: { ...OSM_ZPBS.runway, widthM: AIRPORT.runway.widthM },
  taxiway: OSM_ZPBS.parallelTaxiway,
  apron: OSM_ZPBS.apron,
  terminal: OSM_ZPBS.terminal,
  boundary: OSM_ZPBS.aerodromeBoundary,
  attribution: OSM_ZPBS.attribution,
};
