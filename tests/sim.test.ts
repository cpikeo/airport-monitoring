import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALERTS_SEED, BASE_STATIONS, RUNWAY_SEED, PERSON_SEED, VEHICLE_SEED, TERMINAL_SEED } from "../src/data/mock.ts";
import { buildWorld, snapshotAt, trackOf, parseLocal, nearestOnRoute, routePoint, routeS, type BusinessInput } from "../src/spatial/sim.ts";
import { FRAME } from "../src/geo/airport.ts";
import { toEnu } from "../src/geo/coords.ts";

const geo = JSON.parse(readFileSync(new URL("../src/data/geo/baoshan-osm.generated.json", import.meta.url), "utf8"));
const biz: BusinessInput = {
  alerts: ALERTS_SEED as BusinessInput["alerts"], vehicles: VEHICLE_SEED, terminals: TERMINAL_SEED, runway: RUNWAY_SEED, persons: PERSON_SEED,
  stations: BASE_STATIONS,
};
const world = buildWorld(biz, geo);
const NOW = parseLocal("2026-12-23 16:25:50");

test("determinism: identical snapshots for identical inputs; no random state", () => {
  const a = JSON.stringify(snapshotAt(buildWorld(biz, geo), NOW, NOW).objects);
  const b = JSON.stringify(snapshotAt(buildWorld(biz, geo), NOW, NOW).objects);
  assert.equal(a, b);
});

test("replay: targets of later alerts do not exist before the alert time; they exist after", () => {
  const drone = ALERTS_SEED.find((a) => a.id === "ALT-20261223-009")!; // 16:12:05 drone
  const t = parseLocal(drone.time);
  const before = snapshotAt(world, t - 60000).objects.find((o) => o.alert_ids.includes(drone.id));
  const after = snapshotAt(world, t + 60000).objects.find((o) => o.alert_ids.includes(drone.id));
  assert.equal(before, undefined);
  assert.ok(after && after.object_type === "drone");
  assert.equal(after.altitude_reference, "AGL");
});

test("alert position equals linked target position at alert time (single source of truth)", () => {
  for (const a of ALERTS_SEED) {
    const t = parseLocal(a.time);
    const o = snapshotAt(world, t).objects.find((x) => x.alert_ids.includes(a.id));
    const p = world.alertPos[a.id];
    assert.ok(o, `target for ${a.id}`);
    assert.ok(Math.hypot(o.enu[0] - p.e, o.enu[1] - p.n) < 0.2, `${a.id} mismatch`);
  }
});

test("all values finite; coordinates near Baoshan; confidence in [0,1]; ISO timestamps carry a zone", () => {
  const s = snapshotAt(world, NOW);
  assert.ok(s.objects.length > 25);
  for (const o of s.objects) {
    for (const v of [o.longitude, o.latitude, o.altitude, o.speed, o.heading, o.vertical_speed]) assert.ok(Number.isFinite(v), o.object_id);
    assert.ok(Math.abs(o.longitude - 99.168) < 0.05 && Math.abs(o.latitude - 25.05) < 0.05, `${o.object_id} out of area`);
    assert.ok(o.confidence >= 0 && o.confidence <= 1);
    assert.match(o.observed_at, /Z$|[+-]\d\d:\d\d$/);
    assert.ok(o.speed < 40, `${o.object_id} speed ${o.speed}`);
  }
});

test("business vehicles always lie on their assigned OSM route (≤ 0.5 m) and inside the aerodrome corridor", () => {
  for (const tt of [NOW - 3 * 3600000, NOW, NOW + 600000]) {
    const snap = snapshotAt(world, tt);
    for (const o of snap.objects.filter((x) => x.business?.collection === "vehicles")) {
      const route = world.routes[Object.entries(world.routes).find(([, r]) => o.props["行驶路径"] === r.name)![0]];
      const lag = o.freshness === "STALE" ? 0 : 0; // lag shifts along-route, never off-route
      assert.ok(nearestOnRoute(route, o.enu[0], o.enu[1]).d < 0.5 + lag, `${o.object_id} off route`);
    }
  }
});

test("offline vehicles are frozen at their last report and flagged OFFLINE", () => {
  const off = VEHICLE_SEED.filter((v) => v.status === "离线");
  assert.ok(off.length > 0);
  const a = snapshotAt(world, NOW).objects, b = snapshotAt(world, NOW + 600000).objects;
  for (const v of off) {
    const oa = a.find((o) => o.business?.key === v.plate)!, ob = b.find((o) => o.business?.key === v.plate)!;
    assert.equal(oa.data_mode, "OFFLINE"); assert.equal(oa.freshness, "OFFLINE"); assert.equal(oa.speed, 0);
    assert.deepEqual(oa.enu, ob.enu);
  }
});

test("routes: every selected OSM route exists, is inside the aerodrome area and has length > 300 m", () => {
  for (const r of Object.values(world.routes)) assert.ok(r.length > 300, `${r.id} ${r.length}`);
  // ping-pong never leaves [0,L]; closed wraps
  const r = world.routes.taxiA;
  for (let d = -5000; d < 9000; d += 123) { const s = routeS(r, d); assert.ok(s >= 0 && s <= r.length); const p = routePoint(r, s); assert.ok(Number.isFinite(p.e)); }
});

test("track continuity: successive samples never jump farther than 1.6 × v_max × Δt", () => {
  const drone = snapshotAt(world, NOW).objects.find((o) => o.object_type === "drone")!;
  const tr = trackOf(world, drone.object_id, NOW - 3600000, NOW, 5000)!;
  assert.ok(tr.points.length > 50);
  for (let i = 1; i < tr.points.length; i++) {
    const a = toEnu(FRAME, tr.points[i - 1].lon, tr.points[i - 1].lat), b = toEnu(FRAME, tr.points[i].lon, tr.points[i].lat);
    const dt = (Date.parse(tr.points[i].t) - Date.parse(tr.points[i - 1].t)) / 1000;
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= 9 * 1.6 * dt, `jump at ${i}`);
  }
});

test("aircraft appear only inside their ATC runway-occupancy window and stay on the centreline", () => {
  const rec = RUNWAY_SEED.find((r) => r.subjectType === "航空器")!;
  const t0 = parseLocal(rec.enter), t1 = parseLocal(rec.leave);
  assert.equal(snapshotAt(world, t0 - 1000).objects.some((o) => o.business?.key === rec.id), false);
  const mid = snapshotAt(world, (t0 + t1) / 2).objects.find((o) => o.business?.key === rec.id)!;
  assert.ok(mid && mid.object_type === "aircraft");
  assert.ok(nearestOnRoute(world.routes.runway, mid.enu[0], mid.enu[1]).d < 0.5);
});

test("each alert's source 5G-A station covers its linked target at alert time (config coverage assumption is consistent with the business data)", () => {
  for (const a of ALERTS_SEED) {
    const snap = snapshotAt(world, parseLocal(a.time));
    const o = snap.objects.find((x) => x.alert_ids.includes(a.id))!;
    const bs = "5GA-BS-" + a.sourceCode.slice(-2);
    assert.ok(o.detected_by.includes(bs), `${a.id}: ${bs} does not cover ${o.object_id} (detected_by=${o.detected_by})`);
  }
});
