/**
 * CoordinateService — pure, dependency-free geodesy.
 *
 * Interchange coordinates are WGS84 lon/lat (degrees). Engineering computations use ECEF / local ENU.
 * GCJ-02 is an ADAPTER ONLY (for Chinese map-service tiles) and must never feed engineering calculations.
 * CGCS2000 is treated as WGS84 (see CGCS2000_NOTE) — an explicit, documented approximation.
 */

export const WGS84 = { a: 6378137, f: 1 / 298.257223563 } as const;
const E2 = WGS84.f * (2 - WGS84.f);
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export const CGCS2000_NOTE =
  "CGCS2000 uses a=6378137, 1/f=298.257222101 (≈0.1 mm difference on the surface vs WGS84). Reference-frame epoch differences (ITRF97 vs WGS84 realisation) are at the cm–dm level and are NOT modelled; treated as identical for visualisation only. PROVISIONAL.";

export type Vec3 = [number, number, number];

/** How an altitude value must be interpreted. Never mix references without converting. */
export type AltitudeRef = "AGL" | "AMSL" | "ELLIPSOIDAL" | "LOCAL";

export interface GeoPoint {
  lon: number;
  lat: number;
  /** metres, see altRef */
  alt: number;
  altRef: AltitudeRef;
}

/* --------------------------- geodetic <-> ECEF --------------------------- */

export function geodeticToEcef(lonDeg: number, latDeg: number, h: number): Vec3 {
  const lon = lonDeg * D2R, lat = latDeg * D2R;
  const s = Math.sin(lat), c = Math.cos(lat);
  const N = WGS84.a / Math.sqrt(1 - E2 * s * s);
  return [(N + h) * c * Math.cos(lon), (N + h) * c * Math.sin(lon), (N * (1 - E2) + h) * s];
}

export function ecefToGeodetic(x: number, y: number, z: number): { lon: number; lat: number; h: number } {
  const lon = Math.atan2(y, x);
  const p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - E2));
  let h = 0;
  for (let i = 0; i < 8; i++) {
    const s = Math.sin(lat);
    const N = WGS84.a / Math.sqrt(1 - E2 * s * s);
    h = p / Math.cos(lat) - N;
    lat = Math.atan2(z, p * (1 - (E2 * N) / (N + h)));
  }
  return { lon: lon * R2D, lat: lat * R2D, h };
}

/* ------------------------------ local ENU ------------------------------ */

export interface EnuFrame {
  lon0: number;
  lat0: number;
  h0: number;
  ecef0: Vec3;
}

export function makeEnuFrame(lon0: number, lat0: number, h0 = 0): EnuFrame {
  return { lon0, lat0, h0, ecef0: geodeticToEcef(lon0, lat0, h0) };
}

export function toEnu(f: EnuFrame, lon: number, lat: number, h = f.h0): Vec3 {
  const [x, y, z] = geodeticToEcef(lon, lat, h);
  const dx = x - f.ecef0[0], dy = y - f.ecef0[1], dz = z - f.ecef0[2];
  const l = f.lon0 * D2R, p = f.lat0 * D2R;
  const sl = Math.sin(l), cl = Math.cos(l), sp = Math.sin(p), cp = Math.cos(p);
  return [
    -sl * dx + cl * dy,
    -sp * cl * dx - sp * sl * dy + cp * dz,
    cp * cl * dx + cp * sl * dy + sp * dz,
  ];
}

export function fromEnu(f: EnuFrame, e: number, n: number, u: number): { lon: number; lat: number; h: number } {
  const l = f.lon0 * D2R, p = f.lat0 * D2R;
  const sl = Math.sin(l), cl = Math.cos(l), sp = Math.sin(p), cp = Math.cos(p);
  const dx = -sl * e - sp * cl * n + cp * cl * u;
  const dy = cl * e - sp * sl * n + cp * sl * u;
  const dz = cp * n + sp * u;
  return ecefToGeodetic(f.ecef0[0] + dx, f.ecef0[1] + dy, f.ecef0[2] + dz);
}

/* ------------------------- Transverse Mercator (UTM) ------------------------- */

/** Krüger-series transverse Mercator on WGS84. Used for projected-metre checks (UTM zone 47N covers Baoshan). */
const n1 = WGS84.f / (2 - WGS84.f);
const A_HAT = (WGS84.a / (1 + n1)) * (1 + n1 ** 2 / 4 + n1 ** 4 / 64);
const ALPHA = [
  n1 / 2 - (2 / 3) * n1 ** 2 + (5 / 16) * n1 ** 3,
  (13 / 48) * n1 ** 2 - (3 / 5) * n1 ** 3,
  (61 / 240) * n1 ** 3,
];
const BETA = [
  n1 / 2 - (2 / 3) * n1 ** 2 + (37 / 96) * n1 ** 3,
  n1 ** 2 / 48 + n1 ** 3 / 15,
  (17 / 480) * n1 ** 3,
];

export const utmZone = (lonDeg: number) => Math.floor((lonDeg + 180) / 6) + 1;

export function utmForward(lonDeg: number, latDeg: number, zone = utmZone(lonDeg), k0 = 0.9996) {
  const lon0 = (zone * 6 - 183) * D2R;
  const lat = latDeg * D2R;
  const dl = lonDeg * D2R - lon0;
  const e = Math.sqrt(E2);
  const t = Math.sinh(Math.atanh(Math.sin(lat)) - e * Math.atanh(e * Math.sin(lat)));
  const xi = Math.atan2(t, Math.cos(dl));
  const eta = Math.asinh(Math.sin(dl) / Math.hypot(t, Math.cos(dl)));
  let E = eta, N = xi;
  for (let j = 1; j <= 3; j++) {
    E += ALPHA[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
    N += ALPHA[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
  }
  return { zone, easting: 500000 + k0 * A_HAT * E, northing: (latDeg < 0 ? 10000000 : 0) + k0 * A_HAT * N };
}

export function utmInverse(easting: number, northing: number, zone: number, south = false, k0 = 0.9996) {
  const lon0 = (zone * 6 - 183) * D2R;
  const xi = (northing - (south ? 10000000 : 0)) / (k0 * A_HAT);
  const eta = (easting - 500000) / (k0 * A_HAT);
  let xi2 = xi, eta2 = eta;
  for (let j = 1; j <= 3; j++) {
    xi2 -= BETA[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    eta2 -= BETA[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const chi = Math.asin(Math.sin(xi2) / Math.cosh(eta2));
  const e = Math.sqrt(E2);
  let lat = chi;
  for (let i = 0; i < 6; i++) {
    lat = Math.asin(Math.tanh(Math.atanh(Math.sin(chi)) + e * Math.atanh(e * Math.sin(lat))));
  }
  const lon = lon0 + Math.atan2(Math.sinh(eta2), Math.cos(xi2));
  return { lon: lon * R2D, lat: lat * R2D };
}

/* --------------------------------- GCJ-02 --------------------------------- */
/** Map-service adapter only. Algorithm is the widely published obfuscation transform; accuracy of the inverse ≈ 1e-7°. */

const GCJ_A = 6378245.0;
const GCJ_EE = 0.00669342162296594323;

export const outOfChina = (lon: number, lat: number) => lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271;

function tLat(x: number, y: number) {
  let r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  r += ((20 * Math.sin(y * Math.PI) + 40 * Math.sin((y / 3) * Math.PI)) * 2) / 3;
  r += ((160 * Math.sin((y / 12) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30)) * 2) / 3;
  return r;
}
function tLon(x: number, y: number) {
  let r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  r += ((20 * Math.sin(x * Math.PI) + 40 * Math.sin((x / 3) * Math.PI)) * 2) / 3;
  r += ((150 * Math.sin((x / 12) * Math.PI) + 300 * Math.sin((x / 30) * Math.PI)) * 2) / 3;
  return r;
}

export function wgs84ToGcj02(lon: number, lat: number): [number, number] {
  if (outOfChina(lon, lat)) return [lon, lat];
  const dLat0 = tLat(lon - 105, lat - 35), dLon0 = tLon(lon - 105, lat - 35);
  const rad = lat * D2R;
  let magic = Math.sin(rad);
  magic = 1 - GCJ_EE * magic * magic;
  const sq = Math.sqrt(magic);
  const dLat = (dLat0 * 180) / (((GCJ_A * (1 - GCJ_EE)) / (magic * sq)) * Math.PI);
  const dLon = (dLon0 * 180) / ((GCJ_A / sq) * Math.cos(rad) * Math.PI);
  return [lon + dLon, lat + dLat];
}

export function gcj02ToWgs84(lon: number, lat: number): [number, number] {
  if (outOfChina(lon, lat)) return [lon, lat];
  let x = lon, y = lat;
  for (let i = 0; i < 12; i++) {
    const [gx, gy] = wgs84ToGcj02(x, y);
    x += lon - gx;
    y += lat - gy;
  }
  return [x, y];
}

/* ------------------------------ small helpers ------------------------------ */

/** Horizontal distance on the local tangent plane (m). Valid for the airport scale (< ~30 km). */
export function enuDistance(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Great-circle (haversine) distance in metres — independent of the ENU implementation, used for cross-checks. */
export function haversine(lon1: number, lat1: number, lon2: number, lat2: number) {
  const dLat = (lat2 - lat1) * D2R, dLon = (lon2 - lon1) * D2R;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * D2R) * Math.cos(lat2 * D2R) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(a));
}

/** Compass bearing (deg, clockwise from north) of an ENU vector. */
export const bearingOf = (e: number, n: number) => ((Math.atan2(e, n) * R2D) % 360 + 360) % 360;

/**
 * Convert an altitude to AMSL. AGL needs the ground AMSL at that point; ELLIPSOIDAL needs a geoid undulation.
 * No geoid model is bundled — callers that pass ELLIPSOIDAL without `geoidUndulation` get null (never a guess).
 */
export function toAmsl(
  alt: number,
  ref: AltitudeRef,
  ctx: { groundAmsl?: number; geoidUndulation?: number; localDatumAmsl?: number },
): number | null {
  switch (ref) {
    case "AMSL": return alt;
    case "AGL": return ctx.groundAmsl === undefined ? null : ctx.groundAmsl + alt;
    case "ELLIPSOIDAL": return ctx.geoidUndulation === undefined ? null : alt - ctx.geoidUndulation;
    case "LOCAL": return ctx.localDatumAmsl === undefined ? null : ctx.localDatumAmsl + alt;
  }
}
