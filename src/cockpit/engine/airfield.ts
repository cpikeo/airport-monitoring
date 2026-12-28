/**
 * 飞行区空间语义层：助航灯光、停止排灯联动、跑道升降带与进近面、事件感知链路。
 * 布局按通用规范示意（UNVERIFIED），不控制任何真实灯光设备。
 */
import type * as CesiumNS from "cesium";
import { OSM_TAXIWAYS } from "../data/surroundings";
import { airfieldPoint, RWY_LEN } from "../assets3d/architecture";
import { APPROACH_LENGTH_M, APPROACH_SLOPE, STRIP_HALF_M, THRESHOLD_OFFSET_M } from "../datum";
import { ZPBS_ARP, enuToGeo } from "../utils/geospatial";
import type { World } from "./world";

const HOLD_CROSS_M = 75;

function glowSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.22, "rgba(255,255,255,1)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.34)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 48, 48);
  return c;
}

export class Airfield {
  private readonly lamps: CesiumNS.BillboardCollection;
  private readonly stops: CesiumNS.Billboard[] = [];
  private readonly all: { billboard: CesiumNS.Billboard; size: number; color: CesiumNS.Color }[] = [];
  private readonly lines: CesiumNS.PolylineCollection;
  private readonly link: CesiumNS.Polyline;
  private readonly sprite = glowSprite();
  private incursion = false;
  private intensity = 0.9;

  constructor(
    private readonly C: typeof CesiumNS,
    viewer: CesiumNS.Viewer,
    world: World,
  ) {
    const { scene } = viewer;
    this.lamps = world.register("runway", scene.primitives.add(new C.BillboardCollection({ scene })) as CesiumNS.BillboardCollection);
    this.lines = world.register("riskZones", scene.primitives.add(new C.PolylineCollection()) as CesiumNS.PolylineCollection);
    const links = world.register("sensors", scene.primitives.add(new C.PolylineCollection()) as CesiumNS.PolylineCollection);
    this.link = links.add({ width: 1.6, show: false, material: C.Material.fromType("PolylineDash", { color: C.Color.fromCssColorString("#8fd8ea"), dashLength: 14 }) });
    this.buildLights();
    this.buildSurfaces();
  }

  private lamp(east: number, north: number, css: string, size: number, h = 1.2) {
    const C = this.C;
    const g = enuToGeo({ east, north, up: 0 });
    const color = C.Color.fromCssColorString(css);
    const billboard = this.lamps.add({
      position: C.Cartesian3.fromDegrees(g.lon, g.lat, h),
      image: this.sprite,
      width: size,
      height: size,
      color,
      eyeOffset: new C.Cartesian3(0, 0, -3),
      scaleByDistance: new C.NearFarScalar(150, 1.6, 7000, 0.55),
    });
    this.all.push({ billboard, size, color });
    return billboard;
  }

  private buildLights() {
    const at = (s: number, c: number, css: string, size = 11) => this.lamp(...airfieldPoint(s, c), css, size);
    const w = ZPBS_ARP.runwayWidthM / 2 + 1.5;
    /* 跑道边灯：两端 600 m 为黄色警戒区 */
    for (let s = 0; s <= RWY_LEN; s += 60) for (const c of [-w, w]) at(s, c, s < 600 || s > RWY_LEN - 600 ? "#ffc861" : "#fff4dc");
    for (let s = 30; s < RWY_LEN; s += 30) at(s, 0, "#eaf2ff", 6);
    for (let c = -w; c <= w; c += 4) {
      at(-1.5, c, "#3dff9e", 12);
      at(RWY_LEN + 1.5, c, "#3dff9e", 12);
    }
    for (let d = 30; d <= 420; d += 30)
      for (const s of [-d, RWY_LEN + d]) {
        at(s, 0, "#fff4dc");
        if (d === 300) for (let c = -15; c <= 15; c += 3) at(s, c, "#fff4dc", 9);
      }
    for (const [s, side] of [[300, 1], [RWY_LEN - 300, -1]])
      for (let i = 0; i < 4; i++) at(s, side * (w + 14 + i * 9), i < 2 ? "#ff4a40" : "#ffffff", 13);

    const h = (ZPBS_ARP.runwayHeadingDeg * Math.PI) / 180;
    const cross = (e: number, n: number) => e * Math.cos(h) - n * Math.sin(h);
    const holds: [number, number][] = [];
    for (const t of OSM_TAXIWAYS)
      for (let i = 0; i + 3 < t.length; i += 2) {
        const [e0, n0, e1, n1] = [t[i], t[i + 1], t[i + 2], t[i + 3]];
        const len = Math.hypot(e1 - e0, n1 - n0);
        for (let d = 0; d < len; d += 30) this.lamp(e0 + ((e1 - e0) * d) / len, n0 + ((n1 - n0) * d) / len, "#3a78e0", 4.6);
        /* 停止排灯：滑行道穿越跑道等待线处 */
        for (const line of [-HOLD_CROSS_M, HOLD_CROSS_M]) {
          const a = cross(e0, n0) - line, b = cross(e1, n1) - line;
          if (a * b > 0 || a === b) continue;
          const k = a / (a - b);
          const p: [number, number] = [e0 + (e1 - e0) * k, n0 + (n1 - n0) * k];
          if (holds.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 60)) continue;
          holds.push(p);
          const nx = -(n1 - n0) / len, ny = (e1 - e0) / len;
          for (let o = -12; o <= 12; o += 3) this.stops.push(this.lamp(p[0] + nx * o, p[1] + ny * o, "#ff2f3d", 7.5, 1.5));
        }
      }
    this.refresh();
  }

  /** 跑道升降带边界与两端进近面（示意） */
  private buildSurfaces() {
    const C = this.C;
    const point = (s: number, c: number, up: number) => {
      const g = enuToGeo({ east: airfieldPoint(s, c)[0], north: airfieldPoint(s, c)[1], up: 0 });
      return C.Cartesian3.fromDegrees(g.lon, g.lat, up);
    };
    const add = (positions: CesiumNS.Cartesian3[], alpha: number, width = 1, dashed = false) =>
      this.lines.add({
        positions,
        width,
        material: C.Material.fromType(dashed ? "PolylineDash" : "Color", { color: C.Color.fromCssColorString("#8fd8ea").withAlpha(alpha), ...(dashed ? { dashLength: 18 } : {}) }),
      });
    const ends = [-THRESHOLD_OFFSET_M, RWY_LEN + THRESHOLD_OFFSET_M];
    for (const c of [-STRIP_HALF_M, STRIP_HALF_M])
      add(Array.from({ length: 41 }, (_, i) => point(ends[0] + ((ends[1] - ends[0]) * i) / 40, c, 1)), 0.42, 1.2, true);
    ends.forEach((s0, end) => {
      const dir = end ? 1 : -1;
      const half = (d: number) => STRIP_HALF_M + d * 0.1;
      const edge = (side: number) => Array.from({ length: 13 }, (_, i) => {
        const d = (APPROACH_LENGTH_M * i) / 12;
        return point(s0 + dir * d, side * half(d), 1 + d * APPROACH_SLOPE);
      });
      add(edge(-1), 0.34, 1.2);
      add(edge(1), 0.34, 1.2);
      for (let d = 0; d <= APPROACH_LENGTH_M; d += 500)
        add([point(s0 + dir * d, -half(d), 1 + d * APPROACH_SLOPE), point(s0 + dir * d, half(d), 1 + d * APPROACH_SLOPE)], d ? 0.16 : 0.45);
    });
  }

  private refresh() {
    const C = this.C;
    for (const l of this.all) {
      const stop = this.stops.includes(l.billboard);
      /* 无侵入时停止排灯熄灭（仅保留微弱灯位） */
      const lit = !stop || this.incursion;
      l.billboard.color = l.color.withAlpha(lit ? Math.min(1, this.intensity) : 0.16, new C.Color());
      const k = (stop && lit ? 1.3 : 1) * (0.9 + this.intensity * 0.8);
      l.billboard.width = l.billboard.height = l.size * k;
    }
  }

  setIntensity(v: number) {
    this.intensity = v;
    this.refresh();
  }

  /** 跑道存在未闭环侵入类告警时点亮停止排灯 */
  setIncursion(on: boolean) {
    if (on === this.incursion) return;
    this.incursion = on;
    this.refresh();
  }

  /** 感知来源 → 事件位置 */
  setLink(from: CesiumNS.Cartesian3 | null, to?: CesiumNS.Cartesian3) {
    this.link.show = !!from && !!to;
    if (from && to) this.link.positions = [from, to];
  }
}
