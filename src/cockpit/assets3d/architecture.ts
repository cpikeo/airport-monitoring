/**
 * 机场静态场景：航站楼、塔台、场道、建筑群、围界、周边环境。
 * 所有模型锚定于 ZPBS_ARP；平面位置取自 Esri 影像目视数字化与 OpenStreetMap（PROVISIONAL），
 * 高度与立面为参考重建 / 概念表达，非测绘级模型。
 */
import { BUILDINGS, STAND_POINTS, TOWER_POINT, AIRFIELD_BOUNDARY, RUNWAY_ENDS, APRONS, type LonLat } from "../data/baoshanSurvey";
import { OSM_APRON, OSM_BUILDINGS, OSM_ROADS, OSM_TAXIWAYS, OSM_WATER, VEGETATION } from "../data/surroundings";
import { ZPBS_ARP, geoToEnu } from "../utils/geospatial";
import { Node, add, lerp, mul, sub, type V3 } from "./kit";
import type { MatKey } from "./materials";
import { tree } from "./aviation";

/** 地球曲率下沉量（相对 ARP 切平面） */
const drop = (e: number, n: number) => (e * e + n * n) / (2 * 6_378_137);
let groundAt: (e: number, n: number) => number = () => 0;
/** 注入 DEM 地面高度（飞行区内为 0） */
export const setGround = (fn: (e: number, n: number) => number) => {
  groundAt = fn;
};
/** 场外要素略抬高，避免与地形网格插值穿插 */
const lift = (e: number, n: number) => {
  const g = groundAt(e, n);
  return Math.abs(g) < 0.05 ? 0 : g + 1.4;
};
/** ENU(米) → 模型坐标（+X 西，+Z 北） */
const M = (e: number, n: number, up = 0): V3 => [-e, up + lift(e, n) - drop(e, n), n];
type XZ = [number, number];
const P = (e: number, n: number): XZ => [-e, n];
const enuOf = ([lon, lat]: LonLat): [number, number] => {
  const p = geoToEnu({ lon, lat, alt: 0 });
  return [p.east, p.north];
};
const ll = (p: LonLat): XZ => P(...enuOf(p));
const flat = (y: number) => (x: number, z: number) => y + lift(-x, z) - drop(x, z);
const pairs = (a: number[], from = 0): XZ[] => {
  const out: XZ[] = [];
  for (let i = from; i + 1 < a.length; i += 2) out.push(P(a[i], a[i + 1]));
  return out;
};
const open = (r: XZ[]) => (r.length > 3 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r);

/* ------------------------------ 跑道坐标系 ------------------------------ */
const R0 = enuOf(RUNWAY_ENDS[1]); // 01 端（南）
const R1 = enuOf(RUNWAY_ENDS[0]); // 19 端（北）
export const RWY_LEN = Math.hypot(R1[0] - R0[0], R1[1] - R0[1]);
const DIR = [(R1[0] - R0[0]) / RWY_LEN, (R1[1] - R0[1]) / RWY_LEN];
/** s = 距 01 端纵向米数，c = 向东偏移 */
export const rwyEnu = (s: number, c: number): [number, number] => [R0[0] + DIR[0] * s + DIR[1] * c, R0[1] + DIR[1] * s - DIR[0] * c];
const rw = (s: number, c: number, up: number) => M(...rwyEnu(s, c), up);
const WIDTH = ZPBS_ARP.runwayWidthM;

/** 跑道坐标系内的矩形标线 */
function mark(n: Node, m: MatKey, s0: number, s1: number, c0: number, c1: number, up = 0.42) {
  const k = Math.max(1, Math.ceil((s1 - s0) / 150));
  for (let i = 0; i < k; i++) {
    const a = s0 + ((s1 - s0) * i) / k, b = s0 + ((s1 - s0) * (i + 1)) / k;
    n.quad(m, rw(a, c0, up), rw(a, c1, up), rw(b, c1, up), rw(b, c0, up));
  }
}

/* 七段数码式跑道号码（高 9m，宽 3m） */
const DIGITS: Record<string, [number, number, number, number][]> = {
  "0": [[0, 0, 0.7, 9], [2.3, 0, 3, 9], [0, 0, 3, 0.9], [0, 8.1, 3, 9]],
  "1": [[1.2, 0, 2, 9], [0.4, 7, 1.2, 8]],
  "9": [[2.3, 0, 3, 9], [0, 8.1, 3, 9], [0, 4.4, 0.7, 9], [0, 4.4, 3, 5.3], [0, 0, 3, 0.9]],
};

/* ------------------------------ 飞行区 ------------------------------ */
export function airfield() {
  const n = new Node("airfield", [0, 0, 0], false);
  const L = RWY_LEN;
  const w = WIDTH / 2;
  mark(n, "shoulder", -60, L + 60, -w - 7.5, w + 7.5, 0.22);
  mark(n, "asphalt", 0, L, -w, w, 0.34);
  for (const c of [-w + 1, w - 2]) mark(n, "paintWhite", 0, L, c, c + 0.9);
  for (let s = 140; s < L - 140; s += 50) mark(n, "paintWhite", s, Math.min(s + 30, L - 140), -0.45, 0.45);
  for (const [dir, num] of [[1, "01"], [-1, "19"]] as const) {
    const at = (d: number) => (dir === 1 ? d : L - d);
    const bar = (d0: number, d1: number, c0: number, c1: number, m: MatKey = "paintWhite") =>
      mark(n, m, Math.min(at(d0), at(d1)), Math.max(at(d0), at(d1)), Math.min(c0 * dir, c1 * dir), Math.max(c0 * dir, c1 * dir));
    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) bar(6, 36, side * (2.6 + i * 3.2), side * (4.4 + i * 3.2)); // 入口“斑马线”
    num.split("").forEach((ch, i) => {
      for (const [x0, y0, x1, y1] of DIGITS[ch]) bar(48 + y0, 48 + y1, -5 + i * 7 + x0, -5 + i * 7 + x1);
    });
    for (const side of [-1, 1]) {
      bar(300, 345, side * 6, side * 12); // 瞄准点
      for (const [d, k] of [[150, 3], [450, 2], [600, 2], [750, 1]])
        for (let i = 0; i < k; i++) bar(d, d + 22.5, side * (6 + i * 3), side * (7.8 + i * 3));
      bar(70, 700, side * 3.2, side * 3.45, "rubber"); // 接地带胎痕
    }
  }

  /* 滑行道（OSM 中心线） */
  OSM_TAXIWAYS.forEach((t, i) => {
    const pts = pairs(t);
    const stand = t.length > 6 && Math.hypot(t[0] - t[t.length - 2], t[1] - t[t.length - 1]) < 90;
    if (!stand) n.ribbon("concrete", pts, 18, flat(0.26 + (i % 5) * 0.004), 60);
    n.ribbon("paintYellow", pts, 0.45, flat(0.45), 30);
  });
  /* 机坪 */
  for (const ring of [...OSM_APRON.map((a) => pairs(a)), ...Object.values(APRONS).map((a) => a.map(ll))]) {
    const r = open(ring);
    n.poly("concrete", r, flat(0.3));
    n.ribbon("paintWhite", [...r, r[0]], 0.35, flat(0.44), 40);
  }
  /* 近机位：引导线、停机 T 线、机位安全线 */
  STAND_POINTS.forEach((p) => {
    const [e, nn] = enuOf(p);
    const at = (d: number, lat = 0): XZ => P(e + DIR[1] * d - DIR[0] * -lat, nn - DIR[0] * d + DIR[1] * lat);
    n.ribbon("paintYellow", [at(-6), at(62)], 0.5, flat(0.47));
    n.ribbon("paintYellow", [at(-6, -4), at(-6, 4)], 0.7, flat(0.47));
    n.ribbon("paintRed", [at(-10, -19), at(30, -19)], 0.3, flat(0.46));
    n.ribbon("paintRed", [at(-10, 19), at(30, 19)], 0.3, flat(0.46));
    for (const lat of [-19, 19])
      for (const d of [0, 14, 28]) {
        const [x, z] = at(d, lat);
        n.cyl("vehicleYellow", [x, 0.3, z], [x, 1.1, z], 0.28, 0.04, 6, false);
      }
  });
  return n;
}

/* ------------------------------ 航站楼 ------------------------------ */
/** 影像像素（z18，99.1608–99.1646 / 25.0525–25.0492，708×679）→ ENU */
const tp = (x: number, y: number): [number, number] => enuOf([99.1608 + (x / 708) * 0.0038, 25.0525 - (y / 679) * 0.0033]);
const T = (x: number, y: number, up: number) => M(...tp(x, y), up);

function along(pts: XZ[], t: number): XZ {
  const f = t * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const k = f - i;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
}

/** 两条边线之间的曲面屋盖：west/east 为影像像素折线（北→南） */
function roof(
  n: Node,
  m: MatKey,
  west: XZ[],
  east: XZ[],
  height: (u: number, v: number) => number,
  opt: { thick?: number; bow?: number; nu?: number; nv?: number } = {},
) {
  const { thick = 1.1, bow = 16, nu = 14, nv = 28 } = opt;
  const at = (u: number, v: number, lower = 0): V3 => {
    const a = along(west, v), b = along(east, v);
    const end = bow * Math.sin(Math.PI * u) * (v < 0.5 ? (1 - 2 * v) ** 8 : -((2 * v - 1) ** 8));
    return T(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + end, height(u, v) - lower);
  };
  const grid = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => [at(i / nu, j / nv), at(i / nu, j / nv, thick)] as const));
  const up = (a: V3, b: V3, c: V3, d: V3, mat: MatKey, want: number) => {
    const u = sub(b, a), v = sub(d, a);
    const ny = u[2] * v[0] - u[0] * v[2];
    if (ny * want >= 0) n.quad(mat, a, b, c, d);
    else n.quad(mat, a, d, c, b);
  };
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
      up(a[0], b[0], c[0], d[0], m, 1);
      up(a[1], b[1], c[1], d[1], "membrane", -1);
    }
  /* 檐口封边 */
  const edge = [
    ...grid[0].map((p) => p),
    ...grid.slice(1).map((r) => r[nu]),
    ...grid[nv].slice(0, nu).reverse(),
    ...grid.slice(1, nv).map((r) => r[0]).reverse(),
  ];
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length];
    n.quad("roofEdge", a[0], a[1], b[1], b[0]);
    n.quad("roofEdge", b[0], b[1], a[1], a[0]);
  }
  return at;
}

const MAIN_W: XZ[] = [[322, 92], [300, 200], [274, 340], [246, 462], [219, 578]];
const MAIN_E: XZ[] = [[431, 110], [405, 236], [379, 360], [353, 478], [328, 598]];
const WEST_W: XZ[] = [[247, 158], [240, 248], [212, 322], [200, 382], [179, 490]];
const WEST_E: XZ[] = [[308, 172], [290, 255], [272, 338], [254, 418], [233, 497]];
const mainH = (u: number, v: number) => 16.4 + 3.4 * Math.sin(Math.PI * u) + 4.2 * Math.abs(2 * v - 1) ** 3;
const westH = (u: number, v: number) => 10.5 + 4.2 * u + 3.6 * Math.abs(2 * v - 1) ** 2;

export function terminal(lod: 0 | 1 = 0) {
  const n = new Node("terminal-t1");
  const main = roof(n, "roofMetal", MAIN_W, MAIN_E, mainH, lod ? { nu: 4, nv: 8 } : {});
  roof(n, "roofMetal", WEST_W, WEST_E, westH, lod ? { nu: 3, nv: 6, bow: 10 } : { bow: 10, nu: 10, nv: 24 });

  /* 主楼体：幕墙退进檐口 */
  const body: XZ[] = [[320, 116], [421, 130], [375, 355], [327, 578], [232, 562], [252, 460], [281, 330], [303, 200]];
  const ring = body.map(([x, y]) => P(...tp(x, y)));
  n.prism("curtain", "roofFlat", ring, 0.9, 16);
  n.prism("stone", null, body.map(([x, y]) => P(...tp(x + (x > 320 ? 1.2 : -1.2), y))), 0, 0.9);
  const hall: XZ[] = [[250, 180], [302, 188], [243, 482], [190, 478], [204, 390], [217, 320], [245, 250]];
  n.prism("curtain", "roofFlat", hall.map(([x, y]) => P(...tp(x, y))), 0, 10.4);

  /* 天窗：环梁 + 玻璃穹顶 + 放射肋 */
  for (const [x, y, r] of [[343, 255, 8.6], [324, 347, 12.4], [305, 437, 8.6]]) {
    const v = (y - 100) / 488;
    const h = mainH(0.5, v) + 0.25;
    const c = T(x, y, h);
    n.lathe("roofEdge", [[r + 0.9, -0.2], [r + 0.7, 0.9], [r, 0.9]], c, lod ? 12 : 36);
    n.lathe("skyGlass", [[r, 0.85], [r * 0.7, 1.7], [r * 0.35, 2.15], [0.05, 2.3]], c, lod ? 12 : 36, false);
    if (!lod)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        n.cyl("titanium", add(c, [Math.cos(a) * r, 0.95, Math.sin(a) * r]), add(c, [0, 2.36, 0]), 0.14, 0.14, 4, false);
      }
  }

  if (!lod) {
    /* 屋面分缝肋 */
    for (let j = 1; j < 12; j++)
      for (let i = 0; i < 8; i++) {
        const a = main(i / 8, j / 12), b = main((i + 1) / 8, j / 12);
        if (j % 1 === 0) n.cyl("titanium", add(a, [0, 0.06, 0]), add(b, [0, 0.06, 0]), 0.09, 0.09, 4, false);
      }
    /* 西翼斜天窗 */
    for (const tri of [[[243, 214], [268, 296], [259, 300]], [[248, 372], [193, 441], [202, 446]]]) {
      const pts = tri.map(([x, y]) => T(x, y, westH(0.55, (y - 165) / 325) + 0.35));
      n.face("skyGlass", pts);
      n.face("skyGlass", [...pts].reverse());
      for (let i = 0; i < 3; i++) n.cyl("titanium", pts[i], pts[(i + 1) % 3], 0.3, 0.3, 4, false);
    }
    /* 空侧 V 形钢柱 */
    for (let i = 0; i <= 14; i++) {
      const v = 0.04 + (i / 14) * 0.92;
      const [x, y] = along(MAIN_E, v);
      const base = T(x - 4, y, 0);
      for (const d of [-9, 9]) n.cyl("titanium", base, T(x - 3, y + d, mainH(0.96, v) - 1.3), 0.3, 0.2, 8);
    }
    /* 幕墙竖梃与层间挑檐 */
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let k = 0; k <= len / 8; k++) {
        const t = k / Math.ceil(len / 8);
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        n.cyl("titanium", [x, 0.9, z], [x, 16.2, z], 0.16, 0.16, 4, false);
      }
      for (const y of [6.4, 11.2]) n.cyl("roofEdge", [a[0], y, a[1]], [b[0], y, b[1]], 0.3, 0.3, 4, false);
    }
    /* 屋面机电与避雷 */
    for (const y of [140, 190, 500, 540]) {
      const v = (y - 100) / 488;
      const [x] = along(MAIN_W, v);
      n.box("steel", T(x + 30, y, mainH(0.3, v) + 0.5), [3.2, 1.1, 5], { yaw: -0.2 });
    }
  }

  /* 陆侧雨棚：十节张拉膜 + 钢柱 */
  const cw = (t: number): XZ => [205 - 64 * t, 163 + 305 * t];
  const ce = (t: number): XZ => [242 - 64 * t, 170 + 308 * t];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 + 0.004, b = (i + 1) / 10 - 0.004, c = (a + b) / 2;
    const q = (p: XZ, h: number) => T(p[0], p[1], h);
    for (const [s, t, hs, ht] of [[a, c, 6.6, 8.2], [c, b, 8.2, 6.6]]) {
      n.quad("membrane", q(cw(s), hs), q(cw(t), ht), q(ce(t), ht + 0.9), q(ce(s), hs + 0.9));
      n.quad("membrane", q(ce(s), hs + 0.8), q(ce(t), ht + 0.8), q(cw(t), ht - 0.1), q(cw(s), hs - 0.1));
    }
    if (!lod) for (const p of [cw(a), cw(b)]) n.cyl("steel", q(p, 0), q(p, 6.6), 0.2, 0.16, 6);
  }
  /* 陆侧道路高架与标识 */
  const s0 = T(200, 268, 9.2), s1 = T(172, 400, 9.2);
  const lift: V3 = [0, 3, 0];
  n.quad("sign", s1, s0, add(s0, lift), add(s1, lift), [[0, 1], [1, 1], [1, 0], [0, 0]]);
  n.quad("sign", s0, s1, add(s1, lift), add(s0, lift), [[0, 1], [1, 1], [1, 0], [0, 0]]);
  for (const t of [0.1, 0.9]) n.cyl("steel", lerp(s0, s1, t).map((v, i) => (i === 1 ? 0 : v)) as V3, lerp(s0, s1, t), 0.2, 0.2, 6);

  /* 五座登机廊桥：固定端、旋转平台、伸缩通道、驱动轮架、接机口 */
  [188, 270, 351, 432, 512].forEach((y, i) => {
    const [ex] = along(MAIN_E, (y - 110) / 488);
    const gate = T(ex - 12, y, 5.2);
    const pivot = T(ex + 22, y - 1, 5.2);
    const head = T(ex + 58, y - 9, 4.7);
    const tube = (a: V3, b: V3, w: number, h: number, m: MatKey) => {
      const d = sub(b, a);
      const yaw = Math.atan2(d[0], d[2]);
      const len = Math.hypot(d[0], d[2]);
      const c = lerp(a, b, 0.5);
      n.box(m, c, [w, h, len], { yaw });
      if (!lod) {
        n.box("glass", add(c, [0, 0.25, 0]), [w + 0.06, h * 0.36, len * 0.94], { yaw });
        for (let k = 1; k < len / 3; k++) n.box(m, add(lerp(a, b, (k * 3) / len), [0, 0.25, 0]), [w + 0.14, h * 0.4, 0.18], { yaw });
      }
      n.box("roofEdge", add(c, [0, h / 2 + 0.07, 0]), [w + 0.3, 0.14, len], { yaw });
    };
    tube(gate, pivot, 3.6, 3.1, "tankWhite");
    tube(pivot, lerp(pivot, head, 0.62), 3.2, 2.8, "roofEdge");
    tube(lerp(pivot, head, 0.55), head, 2.9, 2.5, "tankWhite");
    for (const [p, r] of [[pivot, 2.5], [head, 2]] as const) n.cyl("tankWhite", add(p, [0, -1.7, 0]), add(p, [0, 1.8, 0]), r, r, lod ? 8 : 18);
    n.box("rubber", add(head, [-2, -0.1, -0.4]), [1.1, 3, 3.4], { yaw: -0.2 });
    n.cyl("steel", [pivot[0], 0, pivot[2]], add(pivot, [0, -1.6, 0]), 0.55, 0.45, 10);
    const leg = lerp(pivot, head, 0.78);
    for (const s of [-1.3, 1.3]) {
      n.cyl("steel", [leg[0], 0.6, leg[2] + s], [leg[0], leg[1] - 1.2, leg[2] + s], 0.18, 0.18, 6);
      n.cyl("rubber", [leg[0] - 0.55, 0.55, leg[2] + s], [leg[0] + 0.55, 0.55, leg[2] + s], 0.55, 0.55, 10);
    }
    n.box("vehicleYellow", [leg[0], 0.9, leg[2]], [0.5, 0.4, 3.4]);
    n.box(i < 2 ? "lampRed" : "lampGreen", add(pivot, [0, 2.1, 0]), [0.4, 0.3, 0.4]);
  });
  return n;
}

/* ------------------------------ 塔台 ------------------------------ */
export function tower(lod: 0 | 1 = 0) {
  const n = new Node("atc-tower");
  const c = M(...enuOf(TOWER_POINT));
  const seg = lod ? 8 : 24;
  n.lathe("stucco", [[5.2, 0], [5, 4.2], [4.4, 4.4]], c, 8);
  n.lathe("membrane", [[3.7, 4.4], [3.15, 24], [3.6, 25], [5.2, 26.4]], c, seg);
  n.lathe("steel", [[5.2, 26.4], [6.6, 26.5], [6.6, 27], [5.1, 27.05]], c, seg);
  /* 管制室：外倾 15° 观察玻璃 */
  n.lathe("steelDark", [[4.4, 27], [4.4, 27.8]], c, 12);
  n.lathe("towerGlass", [[4.5, 27.8], [5.5, 31.4]], c, 12);
  n.lathe("roofEdge", [[5.6, 31.4], [6.5, 31.6], [6.4, 32.3], [3.2, 33.2], [0.05, 33.3]], c, seg);
  n.lathe("warm", [[3, 27.3], [3, 28.1], [0.05, 28.2]], c, 12);
  if (!lod) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const at = (r: number, y: number) => add(c, [Math.cos(-a) * r, y, Math.sin(-a) * r]);
      n.cyl("steelDark", at(4.52, 27.8), at(5.52, 31.4), 0.09, 0.09, 4, false);
      n.cyl("steel", at(6.45, 27), at(6.45, 28.2), 0.05, 0.05, 4);
      n.cyl("steel", at(6.45, 28.2), add(c, [Math.cos(-a - Math.PI / 6) * 6.45, 28.2, Math.sin(-a - Math.PI / 6) * 6.45]), 0.05, 0.05, 4, false);
    }
    /* 竖向采光缝 */
    for (let y = 7; y < 23; y += 3.4) n.box("glass", add(c, [-3.55 + (y - 4.4) * 0.028, y, 0]), [0.14, 2.2, 0.8]);
    for (const [x, z, h] of [[1.8, 1, 4.6], [-1.6, -1.2, 3.4], [0.4, -2.2, 2.4]]) n.cyl("steel", add(c, [x, 33, z]), add(c, [x, 33 + h, z]), 0.07, 0.03, 6);
    n.lathe("steel", [[0.3, 33.2], [0.2, 35]], c, 8);
  }
  const radar = n.child("tower-antenna", add(c, [0, 35.3, 0]));
  radar.anim = { axis: [0, 1, 0], period: 4, spin: true };
  radar.box("tankWhite", [0, 0, 0], [3.2, 0.55, 0.35]);
  n.box("lampRed", add(c, [1.8, 37.8, 1]), [0.45, 0.45, 0.45]);
  /* 附属业务用房 */
  n.box("facade", add(c, [1, 3.2, -22]), [8, 6.4, 26], { yaw: -0.206 });
  n.box("roofFlat", add(c, [1, 6.55, -22]), [8.6, 0.3, 26.6], { yaw: -0.206 });
  return n;
}

/* ------------------------------ 建筑群 ------------------------------ */
/** 主轴方向与定向包围盒 */
function frame(r: XZ[]) {
  let ang = 0, best = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best) [best, ang] = [l, Math.atan2(b[0] - a[0], b[1] - a[1])];
  }
  const ax = [Math.sin(ang), Math.cos(ang)], bx = [Math.cos(ang), -Math.sin(ang)];
  const U = r.map((p) => p[0] * ax[0] + p[1] * ax[1]), V = r.map((p) => p[0] * bx[0] + p[1] * bx[1]);
  const [u0, u1, v0, v1] = [Math.min(...U), Math.max(...U), Math.min(...V), Math.max(...V)];
  const at = (u: number, v: number, y: number): V3 => [ax[0] * u + bx[0] * v, y, ax[1] * u + bx[1] * v];
  return { yaw: ang, len: u1 - u0, wid: v1 - v0, cu: (u0 + u1) / 2, cv: (v0 + v1) / 2, at };
}

export function facilities(lod: 0 | 1 = 0) {
  const n = new Node("facilities");
  for (const b of BUILDINGS) {
    if (b.id.startsWith("t1")) continue;
    const ring = b.ring.map(ll);
    const f = frame(ring);
    const h = b.height;
    n.prism("facade", null, ring, 0, h);
    const style = b.id === "b15" ? "tile" : b.id === "b7" ? "old" : b.id === "b8" || b.id === "b9" ? "shed" : "flat";
    if (style === "tile" || style === "shed") {
      const m: MatKey = style === "tile" ? "roofTile" : "roofEdge";
      const rise = style === "tile" ? 3 : 2.2;
      const u0 = f.cu - f.len / 2 - 0.5, u1 = f.cu + f.len / 2 + 0.5;
      for (const s of [-1, 1]) {
        const v = f.cv + s * (f.wid / 2 + 0.7);
        const pts = [f.at(u0, v, h), f.at(u1, v, h), f.at(u1, f.cv, h + rise), f.at(u0, f.cv, h + rise)];
        n.face(m, pts);
        n.face(m, [...pts].reverse());
      }
      for (const u of [u0, u1]) {
        const g = [f.at(u, f.cv - f.wid / 2, h), f.at(u, f.cv + f.wid / 2, h), f.at(u, f.cv, h + rise)];
        n.face("stucco", g);
        n.face("stucco", [...g].reverse());
      }
    } else {
      n.poly("roofFlat", ring, h);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length];
        const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
        n.box("stucco", [(a[0] + c[0]) / 2, h + 0.4, (a[1] + c[1]) / 2], [0.4, 0.8, l], { yaw: Math.atan2(c[0] - a[0], c[1] - a[1]) });
      }
      if (!lod) {
        for (let k = 0; k < Math.min(5, Math.floor(f.len / 9)); k++) {
          const p = f.at(f.cu - f.len / 2 + 6 + k * 9, f.cv + (k % 2 ? 2 : -2), h + 0.65);
          n.box("steel", p, [2.4, 1.2, 3], { yaw: f.yaw });
          n.cyl("steelDark", add(p, [0, 0.6, 0]), add(p, [0, 0.8, 0]), 0.8, 0.8, 10);
        }
        n.box("stone", f.at(f.cu + f.len / 2 - 4, f.cv, h + 1.4), [4, 2.8, 4.5], { yaw: f.yaw });
      }
    }
    if (style === "old") {
      /* 老航站楼南端蓝色金属屋面（影像可见） */
      n.box("roofBlue", f.at(f.cu - f.len / 2 + 9, f.cv, h + 1.2), [f.wid + 2, 1.4, 17], { yaw: f.yaw });
    }
    if (!lod && h < 11) n.box("steelDark", f.at(f.cu, f.cv + f.wid / 2 + 0.3, 2), [0.3, 4, 5], { yaw: f.yaw });
  }
  return n;
}

/* ------------------------------ 围界与导航设施 ------------------------------ */
export function perimeter(lod: 0 | 1 = 0) {
  const n = new Node("perimeter");
  const ring = AIRFIELD_BOUNDARY.map(ll);
  ring.push(ring[0]);
  const posts = n.child("fence-posts");
  posts.cyl("steel", [0, 0, 0], [0, 2.8, 0], 0.08, 0.08, 4);
  posts.instances = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const k = Math.ceil(len / (lod ? 16 : 5));
    for (let j = 0; j < k; j++) posts.instances.push({ t: [ax + ((bx - ax) * j) / k, 0, az + ((bz - az) * j) / k] });
    n.quad("fence", [ax, 0, az], [bx, 0, bz], [bx, 2.4, bz], [ax, 2.4, az], [[0, 1.2], [len / 2, 1.2], [len / 2, 0], [0, 0]]);
  }
  n.ribbon("road", ring, 4.5, flat(0.14), 40);
  return n;
}

export function navaids() {
  const n = new Node("navaids");
  const L = RWY_LEN;
  /* 航向台天线阵（两端外侧，示意） */
  for (const s of [-190, L + 190]) {
    for (let c = -18; c <= 18; c += 3) {
      n.cyl("paintWhite", rw(s, c, 0), rw(s, c, 2.6), 0.08, 0.08, 5);
      n.box("fireRed", rw(s, c, 2.8), [0.2, 0.5, 1.4], { yaw: (ZPBS_ARP.runwayHeadingDeg * -Math.PI) / 180 });
    }
    mark(n, "concrete", s - 3, s + 3, -21, 21, 0.2);
  }
  /* 下滑台 */
  for (const s of [320, L - 320]) {
    n.cyl("paintWhite", rw(s, -105, 0), rw(s, -105, 14), 0.3, 0.2, 8);
    for (const y of [7, 10, 13]) n.box("fireRed", rw(s, -104.3, y), [0.7, 0.9, 1.8]);
    n.box("tankWhite", rw(s - 6, -108, 1.4), [3.5, 2.8, 4]);
  }
  /* PAPI */
  for (const [s, side] of [[300, 1], [L - 300, -1]])
    for (let i = 0; i < 4; i++) n.box("tankWhite", rw(s, side * (WIDTH / 2 + 15 + i * 9), 0.55), [1.2, 0.5, 0.8]);
  /* 机坪高杆灯 */
  for (const y of [150, 240, 330, 420, 525]) {
    const base = T(585 - (y - 150) * 0.21, y, 0);
    const top = add(base, [0, 22, 0]);
    n.cyl("steel", base, top, 0.32, 0.16, 8);
    n.box("steelDark", top, [0.4, 0.5, 3.6]);
    for (let i = -1; i <= 1; i++) n.box("lampWhite", add(top, [0.26, 0, i * 1.1]), [0.12, 0.36, 0.7]);
  }
  return n;
}

/* ------------------------------ 周边环境 ------------------------------ */
export function surroundings() {
  const n = new Node("surroundings", [0, 0, 0], false);
  OSM_ROADS.forEach((r, i) => n.ribbon("road", pairs(r, 1), r[0], flat(0.12 + (i % 6) * 0.006), 45));
  for (const w of OSM_WATER) {
    const ring = open(pairs(w));
    if (ring.length > 2) n.poly("water", ring, lift(-ring[0][0], ring[0][1]) + 0.1);
  }
  return n;
}

export function villages() {
  const n = new Node("osm-buildings");
  OSM_BUILDINGS.forEach((b, i) => {
    const ring = open(pairs(b));
    if (ring.length < 3) return;
    const g = lift(-ring[0][0], ring[0][1]);
    n.prism(i % 3 ? "facade" : "stucco", "massing", ring, g - 1.5, g + 6 + (i % 3) * 1.5);
  });
  return n;
}

export function vegetation() {
  const root = new Node("vegetation", [0, 0, 0], false);
  for (const conifer of [true, false]) {
    const t = tree(conifer);
    t.name = conifer ? "tree-conifer" : "tree-broadleaf";
    t.groundAo = true;
    t.instances = [];
    for (let i = 0; i < VEGETATION.length; i += 2) {
      if ((i / 2) % 2 !== (conifer ? 0 : 1)) continue;
      const e = VEGETATION[i], nn = VEGETATION[i + 1];
      const h = ((i * 2654435761) >>> 0) / 4294967296;
      t.instances.push({ t: M(e, nn), yaw: h * 6.28, s: 0.45 + h * 0.5 });
    }
    root.children.push(t);
  }
  return root;
}

/** 供引擎使用：场道与塔台关键坐标 */
export const airfieldPoint = (s: number, c: number) => rwyEnu(s, c);
export const unit = (v: V3) => mul(v, 1 / (Math.hypot(...v) || 1));
