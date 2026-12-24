import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  WGS84, geodeticToEcef, ecefToGeodetic, makeEnuFrame, toEnu, fromEnu, utmForward, utmInverse, utmZone,
  wgs84ToGcj02, gcj02ToWgs84, outOfChina, haversine, toAmsl,
} from "../src/geo/coords.ts";
import {
  FRAME, RUNWAY, RUNWAY_01_END, RUNWAY_19_END, runwayToEnu, enuToRunway, schematicToEnu, schematicToGeo, SCHEMATIC_M_PER_UNIT,
} from "../src/geo/airport.ts";

const near = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b} (tol ${tol})`);

test("ECEF: known control point (lon 0, lat 0, h 0) and equatorial radius", () => {
  const [x, y, z] = geodeticToEcef(0, 0, 0);
  near(x, WGS84.a, 1e-6); near(y, 0, 1e-6); near(z, 0, 1e-6);
});

test("ECEF: North Pole z = semi-minor axis b = a(1-f)", () => {
  const b = WGS84.a * (1 - WGS84.f);
  const [, , z] = geodeticToEcef(0, 90, 0);
  near(z, b, 1e-6);
});

test("ECEF round trip at Baoshan, mm-level", () => {
  const e = geodeticToEcef(99.1659, 25.0519, 1662);
  const g = ecefToGeodetic(...e);
  near(g.lon, 99.1659, 1e-10); near(g.lat, 25.0519, 1e-10); near(g.h, 1662, 1e-4);
});

test("ENU: round trip and 1-arcsec offsets agree with haversine within 0.5 %", () => {
  const f = makeEnuFrame(99.1659, 25.0519, 1662);
  const p = fromEnu(f, 1234.5, -987.6, 12.3);
  const back = toEnu(f, p.lon, p.lat, p.h);
  near(back[0], 1234.5, 1e-6); near(back[1], -987.6, 1e-6); near(back[2], 12.3, 1e-6);
  const d = haversine(f.lon0, f.lat0, p.lon, p.lat);
  near(d, Math.hypot(1234.5, 987.6), Math.hypot(1234.5, 987.6) * 0.005, "haversine vs ENU");
});

test("UTM: meridian-arc control value — 45°N on central meridian → N = 4 982 950.40 m, E = 500 000", () => {
  const r = utmForward(99, 45, 47);
  near(r.easting, 500000, 1e-6);
  near(r.northing, 4982950.4, 0.01);
});

test("UTM: equator on central meridian → (500000, 0); zone of Baoshan = 47", () => {
  const r = utmForward(99, 0, 47);
  near(r.easting, 500000, 1e-6); near(r.northing, 0, 1e-6);
  assert.equal(utmZone(99.1659), 47);
});

test("UTM: round trip at Baoshan < 1 mm and scale factor sane", () => {
  const f = utmForward(99.1659, 25.0519);
  const b = utmInverse(f.easting, f.northing, f.zone);
  near(b.lon, 99.1659, 1e-9); near(b.lat, 25.0519, 1e-9);
  // 100 m east-west on the ground ↔ projected distance within 0.04 % (k0 ≈ 0.9996 near CM)
  const f2 = utmForward(99.1659 + 100 / (111319.49 * Math.cos(25.0519 * Math.PI / 180)), 25.0519);
  near(Math.hypot(f2.easting - f.easting, f2.northing - f.northing), 100, 0.15);
});

test("GCJ-02: offset magnitude plausible (50–700 m) in China, identity outside, round trip < 1 m", () => {
  const [gx, gy] = wgs84ToGcj02(99.1659, 25.0519);
  const off = haversine(99.1659, 25.0519, gx, gy);
  assert.ok(off > 50 && off < 700, `offset ${off}`);
  const [bx, by] = gcj02ToWgs84(gx, gy);
  assert.ok(haversine(99.1659, 25.0519, bx, by) < 1);
  assert.deepEqual(wgs84ToGcj02(-0.1276, 51.5072), [-0.1276, 51.5072]);
  assert.equal(outOfChina(-0.1276, 51.5072), true);
});

test("Airport frame: OSM runway geometry — heading ≈ 12.4° (hand calc: atan(501 m E / 2285 m N)), length 2.2–2.5 km, terminal on the west side", () => {
  assert.ok(RUNWAY.headingDeg > 12 && RUNWAY.headingDeg < 12.8, `heading ${RUNWAY.headingDeg}`);
  assert.ok(RUNWAY.lengthM > 2200 && RUNWAY.lengthM < 2500, `length ${RUNWAY.lengthM}`);
  const d = haversine(RUNWAY_01_END.lon, RUNWAY_01_END.lat, RUNWAY_19_END.lon, RUNWAY_19_END.lat);
  near(d, RUNWAY.lengthM, 0.005 * d, "runway length ENU vs haversine");
  // OSM terminal way 564039899 centroid must have positive "left" (west) offset from the runway
  const geo = JSON.parse(readFileSync(new URL("../src/data/geo/baoshan-osm.generated.json", import.meta.url), "utf8"));
  const term = geo.features.find((f: { properties: { kind: string } }) => f.properties.kind === "terminal");
  const ring: [number, number][] = term.geometry.coordinates[0];
  const c = ring.reduce((a, p) => [a[0] + p[0] / ring.length, a[1] + p[1] / ring.length], [0, 0]);
  const e = toEnu(FRAME, c[0], c[1]);
  const r = enuToRunway(e[0], e[1]);
  assert.ok(r.left > 150 && r.left < 450, `terminal left offset ${r.left}`);
  assert.ok(r.along > 0 && r.along < RUNWAY.lengthM, `terminal along ${r.along}`);
});

test("Runway frame round trip and schematic registration anchors", () => {
  const p = runwayToEnu(1000, 200);
  const r = enuToRunway(p[0], p[1]);
  near(r.along, 1000, 1e-6); near(r.left, 200, 1e-6);
  const s = schematicToEnu(90, 206); // RWY-01 threshold
  near(s[0], RUNWAY.start[0], 1e-6); near(s[1], RUNWAY.start[1], 1e-6);
  const e = schematicToEnu(710, 206); // RWY-19 threshold
  near(e[0], RUNWAY.end[0], 1e-6); near(e[1], RUNWAY.end[1], 1e-6);
  near(SCHEMATIC_M_PER_UNIT() * 620, RUNWAY.lengthM, 1e-9);
  const g = schematicToGeo(400, 206); // runway mid
  near(g.lon, (RUNWAY_01_END.lon + RUNWAY_19_END.lon) / 2, 3e-5); near(g.lat, (RUNWAY_01_END.lat + RUNWAY_19_END.lat) / 2, 3e-5);
});

test("Vertical datum: AGL/ellipsoidal conversions refuse to guess", () => {
  assert.equal(toAmsl(100, "AGL", {}), null);
  assert.equal(toAmsl(100, "AGL", { groundAmsl: 1662 }), 1762);
  assert.equal(toAmsl(1700, "ELLIPSOIDAL", {}), null);
  assert.equal(toAmsl(1700, "ELLIPSOIDAL", { geoidUndulation: -20 }), 1720);
  assert.equal(toAmsl(1700, "AMSL", {}), 1700);
});
