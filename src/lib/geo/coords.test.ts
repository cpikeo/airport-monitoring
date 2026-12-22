import test from "node:test";
import assert from "node:assert/strict";
import {
  alongAcrossToEn, bearingDeg, enuToLonLat, gcj02ToWgs84, haversineM, lonLatToEnu,
  lonLatToWebMercator, outOfChina, webMercatorToLonLat, wgs84ToGcj02,
} from "./coords.ts";

const ARP = { lon: 99.16833, lat: 25.05333, h: 0 };

test("ENU ↔ WGS84 往返误差 < 1 mm", () => {
  for (const [e, n, u] of [[0, 0, 0], [1200, -800, 15], [-2500, 3100, 0], [10, 10, 100]]) {
    const p = enuToLonLat(ARP, e, n, u);
    const b = lonLatToEnu(ARP, p.lon, p.lat, p.h);
    assert.ok(Math.abs(b.e - e) < 1e-3 && Math.abs(b.n - n) < 1e-3 && Math.abs(b.u - u) < 1e-3, `${e},${n},${u}`);
  }
});

test("向北 1000 m 与大圆距离一致（±1 m）并增加纬度", () => {
  const p = enuToLonLat(ARP, 0, 1000, 0);
  assert.ok(p.lat > ARP.lat);
  // haversine 使用球体（R=6371 km），子午圈曲率半径在 25°N 约偏差 0.4%，故容差 6 m
  assert.ok(Math.abs(haversineM(ARP, p) - 1000) < 6);
  assert.ok(Math.abs(lonLatToEnu(ARP, p.lon, p.lat).n - 1000) < 1e-3);
  assert.ok(Math.abs(bearingDeg(ARP, p) - 0) < 0.01);
});

test("EPSG:3857 已知值与往返", () => {
  const m = lonLatToWebMercator(180, 0);
  assert.ok(Math.abs(m.x - 20037508.342789244) < 1e-6);
  const b = webMercatorToLonLat(...(Object.values(lonLatToWebMercator(99.16833, 25.05333)) as [number, number]));
  assert.ok(Math.abs(b.lon - 99.16833) < 1e-9 && Math.abs(b.lat - 25.05333) < 1e-9);
});

test("GCJ-02：境内偏移约 100–700 m，往返 < 0.2 m；境外原样返回", () => {
  const g = wgs84ToGcj02(ARP.lon, ARP.lat);
  const d = haversineM(ARP, g);
  assert.ok(d > 50 && d < 800, `offset ${d}`);
  const w = gcj02ToWgs84(g.lon, g.lat);
  assert.ok(haversineM(w, ARP) < 0.2);
  assert.deepEqual(wgs84ToGcj02(2.35, 48.85), { lon: 2.35, lat: 48.85 });
  assert.equal(outOfChina(2.35, 48.85), true);
});

test("along/across 旋转：bearing=90 时沿东，左侧为北", () => {
  const a = alongAcrossToEn(10, 0, 90);
  assert.ok(Math.abs(a.e - 10) < 1e-9 && Math.abs(a.n) < 1e-9);
  const c = alongAcrossToEn(0, 10, 90);
  assert.ok(Math.abs(c.e) < 1e-9 && Math.abs(c.n - 10) < 1e-9);
});
