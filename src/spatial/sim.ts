/**
 * Deterministic spatial world (MockDataAdapter).
 *
 * Pure functions of (business records, geo data, seed, time). No Math.random, no Date.now:
 *   buildWorld(...)            → actors (closed-form trajectories)
 *   snapshotAt(world, t)       → every object's state AT time t   (live and replay use the same function)
 *   trackOf(world, id, t0, t1) → TrackPoint[]
 *
 * Everything produced here is data_mode = SIMULATED. Business identity (alert ids, plates, persons,
 * runway records) comes from the real business database; positions are simulated along routes taken from
 * OpenStreetMap geometry (PROVISIONAL) or from the schematic→geo registration (see src/geo/airport.ts).
 */
import { FRAME, FWD, RUNWAY, runwayToEnu, schematicToEnu } from "../geo/airport.ts";
import { fromEnu, toEnu } from "../geo/coords.ts";
import type {
  BusinessRef, DataMode, Freshness, ObjectType, Risk, SensorObject, Snapshot, SpatialObject, Track, TrackPoint,
} from "./types.ts";

export const WORLD_SEED = 20261223;
/** Assumed configured sensing radius of a 5G-A base station. NOT measured; replace with device parameters. */
export const ASSUMED_COVERAGE_M = 1200;
/** Business timestamps in the legacy DB carry no zone; they are airport local time (UTC+8). */
export const parseLocal = (s: string) => (/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s) ? Date.parse(s.replace(" ", "T") + "+08:00") : NaN);
export const isoOf = (ms: number) => new Date(ms).toISOString();

/* ---------------- business inputs (structural, so tests need no app imports) ---------------- */
export interface AlertLike { id: string; title: string; kind: string; type: string; target: string; area: string; altitude?: number; time: string; sourceCode: string; risk: "high" | "mid" | "low"; status: string; closed: boolean; pos: [number, number] }
export interface VehicleLike { plate: string; kind: string; driver: string; terminal: string; status: string; speed: number; zone: string }
export interface TerminalLike { sn: string; status: string; lastReport: string; signal: number }
export interface RunwayLike { id: string; subject: string; subjectType: string; enter: string; leave: string; authNo: string; status: string }
export interface PersonLike { id: string; name: string }
export interface StationLike { code: string; name: string; pos: [number, number]; status: string }
export interface BusinessInput {
  alerts: AlertLike[]; vehicles: VehicleLike[]; terminals: TerminalLike[]; runway: RunwayLike[]; persons: PersonLike[]; stations: StationLike[];
}
export interface GeoCollection {
  features: { properties: { kind: string; osm_id: number }; geometry: { type: string; coordinates: unknown } }[];
}

/* ---------------------------------- helpers ---------------------------------- */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** deterministic uniform [0,1) from (key, salt) */
export function rnd(key: string, salt = 0): number {
  let a = (hash32(key) + Math.imul(salt + 1, 0x9e3779b9) + WORLD_SEED) | 0;
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}
type XY = [number, number];

/* ----------------------------------- routes ----------------------------------- */
export interface Route { id: string; name: string; pts: XY[]; cum: number[]; length: number; closed: boolean; osm_id: number | null }
function mkRoute(id: string, name: string, pts: XY[], closed: boolean, osm_id: number | null): Route {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { id, name, pts, cum, length: cum[cum.length - 1], closed, osm_id };
}
export function routePoint(r: Route, s: number): { e: number; n: number } {
  const L = r.length;
  const d = Math.min(Math.max(s, 0), L);
  let i = 1;
  while (i < r.cum.length - 1 && r.cum[i] < d) i++;
  const seg = r.cum[i] - r.cum[i - 1] || 1;
  const u = (d - r.cum[i - 1]) / seg;
  return { e: r.pts[i - 1][0] + (r.pts[i][0] - r.pts[i - 1][0]) * u, n: r.pts[i - 1][1] + (r.pts[i][1] - r.pts[i - 1][1]) * u };
}
/** distance along route traveled after `dist` metres, ping-pong for open routes, wrap for closed */
export const routeS = (r: Route, dist: number) => {
  const L = r.length;
  if (r.closed) return ((dist % L) + L) % L;
  const m = ((dist % (2 * L)) + 2 * L) % (2 * L);
  return m < L ? m : 2 * L - m;
};
export function nearestOnRoute(r: Route, e: number, n: number): { s: number; d: number } {
  let best = { s: 0, d: Infinity };
  for (let i = 1; i < r.pts.length; i++) {
    const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i];
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
    const u = Math.min(1, Math.max(0, ((e - x0) * dx + (n - y0) * dy) / l2));
    const d = Math.hypot(e - (x0 + dx * u), n - (y0 + dy * u));
    if (d < best.d) best = { s: r.cum[i - 1] + Math.sqrt(l2) * u, d };
  }
  return best;
}

/** OSM ways chosen for airside vehicle routes (see docs/GEO_DATA_READINESS.md). */
export const ROUTE_OSM = { taxiA: 950012250, perimeter: 973525657, service1: 973525663, service2: 973525650 } as const;

export function buildRoutes(geo: GeoCollection): Record<string, Route> {
  const toXY = (c: number[]): XY => { const p = toEnu(FRAME, c[0], c[1]); return [p[0], p[1]]; };
  const line = (osm: number) => {
    const f = geo.features.find((x) => x.properties.osm_id === osm && x.geometry.type === "LineString");
    if (!f) throw new Error(`route way ${osm} missing from geo data`);
    return (f.geometry.coordinates as number[][]).map(toXY);
  };
  const apron = geo.features.find((f) => f.properties.kind === "apron")!;
  const apronRing = (apron.geometry.coordinates as number[][][])[0].map(toXY).slice(0, -1);
  const per = line(ROUTE_OSM.perimeter);
  const closedPer = Math.hypot(per[0][0] - per.at(-1)![0], per[0][1] - per.at(-1)![1]) < 60;
  return {
    runway: mkRoute("runway", "跑道 01/19 中线", [[RUNWAY.start[0], RUNWAY.start[1]], [RUNWAY.end[0], RUNWAY.end[1]]], false, 24223570),
    taxiA: mkRoute("taxiA", "平行滑行道（OSM 950012250）", line(ROUTE_OSM.taxiA), false, ROUTE_OSM.taxiA),
    perimeter: mkRoute("perimeter", "围界巡逻道（OSM 973525657）", per, closedPer, ROUTE_OSM.perimeter),
    service1: mkRoute("service1", "场内服务道 1（OSM 973525663）", line(ROUTE_OSM.service1), false, ROUTE_OSM.service1),
    service2: mkRoute("service2", "场内服务道 2（OSM 973525650）", line(ROUTE_OSM.service2), false, ROUTE_OSM.service2),
    apron: mkRoute("apron", "机坪环线（OSM 142693963）", apronRing, true, 142693963),
  };
}
const ZONE_ROUTE: Record<string, string> = { "跑道 01/19": "runway", "滑行道 A": "taxiA", "机坪": "apron", "联络道 B2": "service1", "车库": "service2", "围界巡逻道": "perimeter" };
export const VEHICLE_MODEL: Record<string, string> = { 巡检车: "VEHICLE_SERVICE_001", 牵引车: "VEHICLE_TUG_001", 摆渡车: "VEHICLE_SHUTTLE_001", 消防车: "VEHICLE_FIRE_001", 加油车: "VEHICLE_FUEL_001", 特种车: "VEHICLE_SPECIAL_001" };

/* ----------------------------------- actors ----------------------------------- */
interface P3 { e: number; n: number; alt: number }
export interface Actor {
  id: string; type: ObjectType; label: string; business: BusinessRef | null; alertIds: string[];
  source: string; mode: DataMode; confidence: number; from: number; to: number;
  pos: (t: number) => P3;
  lagMs: number; freshness: Freshness | null; frozenAt: number | null;
  fixedHeading: number; count: number | null; risk: Risk; status: string;
  props: Record<string, string | number | null>;
}
export interface World {
  seed: number; actors: Actor[]; sensors: SensorObject[]; routes: Record<string, Route>;
  alertPos: Record<string, { lon: number; lat: number; e: number; n: number }>;
}

const base = (a: Partial<Actor> & Pick<Actor, "id" | "type" | "label" | "pos">): Actor => ({
  business: null, alertIds: [], source: "SIM-ADAPTER-01", mode: "SIMULATED", confidence: 0.8, from: -Infinity, to: Infinity,
  lagMs: 0, freshness: null, frozenAt: null, fixedHeading: 0, count: null, risk: "none", status: "—", props: {}, ...a,
});

const orbit = (P: XY, R: number, v: number, th0: number, dir: 1 | -1, t0: number, alt0: number, altAmp: number) => {
  const cx = P[0] - R * Math.cos(th0), cy = P[1] - R * Math.sin(th0);
  return (t: number): P3 => {
    const s = (t - t0) / 1000;
    const th = th0 + dir * (v / R) * s;
    return { e: cx + R * Math.cos(th), n: cy + R * Math.sin(th), alt: alt0 + altAmp * Math.sin(s * 0.04) };
  };
};

function alertActor(a: AlertLike, routes: Record<string, Route>, persons: PersonLike[]): Actor | null {
  const t0 = parseLocal(a.time);
  const P = schematicToEnu(a.pos[0], a.pos[1]);
  const base0 = { business: { collection: "alerts", key: a.id } as BusinessRef, alertIds: [a.id], risk: a.risk as Risk, status: a.status };
  const th0 = rnd(a.id, 1) * Math.PI * 2;
  const dir: 1 | -1 = rnd(a.id, 2) < 0.5 ? 1 : -1;
  const src = a.sourceCode;
  const window = (min: number) => ({ from: t0, to: t0 + min * 60000 });
  switch (a.type) {
    case "drone":
    case "unknown": {
      const drone = a.type === "drone";
      const R = drone ? 90 : 150, v = drone ? 9 : 16;
      return base({
        ...base0, ...window(50), id: `${drone ? "DRN" : "UNK"}-${a.id.slice(-3)}`, type: drone ? "drone" : "unknown_air",
        label: drone ? "无人机" : "不明空中目标", source: src, confidence: drone ? 0.86 : 0.52, fixedHeading: 0,
        pos: orbit([P[0], P[1]], R, v, th0, dir, t0, a.altitude ?? 80, 10),
        props: { 告警对象: a.target, 区域: a.area, 盘旋半径_m: R },
      });
    }
    case "bird": {
      const m = /×\s*(\d+)/.exec(a.target);
      const count = m ? Number(m[1]) : 1;
      const flock = count >= 3;
      return base({
        ...base0, ...window(60), id: `BRD-${a.id.slice(-3)}`, type: flock ? "flock" : "bird", label: flock ? `鸟群 ×${count}` : "鸟类", source: src,
        confidence: flock ? 0.7 : 0.74, count: flock ? count : null,
        pos: orbit([P[0], P[1]], flock ? 140 : 100, flock ? 11 : 9, th0, dir, t0, a.altitude ?? 50, 8),
        props: { 告警对象: a.target, 区域: a.area },
      });
    }
    case "person": {
      const walkDir = rnd(a.id, 3) * Math.PI * 2;
      const person = persons.find((p) => p.name === a.target);
      return base({
        ...base0, ...window(a.closed ? 12 : 60), id: `PER-${a.id.slice(-3)}`, type: "person", label: person ? person.name : a.target, source: src, confidence: 0.82,
        business: person ? { collection: "persons", key: person.id } : base0.business,
        pos: (t) => {
          const s = ((t - t0) / 1000) * 1.3;
          const m = ((s % 140) + 140) % 140;
          const off = (m < 70 ? m : 140 - m) - 0; // 0..70 m and back
          return { e: P[0] + Math.cos(walkDir) * off, n: P[1] + Math.sin(walkDir) * off, alt: 0 };
        },
        props: { 告警对象: a.target, 区域: a.area, 人员编号: person?.id ?? null },
      });
    }
    case "fod":
      return base({ ...base0, from: t0, to: a.closed ? t0 + 25 * 60000 : t0 + 12 * 3600000, id: `FOD-${a.id.slice(-3)}`, type: "fod", label: a.target, source: src, confidence: 0.7, pos: () => ({ e: P[0], n: P[1], alt: 0 }), props: { 告警对象: a.target, 区域: a.area } });
    case "anomaly":
      return base({ ...base0, from: t0, to: t0 + 6 * 3600000, id: `GND-${a.id.slice(-3)}`, type: "unknown_ground", label: a.target, source: src, confidence: 0.45, pos: () => ({ e: P[0], n: P[1], alt: 0 }), props: { 告警对象: a.target, 区域: a.area } });
    case "fence":
      return base({ ...base0, from: t0, to: t0 + 3 * 3600000, id: `FNC-${a.id.slice(-3)}`, type: "fence", label: a.target, source: src, confidence: 0.9, pos: () => ({ e: P[0], n: P[1], alt: 0 }), props: { 告警对象: a.target, 区域: a.area } });
    case "vehicle": {
      const cands = [routes.service1, routes.service2, routes.taxiA];
      let best = cands[0], bs = { s: 0, d: Infinity };
      for (const r of cands) { const q = nearestOnRoute(r, P[0], P[1]); if (q.d < bs.d) { best = r; bs = q; } }
      const v = 6, startDist = bs.s; // ping-pong phase: begin at the snapped point
      return base({
        ...base0, ...window(90), id: `VEH-UNK-${a.id.slice(-3)}`, type: "vehicle", label: a.target, source: src, confidence: 0.6,
        pos: (t) => { const q = routePoint(best, routeS(best, startDist + ((t - t0) / 1000) * v)); return { e: q.e, n: q.n, alt: 0 }; },
        props: { 告警对象: a.target, 区域: a.area, 路径: best.name, 未登记: "是" },
      });
    }
  }
  return null;
}

export function buildWorld(biz: BusinessInput, geo: GeoCollection): World {
  const routes = buildRoutes(geo);
  const actors: Actor[] = [];

  // 1) targets linked to business alerts
  for (const a of biz.alerts) { const x = alertActor(a, routes, biz.persons); if (x) actors.push(x); }

  // 2) business vehicles (plates are the business identity) moving along real route geometry
  const termBySn = new Map(biz.terminals.map((t) => [t.sn, t]));
  for (const v of biz.vehicles) {
    const routeId = ZONE_ROUTE[v.zone] ?? "service2";
    const r = routes[routeId];
    const speed = (v.speed / 3.6) * 1;
    const phase = rnd(v.plate, 1) * r.length;
    const term = termBySn.get(v.terminal);
    const T0 = Date.parse("2026-12-23T00:00:00+08:00");
    const moving = speed > 0.3 && v.status !== "离线";
    const posAt = (t: number): P3 => {
      const dist = phase + (moving ? ((t - T0) / 1000) * speed : 0);
      const q = routePoint(r, routeS(r, dist));
      return { e: q.e, n: q.n, alt: 0 };
    };
    const offline = v.status === "离线";
    actors.push(base({
      id: `VEH-${v.plate}`, type: "vehicle", label: `${v.kind} ${v.plate}`, business: { collection: "vehicles", key: v.plate },
      source: v.terminal, confidence: offline ? 0.2 : term?.status === "异常" ? 0.5 : 0.95,
      pos: posAt,
      mode: offline ? "OFFLINE" : "SIMULATED",
      lagMs: !offline && term?.status === "异常" ? 45000 : 0,
      freshness: offline ? "OFFLINE" : term?.status === "异常" ? "STALE" : null,
      frozenAt: offline ? parseLocal(term?.lastReport ?? "") || null : null,
      risk: v.status === "告警" ? "mid" : "none", status: v.status,
      props: { 车型: v.kind, 驾驶员: v.driver, 车载终端: v.terminal, 终端状态: term?.status ?? "—", 业务区域: v.zone, 行驶路径: r.name, 模型资产: VEHICLE_MODEL[v.kind] ?? null },
    }));
  }

  // 3) aircraft on the runway — derived from ATC runway-occupancy records (position along the centreline is simulated)
  for (const rw of biz.runway) {
    if (rw.subjectType !== "航空器") continue;
    const a = parseLocal(rw.enter), b = parseLocal(rw.leave);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) continue;
    const toward19 = rnd(rw.id, 1) < 0.5;
    actors.push(base({
      id: `ACF-${rw.id}`, type: "aircraft", label: rw.subject, business: { collection: "runway", key: rw.id }, from: a, to: b, source: rw.authNo, confidence: 0.6,
      pos: (t) => { const u = (t - a) / (b - a); const s = (toward19 ? u : 1 - u) * RUNWAY.lengthM; const p = runwayToEnu(s, 0); return { e: p[0], n: p[1], alt: 0 }; },
      fixedHeading: toward19 ? RUNWAY.headingDeg : (RUNWAY.headingDeg + 180) % 360, status: rw.status, props: { 授权编号: rw.authNo, 说明: "按空管授权时段推算，无 ADS-B 输入" },
    }));
  }

  // 4) background bird activity (no alert): deterministic Lissajous tracks around the clearance zone
  const bgBirds: { id: string; along: number; left: number; flock?: number }[] = [
    { id: "BRD-B01", along: 420, left: -330 }, { id: "BRD-B02", along: 1250, left: -420 },
    { id: "BRD-B03", along: 2000, left: 330 }, { id: "BRD-B04", along: 900, left: 480, flock: 12 },
  ];
  for (const b of bgBirds) {
    const c = runwayToEnu(b.along, b.left);
    const A = 90 + rnd(b.id, 1) * 90, B = 60 + rnd(b.id, 2) * 90;
    const w1 = 0.035 + rnd(b.id, 3) * 0.02, w2 = 0.05 + rnd(b.id, 4) * 0.02, f1 = rnd(b.id, 5) * 6.28, f2 = rnd(b.id, 6) * 6.28;
    actors.push(base({
      id: b.id, type: b.flock ? "flock" : "bird", label: b.flock ? `鸟群 ×${b.flock}` : "鸟类", count: b.flock ?? null, source: "AVIAN-SIM-01", confidence: 0.55, risk: "low", status: "背景活动（无告警）",
      pos: (t) => { const s = t / 1000; return { e: c[0] + A * Math.sin(w1 * s + f1), n: c[1] + B * Math.sin(w2 * s + f2), alt: 25 + 12 * Math.sin(s * 0.02 + f1) }; },
      props: { 说明: "模拟背景鸟情，非告警" },
    }));
  }

  // 5) sensors (existing 5G-A stations; coverage derived from the schematic — configured, NOT measured)
  const nowIso = isoOf(Date.parse("2026-12-23T00:00:00+08:00"));
  const sensors: SensorObject[] = biz.stations.map((s) => {
    const p = schematicToEnu(s.pos[0], s.pos[1]);
    const g = fromEnu(FRAME, p[0], p[1], 0);
    return {
      object_id: s.code, object_type: "sensor", label: s.name, track_id: null, longitude: g.lon, latitude: g.lat, altitude: 12, coordinate_reference: "WGS84", altitude_reference: "AGL",
      enu: [p[0], p[1]], heading: 0, speed: 0, vertical_speed: 0, count: null, source_id: s.code,
      data_mode: "SIMULATED", verification_status: "UNVERIFIED", freshness: s.status === "在线" ? "FRESH" : "OFFLINE", confidence: 1,
      observed_at: nowIso, received_at: nowIso, updated_at: nowIso, risk: "none", status: s.status, business: null, alert_ids: [], detected_by: [],
      props: { 配置覆盖半径_m: ASSUMED_COVERAGE_M, 安装高度说明: "12 m 为模型默认参数，未核实" },
      sensor_kind: "5G-A 通感基站", coverage_radius_m: ASSUMED_COVERAGE_M, coverage_basis: "假设的配置覆盖范围（5G-A 通感量级假设，UNVERIFIED，待设备参数/实测替换）",
      mast_height_m: 12, mount_azimuth_deg: 0, param_version: "schematic-v1", model_asset: "SENSOR_5GA_001",
    };
  });

  const alertPos: World["alertPos"] = {};
  for (const a of biz.alerts) {
    const act = actors.find((x) => x.alertIds.includes(a.id));
    const t0 = parseLocal(a.time);
    const q = act ? act.pos(t0) : { e: schematicToEnu(a.pos[0], a.pos[1])[0], n: schematicToEnu(a.pos[0], a.pos[1])[1] };
    const g = fromEnu(FRAME, q.e, q.n, 0);
    alertPos[a.id] = { lon: g.lon, lat: g.lat, e: q.e, n: q.n };
  }
  return { seed: WORLD_SEED, actors, sensors, routes, alertPos };
}

/* ----------------------------------- sampling ----------------------------------- */
function stateOf(actor: Actor, tQuery: number) {
  const tEff = actor.frozenAt ?? tQuery - actor.lagMs;
  const p = actor.pos(tEff);
  const a = actor.pos(tEff - 500), b = actor.pos(tEff + 500);
  const de = b.e - a.e, dn = b.n - a.n;
  const sp = Math.hypot(de, dn);
  const heading = sp > 0.05 ? ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360 : actor.fixedHeading;
  return { p, speed: actor.frozenAt ? 0 : sp, heading, vs: actor.frozenAt ? 0 : b.alt - a.alt, tObs: tEff };
}

export function snapshotAt(world: World, tMs: number, receivedMs = tMs): Snapshot {
  const objects: SpatialObject[] = [];
  for (const a of world.actors) {
    if (tMs < a.from || tMs > a.to) continue;
    const s = stateOf(a, tMs);
    const g = fromEnu(FRAME, s.p.e, s.p.n, 0);
    const ageMs = tMs - s.tObs;
    const freshness: Freshness = a.freshness ?? (ageMs < 5000 ? "FRESH" : ageMs < 60000 ? "STALE" : "OFFLINE");
    const detected_by = world.sensors.filter((z) => z.status === "在线" && Math.hypot(z.enu[0] - s.p.e, z.enu[1] - s.p.n) <= z.coverage_radius_m).map((z) => z.object_id);
    objects.push({
      object_id: a.id, object_type: a.type, label: a.label, track_id: `TRK-${a.id}`, longitude: g.lon, latitude: g.lat, altitude: Math.round(s.p.alt * 10) / 10,
      coordinate_reference: "WGS84", altitude_reference: "AGL", enu: [Math.round(s.p.e * 10) / 10, Math.round(s.p.n * 10) / 10],
      heading: Math.round(s.heading * 10) / 10, speed: Math.round(s.speed * 100) / 100, vertical_speed: Math.round(s.vs * 100) / 100, count: a.count,
      source_id: a.source, data_mode: a.mode, verification_status: "SIMULATED", freshness, confidence: a.confidence,
      observed_at: isoOf(s.tObs), received_at: isoOf(receivedMs), updated_at: isoOf(receivedMs),
      risk: a.risk, status: a.status, business: a.business, alert_ids: a.alertIds, detected_by, props: a.props,
    });
  }
  const sensors = world.sensors.map((z) => {
    const n = objects.filter((o) => o.detected_by.includes(z.object_id)).length;
    return { ...z, observed_at: isoOf(tMs), received_at: isoOf(receivedMs), updated_at: isoOf(receivedMs), props: { ...z.props, 覆盖内目标数: n } };
  });
  return { at: isoOf(tMs), mode: "SIMULATED", objects, sensors, generated_at: isoOf(receivedMs), world: { seed: world.seed, actors: world.actors.length, routes: Object.keys(world.routes) } };
}

export function trackOf(world: World, objectId: string, fromMs: number, toMs: number, stepMs = 5000, maxPoints = 720): Track | null {
  const a = world.actors.find((x) => x.id === objectId);
  if (!a) return null;
  const t0 = Math.max(fromMs, a.from), t1 = Math.min(toMs, a.to);
  const step = Math.max(stepMs, Math.ceil((t1 - t0) / maxPoints));
  const points: TrackPoint[] = [];
  for (let t = t0; t <= t1; t += step) {
    const s = stateOf(a, t);
    const g = fromEnu(FRAME, s.p.e, s.p.n, 0);
    points.push({ t: isoOf(s.tObs), lon: g.lon, lat: g.lat, alt: Math.round(s.p.alt * 10) / 10, speed: Math.round(s.speed * 100) / 100, heading: Math.round(s.heading), vertical_speed: Math.round(s.vs * 100) / 100, source_id: a.source, confidence: a.confidence });
  }
  return { track_id: `TRK-${a.id}`, object_id: a.id, altitude_reference: "AGL", points };
}

/** Forward-direction helper for consumers that need the runway axis (exported to avoid re-deriving it). */
export const RUNWAY_FWD = FWD;
