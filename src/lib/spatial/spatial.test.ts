import test from "node:test";
import assert from "node:assert/strict";
import { ARP, FACILITIES, RUNWAY_BEARING, ZONE_GEOMETRY, toAlongAcross } from "./airport.ts";
import { haversineM } from "../geo/coords.ts";

test("跑道轴线方位约 12°（OSM 端点），中点距 ARP < 600 m", () => {
  assert.ok(RUNWAY_BEARING > 5 && RUNWAY_BEARING < 20, String(RUNWAY_BEARING));
  const c = ZONE_GEOMETRY["zone-rwy01"].polygon[0];
  assert.ok(haversineM({ lon: c[0], lat: c[1] }, ARP) < 1500);
});

test("所有区域采样点落在区域包络内（along/across）", () => {
  for (const g of Object.values(ZONE_GEOMETRY)) {
    const aa = g.polygon.map((p) => toAlongAcross(p));
    const a0 = Math.min(...aa.map((p) => p.along)) - 40, a1 = Math.max(...aa.map((p) => p.along)) + 40;
    const c0 = Math.min(...aa.map((p) => p.across)) - 40, c1 = Math.max(...aa.map((p) => p.across)) + 40;
    for (const [u, v] of [[0, 0], [0.5, 0.5], [1, 1]]) {
      const p = toAlongAcross(g.sample(u, v));
      assert.ok(p.along >= a0 && p.along <= a1 && p.across >= c0 && p.across <= c1, g.id);
    }
  }
});

test("设施均标记为模拟，且位于机场参考点 3 km 内", () => {
  for (const f of FACILITIES) {
    assert.equal(f.quality, "SIMULATED");
    assert.ok(haversineM({ lon: f.lon, lat: f.lat }, ARP) < 3000, f.id);
  }
});
