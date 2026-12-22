/**
 * 坐标参考系与转换。所有函数均为纯函数，可独立测试。
 *
 * 约定：
 * - WGS84 / CGCS2000：本平台将两者视为同一水平基准。二者椭球参数差异约 0.1 mm，
 *   框架实现差异在厘米级，远小于本项目所有数据源的精度，故不做转换，但保留 CRS 标记以便追溯。
 * - GCJ-02（高德/国测局加密）：仅在对接高德瓦片/POI 时使用；本项目 Cesium 渲染统一使用 WGS84，
 *   绝不将 GCJ-02 瓦片叠加在 WGS84 数据上。
 * - EPSG:3857：Web 墨卡托，仅用于瓦片索引与距离计算校验。
 * - LOCAL_ENU：以机场基准点为原点的东-北-天局部切平面坐标（米），通过精确 ECEF 旋转与 WGS84 互转。
 */
export type CRS = "WGS84" | "CGCS2000" | "GCJ02" | "EPSG:3857" | "LOCAL_ENU" | "ZONE_RELATIVE";

const A = 6378137.0;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const RAD = Math.PI / 180;

export interface LonLat {
  lon: number;
  lat: number;
}
export interface GeoAnchor extends LonLat {
  h?: number;
}

export function geodeticToEcef(lon: number, lat: number, h = 0): [number, number, number] {
  const φ = lat * RAD;
  const λ = lon * RAD;
  const s = Math.sin(φ);
  const N = A / Math.sqrt(1 - E2 * s * s);
  return [(N + h) * Math.cos(φ) * Math.cos(λ), (N + h) * Math.cos(φ) * Math.sin(λ), (N * (1 - E2) + h) * s];
}

export function ecefToGeodetic(x: number, y: number, z: number): { lon: number; lat: number; h: number } {
  const p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - E2));
  let h = 0;
  for (let i = 0; i < 8; i++) {
    const s = Math.sin(lat);
    const N = A / Math.sqrt(1 - E2 * s * s);
    h = p / Math.cos(lat) - N;
    lat = Math.atan2(z, p * (1 - (E2 * N) / (N + h)));
  }
  return { lon: Math.atan2(y, x) / RAD, lat: lat / RAD, h };
}

/** 局部东-北-天（米）→ WGS84 */
export function enuToLonLat(anchor: GeoAnchor, e: number, n: number, u = 0): { lon: number; lat: number; h: number } {
  const φ = anchor.lat * RAD;
  const λ = anchor.lon * RAD;
  const [x0, y0, z0] = geodeticToEcef(anchor.lon, anchor.lat, anchor.h ?? 0);
  const sφ = Math.sin(φ), cφ = Math.cos(φ), sλ = Math.sin(λ), cλ = Math.cos(λ);
  const x = x0 - sλ * e - sφ * cλ * n + cφ * cλ * u;
  const y = y0 + cλ * e - sφ * sλ * n + cφ * sλ * u;
  const z = z0 + cφ * n + sφ * u;
  return ecefToGeodetic(x, y, z);
}

/** WGS84 → 局部东-北-天（米） */
export function lonLatToEnu(anchor: GeoAnchor, lon: number, lat: number, h = 0): { e: number; n: number; u: number } {
  const φ = anchor.lat * RAD;
  const λ = anchor.lon * RAD;
  const [x0, y0, z0] = geodeticToEcef(anchor.lon, anchor.lat, anchor.h ?? 0);
  const [x, y, z] = geodeticToEcef(lon, lat, h);
  const dx = x - x0, dy = y - y0, dz = z - z0;
  const sφ = Math.sin(φ), cφ = Math.cos(φ), sλ = Math.sin(λ), cλ = Math.cos(λ);
  return {
    e: -sλ * dx + cλ * dy,
    n: -sφ * cλ * dx - sφ * sλ * dy + cφ * dz,
    u: cφ * cλ * dx + cφ * sλ * dy + sφ * dz,
  };
}

/** Web 墨卡托（EPSG:3857） */
export function lonLatToWebMercator(lon: number, lat: number): { x: number; y: number } {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  return { x: (A * lon * Math.PI) / 180, y: A * Math.log(Math.tan(Math.PI / 4 + (clamped * RAD) / 2)) };
}
export function webMercatorToLonLat(x: number, y: number): LonLat {
  return { lon: (x / A) / RAD, lat: (2 * Math.atan(Math.exp(y / A)) - Math.PI / 2) / RAD };
}

/** 大圆距离（米），用于校验 */
export function haversineM(a: LonLat, b: LonLat): number {
  const dφ = (b.lat - a.lat) * RAD;
  const dλ = (b.lon - a.lon) * RAD;
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dλ / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}

/** 真方位角（度，自正北顺时针），a → b */
export function bearingDeg(a: LonLat, b: LonLat): number {
  const φ1 = a.lat * RAD, φ2 = b.lat * RAD, dλ = (b.lon - a.lon) * RAD;
  const y = Math.sin(dλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  return ((Math.atan2(y, x) / RAD) + 360) % 360;
}

// ---- GCJ-02（国测局）：Krasovsky 椭球 + 公开的非线性偏移算法 ----
const GCJ_A = 6378245.0;
const GCJ_EE = 0.00669342162296594323;

export function outOfChina(lon: number, lat: number): boolean {
  return lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271;
}
function tLat(x: number, y: number): number {
  let r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  r += ((20 * Math.sin(y * Math.PI) + 40 * Math.sin((y / 3) * Math.PI)) * 2) / 3;
  r += ((160 * Math.sin((y / 12) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30)) * 2) / 3;
  return r;
}
function tLon(x: number, y: number): number {
  let r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  r += ((20 * Math.sin(x * Math.PI) + 40 * Math.sin((x / 3) * Math.PI)) * 2) / 3;
  r += ((150 * Math.sin((x / 12) * Math.PI) + 300 * Math.sin((x / 30) * Math.PI)) * 2) / 3;
  return r;
}
export function wgs84ToGcj02(lon: number, lat: number): LonLat {
  if (outOfChina(lon, lat)) return { lon, lat };
  let dLat = tLat(lon - 105, lat - 35);
  let dLon = tLon(lon - 105, lat - 35);
  const rad = lat * RAD;
  let magic = Math.sin(rad);
  magic = 1 - GCJ_EE * magic * magic;
  const sq = Math.sqrt(magic);
  dLat = (dLat * 180) / (((GCJ_A * (1 - GCJ_EE)) / (magic * sq)) * Math.PI);
  dLon = (dLon * 180) / ((GCJ_A / sq) * Math.cos(rad) * Math.PI);
  return { lon: lon + dLon, lat: lat + dLat };
}
/** 迭代反解（精度 < 0.1 m），失败时抛错而不是返回未经验证的坐标 */
export function gcj02ToWgs84(lon: number, lat: number): LonLat {
  if (outOfChina(lon, lat)) return { lon, lat };
  let w = { lon, lat };
  for (let i = 0; i < 30; i++) {
    const g = wgs84ToGcj02(w.lon, w.lat);
    const dLon = g.lon - lon;
    const dLat = g.lat - lat;
    w = { lon: w.lon - dLon, lat: w.lat - dLat };
    if (Math.abs(dLon) < 1e-9 && Math.abs(dLat) < 1e-9) return w;
  }
  throw new Error("GCJ-02 → WGS84 迭代未收敛");
}

/** 平面旋转：局部 (along, across) → (e, n)。bearing 为 along 轴的真方位角；across 轴取 along 左侧（逆时针 90°）。 */
export function alongAcrossToEn(along: number, across: number, bearing: number): { e: number; n: number } {
  const b = bearing * RAD;
  const ae = Math.sin(b), an = Math.cos(b);
  const le = -Math.cos(b), ln = Math.sin(b);
  return { e: along * ae + across * le, n: along * an + across * ln };
}
