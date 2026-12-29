import type * as CesiumNS from "cesium";
import { RUNWAY_ENDS } from "../data/baoshanSurvey";
import { ZPBS_ARP } from "../utils/geospatial";
import { vicinityModel, vicinityPoint, verticalScale } from "./vicinityModel";

export interface Occupancy { tone: "warn" | "danger"; label: string }

/**
 * 业务叠加层：
 * - 跑道占用直接画在跑道道面上（跑道即状态）
 * - 邻近区域 A / B / C 分级管控参考体（高度竖向放大 2.5 倍，仅规划示意）
 * - 两端风向标（Sculta 建模的 GLB，概念资产）
 */
export function createOverlays(viewer: CesiumNS.Viewer, Cesium: typeof CesiumNS) {
  const occupancy = new Cesium.CustomDataSource("occupancy");
  const vicinity = new Cesium.CustomDataSource("vicinity");
  const props = new Cesium.CustomDataSource("props");
  vicinity.show = false;
  for (const s of [occupancy, vicinity, props]) void viewer.dataSources.add(s);
  const color = (css: string, a: number) => Cesium.Color.fromCssColorString(css).withAlpha(a);
  const ends = RUNWAY_ENDS.flat();
  const base = ZPBS_ARP.elevationMsl;

  for (const zone of vicinityModel) {
    const top = base + zone.height * verticalScale;
    for (const side of [1, -1]) {
      const outer = zone.sections.map(([x, , o]) => vicinityPoint(x, side * o));
      const inner = zone.sections.map(([x, i]) => vicinityPoint(x, side * i)).reverse();
      const ring = [...outer, ...inner].flat();
      vicinity.entities.add({
        polygon: { hierarchy: Cesium.Cartesian3.fromDegreesArray(ring), height: top, material: color(zone.color, 0.1) },
      });
      vicinity.entities.add({
        wall: {
          positions: Cesium.Cartesian3.fromDegreesArray(outer.flat()),
          maximumHeights: outer.map(() => top),
          minimumHeights: outer.map(() => base),
          material: color(zone.color, 0.09),
        },
      });
      vicinity.entities.add({
        polyline: { positions: Cesium.Cartesian3.fromDegreesArrayHeights(outer.flatMap(([a, b]) => [a, b, top])), width: 1.5, material: color(zone.color, 0.85) },
      });
    }
    const [lon, lat] = vicinityPoint(-2100, zone.id === "A" ? 700 : zone.id === "B" ? 1550 : 2700);
    vicinity.entities.add({
      position: Cesium.Cartesian3.fromDegrees(lon, lat, top + 20),
      label: {
        text: `${zone.id} 区 · +${zone.height} m`, font: "600 13px sans-serif", fillColor: color(zone.color, 1),
        showBackground: true, backgroundColor: color("#0a111c", 0.82), disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
  }

  for (const [lon, lat] of RUNWAY_ENDS) {
    props.entities.add({
      position: Cesium.Cartesian3.fromDegrees(lon + 0.00095, lat),
      model: {
        uri: "/models/sculta/windsock.glb",
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        minimumPixelSize: 34,
        maximumScale: 5,
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 6000),
      },
    });
  }

  let current = "";
  return {
    setOccupancy(o: Occupancy | null) {
      const key = o ? `${o.tone}|${o.label}` : "";
      if (key === current) return;
      current = key;
      occupancy.entities.removeAll();
      if (!o) return;
      const css = o.tone === "danger" ? "#ef5b55" : "#f0b047";
      occupancy.entities.add({
        corridor: { positions: Cesium.Cartesian3.fromDegreesArray(ends), width: 56, material: color(css, 0.42), classificationType: Cesium.ClassificationType.TERRAIN },
      });
      occupancy.entities.add({
        polyline: { positions: Cesium.Cartesian3.fromDegreesArray(ends), width: 3, clampToGround: true, material: new Cesium.PolylineDashMaterialProperty({ color: color(css, 1), dashLength: 28 }) },
      });
      occupancy.entities.add({
        position: Cesium.Cartesian3.fromDegrees((ends[0] + ends[2]) / 2, (ends[1] + ends[3]) / 2, base + 40),
        label: {
          text: o.label, font: "600 14px sans-serif", fillColor: color(css, 1), showBackground: true,
          backgroundColor: color("#0a111c", 0.9), backgroundPadding: new Cesium.Cartesian2(10, 6),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    },
    setVicinity(on: boolean) {
      vicinity.show = on;
    },
    overview() {
      const [lon, lat] = vicinityPoint(0, 0);
      viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(lon, lat, base), 3600), {
        offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(290), Cesium.Math.toRadians(-42), 11500),
        duration: 1.2,
      });
    },
    destroy() {
      if (viewer.isDestroyed()) return;
      for (const s of [occupancy, vicinity, props]) viewer.dataSources.remove(s, true);
    },
  };
}
export type Overlays = ReturnType<typeof createOverlays>;
