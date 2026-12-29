/**
 * 动态目标与设备资产：民航客机、多旋翼无人机、四类鸟、场务车辆、人员、感知设备、树木。
 * 尺寸按公开的典型机型 / 物种体量比例建模（概念模型，非特定编号实物扫描）。
 */
import { addSculta } from "./sculta";
import { Node, add, lerp, type V3 } from "./kit";
import type { MatKey } from "./materials";

/* ------------------------------ 翼面 ------------------------------ */
/** 翼型放样：stations = [翼展位置, 前缘 z, 弦长, 高度 y, 相对厚度] */
function airfoil(n: Node, m: MatKey, side: number, stations: [number, number, number, number, number][], vertical = false, pts = 9) {
  const rings = stations.map(([span, le, chord, h, t]) => {
    const ring: V3[] = [];
    const profile = (k: number) => {
      const x = (1 - Math.cos((k / pts) * Math.PI)) / 2;
      return { x, th: 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4) };
    };
    const push = (x: number, th: number) => {
      const z = le - x * chord;
      ring.push(vertical ? [th * chord, span, z] : [side * span, h + th * chord, z]);
    };
    for (let k = 0; k <= pts; k++) push(profile(k).x, profile(k).th);
    for (let k = pts - 1; k > 0; k--) push(profile(k).x, -profile(k).th);
    return ring;
  });
  const flip = vertical ? false : side > 0;
  n.loft(m, rings, { capStart: true, capEnd: true, flip });
}

/* ------------------------------ 客机 ------------------------------ */
export interface AircraftSpec {
  livery: MatKey;
  length?: number;
  gear: boolean;
  lod?: 0 | 1;
}

export function aircraft({ livery, length = 37.6, gear, lod = 0 }: AircraftSpec) {
  const root = new Node("aircraft");
  const body = root.child("airframe");
  const k = length / 37.6;
  const seg = lod ? 10 : 56;
  const cy = 3.9;
  const R = 1.98;
  /* [z, 半径系数, 中心高度偏移] 机尾→机头 */
  const stations: [number, number, number][] = [
    [-18.8, 0.08, 0.95], [-17.6, 0.2, 0.85], [-15.5, 0.42, 0.62], [-13, 0.65, 0.38], [-10.4, 0.86, 0.14],
    [-7.5, 1, 0], [-2, 1, 0], [4, 1, 0], [10, 1, 0], [13.2, 0.99, -0.01], [15.2, 0.92, -0.08],
    [16.8, 0.77, -0.2], [17.9, 0.56, -0.34], [18.55, 0.33, -0.45], [18.8, 0.05, -0.5],
  ];
  /* LOD0：机身母线做 Catmull-Rom 细分，消除机头与尾锥的折线感 */
  const profile = lod ? stations : stations.flatMap((p1, i) => {
    if (i === stations.length - 1) return [p1];
    const p0 = stations[Math.max(0, i - 1)], p2 = stations[i + 1], p3 = stations[Math.min(stations.length - 1, i + 2)];
    return [0, 0.25, 0.5, 0.75].map((t) => {
      const at = (j: 0 | 1 | 2) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
      return [p1[0] + (p2[0] - p1[0]) * t, Math.min(1, Math.max(0.05, at(1))), at(2)] as [number, number, number];
    });
  });
  const rings = profile.map(([z, r, dy]) => Node.ring([0, cy + dy, z * k], R * r, R * r * 1.03, seg));
  if (lod) body.loft("hull", rings, { capStart: true, capEnd: true });
  else body.loft("fuselage", rings, { capStart: true, capEnd: true, param: true });

  if (!lod) {
    /* 驾驶舱风挡：贴合机头曲面的分块玻璃 */
    for (const [a0, a1] of [[0.62, 0.98], [1.02, 1.54], [1.6, 2.12], [2.16, 2.52]]) {
      const p = (a: number, z: number, r: number, dy: number): V3 => [Math.cos(a) * R * r * 1.012, cy + dy + Math.sin(a) * R * r * 1.042, z * k];
      body.quad("glass", p(a0, 15.55, 0.9, -0.1), p(a1, 15.55, 0.9, -0.1), p(a1, 16.75, 0.775, -0.195), p(a0, 16.75, 0.775, -0.195));
    }
    /* 翼身整流罩 */
    body.loft("wing", [-6, -4, 0, 4, 6.5].map((z, i) => Node.ring([0, 2.45, z * k], [0.5, 2.05, 2.25, 2, 0.5][i], [0.2, 0.75, 0.85, 0.7, 0.2][i], 16)));
  }

  if (!lod) {
    /* 客舱舷窗、舱门、应急出口与腰线：贴合机身椭圆截面 */
    const skin = (side: number, a: number, z: number, lift = 1.006): V3 => [side * Math.cos(a) * R * lift, cy + Math.sin(a) * R * 1.03 * lift, z * k];
    const patch = (m: MatKey, side: number, z0: number, z1: number, a0: number, a1: number, lift?: number) => {
      const q: V3[] = [skin(side, a0, z0, lift), skin(side, a0, z1, lift), skin(side, a1, z1, lift), skin(side, a1, z0, lift)];
      body.face(m, side > 0 ? q.reverse() : q);
    };
    for (const side of [-1, 1]) {
      for (let z = -9.2; z < 12.2; z += 0.56) patch("glass", side, z, z + 0.26, 0.13, 0.29);
      for (const [z, w, a0] of [[12.55, 0.86, -0.34], [-10.3, 0.86, -0.3], [-0.6, 0.55, -0.02], [0.5, 0.55, -0.02]]) {
        patch("steelDark", side, z, z + w, a0, a0 + (w > 0.7 ? 0.82 : 0.42), 1.008);
        patch("hull", side, z + 0.07, z + w - 0.07, a0 + 0.035, a0 + (w > 0.7 ? 0.785 : 0.385), 1.011);
      }
      for (let z = -10.4; z < 13; z += 2.6) patch(livery, side, z, Math.min(z + 2.6, 13), -0.13, -0.03, 1.004);
    }
    /* 机背 / 机腹刀形天线 */
    for (const [y, z] of [[cy + R * 1.03 + 0.2, 7.5], [cy + R * 1.03 + 0.2, -3], [cy - R * 1.03 - 0.18, 5]]) body.box("wing", [0, y, z * k], [0.05, 0.42, 0.34]);
  }

  for (const side of [-1, 1]) {
    /* 主翼：后掠 25°、上反、折线后缘 */
    airfoil(body, "wing", side, [
      [1.6, 4.6 * k, 6.6 * k, 2.75, 0.13],
      [6.2, 2.2 * k, 4.3 * k, 3.05, 0.11],
      [16.9, -3.55 * k, 1.55 * k, 4.0, 0.1],
    ], false, lod ? 4 : 18);
    /* 鲨鳍小翼 */
    body.loft(livery, [
      [[side * 16.9, 4.0, -3.55 * k], [side * 16.9, 4.12, -4.3 * k], [side * 16.9, 4.0, -5.1 * k], [side * 16.88, 3.94, -4.3 * k]],
      [[side * 17.55, 4.6, -4.35 * k], [side * 17.55, 4.62, -4.8 * k], [side * 17.55, 4.6, -5.3 * k], [side * 17.53, 4.58, -4.8 * k]],
      [[side * 17.85, 6.4, -5.7 * k], [side * 17.85, 6.41, -5.9 * k], [side * 17.85, 6.4, -6.1 * k], [side * 17.84, 6.39, -5.9 * k]],
    ], { flip: side > 0, capStart: true, capEnd: true });
    body.box(side > 0 ? "lampRed" : "lampGreen", [side * 17.05, 4.05, -3.7 * k], [0.22, 0.18, 0.5]);

    /* 平尾 */
    airfoil(body, "wing", side, [
      [0.6, -13.2 * k, 4.1 * k, 4.55, 0.1],
      [6.2, -16.6 * k, 1.5 * k, 5.05, 0.09],
    ], false, lod ? 4 : 8);

    /* 发动机短舱：唇口、外罩、尾喷、风扇 */
    const ex = side * 5.75, ey = 2.0, ez = 3.0 * k;
    const nac = (z: number, r: number) => Node.ring([ex, ey, ez + z], r, r, lod ? 8 : 40);
    body.loft(livery, [nac(-1.5, 0.85), nac(-0.4, 1.12), nac(0.9, 1.18), nac(1.65, 1.1)]);
    body.loft("titanium", [nac(1.65, 1.1), nac(1.9, 1.02), nac(1.92, 0.93)]);
    body.loft("intake", [nac(1.92, 0.93), nac(1.2, 0.86)]);
    body.loft("steelDark", [nac(-2.5, 0.55), nac(-1.5, 0.85)], { capStart: true });
    body.cyl("titanium", [ex, ey, ez - 2.4], [ex, ey, ez - 3.2], 0.36, 0.05, 10);
    if (!lod) {
      const fan = root.child(`fan${side}`, [ex, ey, ez + 1.25]);
      fan.anim = { axis: [0, 0, 1], period: 0.5, spin: true };
      fan.cyl("titanium", [0, 0, 0], [0, 0, 0.55], 0.26, 0.02, 12);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        fan.box("steel", [Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0], [0.62, 0.1, 0.04], { roll: a });
      }
      /* 短舱挂架与襟翼滑轨整流罩 */
      body.box("wing", [ex, 2.95, 2.0 * k], [0.34, 0.8, 3.4]);
      for (const [x, z, y] of [[3.6, 0.2, 2.65], [8.6, -2.1, 3.0], [12.2, -3.5, 3.4]])
        body.loft("wing", [1.6, 0.6, -0.8, -2].map((dz, i) => Node.ring([side * x, y, z * k + dz], [0.03, 0.22, 0.2, 0.02][i], [0.03, 0.28, 0.22, 0.02][i], 8)).reverse());
    }
  }
  /* 垂尾 + 背鳍 */
  airfoil(body, livery, 1, [
    [5.4, -11.0 * k, 6.4 * k, 0, 0.09],
    [11.9, -15.9 * k, 2.3 * k, 0, 0.08],
  ], true, lod ? 4 : 10);
  body.box("lampRed", [0, cy - R - 0.05, -1], [0.25, 0.15, 0.25]);
  body.box("lampWhite", [0, 4.75, -18.9 * k], [0.14, 0.14, 0.14]);

  if (gear) {
    const g = root.child("gear");
    const wheel = (x: number, y: number, z: number, r: number, w: number) => {
      g.cyl("rubber", [x - w / 2, y, z], [x + w / 2, y, z], r, r, lod ? 8 : 18);
      if (!lod) g.cyl("rim", [x - w / 2 - 0.02, y, z], [x + w / 2 + 0.02, y, z], r * 0.5, r * 0.5, 10);
    };
    for (const [x, z, r] of [[0, 13.2 * k, 0.4], [-3.8, -1.0 * k, 0.58], [3.8, -1.0 * k, 0.58]]) {
      g.cyl("steel", [x, r, z], [x, 2.6, z], 0.13, 0.19, 8);
      g.cyl("steel", [x - 0.45, r, z], [x + 0.45, r, z], 0.08, 0.08, 6);
      wheel(x - 0.34, r, z, r, 0.34);
      wheel(x + 0.34, r, z, r, 0.34);
      if (!lod) g.box("hull", [x + (x === 0 ? 0.55 : Math.sign(x) * 0.35), 1.7, z], [0.08, 1.2, 1.1]);
    }
  }
  return root;
}

/* ------------------------------ 多旋翼无人机（轴距 0.9 m） ------------------------------ */
export function drone() {
  const root = new Node("uav");
  const b = root.child("frame");
  b.loft("droneShell", [-0.3, -0.24, -0.08, 0.12, 0.26, 0.32].map((z, i) => Node.ring([0, 0.3, z], [0.04, 0.14, 0.18, 0.17, 0.11, 0.03][i], [0.02, 0.06, 0.09, 0.085, 0.055, 0.015][i], 18)), { capStart: true, capEnd: true });
  b.box("carbon", [0, 0.4, -0.08], [0.18, 0.06, 0.28]);
  b.cyl("plastic", [0, 0.43, 0.06], [0, 0.48, 0.06], 0.05, 0.035, 12);
  /* 云台相机 */
  b.cyl("carbon", [0, 0.22, 0.2], [0, 0.14, 0.22], 0.018, 0.018, 8);
  b.box("plastic", [0, 0.11, 0.23], [0.13, 0.1, 0.11]);
  b.cyl("glass", [0, 0.11, 0.28], [0, 0.11, 0.31], 0.038, 0.034, 16);
  let i = 0;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const tip: V3 = [sx * 0.46, 0.34, sz * 0.4];
      b.cyl("carbon", [sx * 0.1, 0.31, sz * 0.14], tip, 0.028, 0.022, 10);
      b.cyl("plastic", add(tip, [0, -0.05, 0]), add(tip, [0, 0.07, 0]), 0.055, 0.048, 14);
      b.box(sz > 0 ? "lampRed" : "lampGreen", add(tip, [0, -0.07, 0]), [0.035, 0.025, 0.035]);
      const rotor = root.child(`rotor${i}`, add(tip, [0, 0.095, 0]));
      rotor.anim = { axis: [0, i++ % 2 ? -1 : 1, 0], period: 0.34, spin: true };
      rotor.cyl("steel", [0, -0.02, 0], [0, 0.015, 0], 0.014, 0.01, 8);
      for (const d of [-1, 1]) rotor.box("carbon", [d * 0.145, 0, 0], [0.26, 0.008, 0.038], { pitch: d * 0.14 });
      rotor.lathe("rotorBlur", [[0.02, 0.004], [0.28, 0.005]], [0, 0, 0], 24);
    }
  for (const sx of [-1, 1]) {
    b.cyl("carbon", [sx * 0.11, 0.27, 0.02], [sx * 0.2, 0.01, 0.04], 0.014, 0.014, 8);
    b.cyl("carbon", [sx * 0.2, 0.01, -0.18], [sx * 0.2, 0.01, 0.22], 0.015, 0.015, 8);
  }
  return root;
}

/* ------------------------------ 鸟类 ------------------------------ */
export type Species = "crane" | "egret" | "buteo" | "pigeon";

interface BirdSpec {
  span: number; body: number; girth: number; neck: number; legs: number; chord: number; fingers: number; tailFan: number;
  main: MatKey; under: MatKey; flight: MatKey; bill: number; period: number;
}

export const BIRDS: Record<Species, BirdSpec> = {
  crane: { span: 2.2, body: 0.55, girth: 0.14, neck: 0.42, legs: 0.62, chord: 0.36, fingers: 6, tailFan: 0.1, main: "craneGrey", under: "craneGrey", flight: "featherDark", bill: 0.12, period: 1.3 },
  egret: { span: 1.5, body: 0.42, girth: 0.09, neck: 0.16, legs: 0.5, chord: 0.3, fingers: 4, tailFan: 0.08, main: "featherWhite", under: "featherWhite", flight: "featherWhite", bill: 0.13, period: 1.1 },
  buteo: { span: 1.3, body: 0.42, girth: 0.11, neck: 0.05, legs: 0, chord: 0.29, fingers: 5, tailFan: 0.2, main: "featherBrown", under: "featherBuff", flight: "featherDark", bill: 0.04, period: 1.8 },
  pigeon: { span: 0.68, body: 0.26, girth: 0.07, neck: 0.04, legs: 0, chord: 0.15, fingers: 0, tailFan: 0.09, main: "featherSlate", under: "craneGrey", flight: "featherDark", bill: 0.02, period: 0.5 },
};

export function bird(species: Species, lod: 0 | 1 = 0) {
  const s = BIRDS[species];
  const root = new Node("bird");
  const b = root.child("body");
  const L = s.body, G = s.girth;
  const seg = lod ? 6 : 14;
  b.loft(s.main, [[-0.55, 0.12], [-0.36, 0.55], [-0.08, 0.98], [0.2, 1], [0.4, 0.66], [0.5, 0.34]].map(([z, r]) => Node.ring([0, 0, z * L], G * r, G * r * 0.9, seg)), { capStart: true });
  /* 颈与头 */
  const head: V3 = [0, G * 0.35, L * 0.5 + s.neck];
  b.cyl(species === "crane" ? "featherDark" : s.main, [0, 0.01, L * 0.46], head, G * 0.36, G * 0.24, lod ? 5 : 9);
  b.loft(s.main, [[-1, 0.3], [-0.4, 1], [0.5, 0.85], [1.1, 0.2]].map(([z, r]) => Node.ring(add(head, [0, 0, z * G * 0.45]), G * 0.36 * r, G * 0.36 * r, lod ? 6 : 10)), { capStart: true, capEnd: true });
  if (species === "crane" && !lod) {
    b.box("lampRed", add(head, [0, G * 0.34, 0.01]), [G * 0.3, G * 0.12, G * 0.45]);
    b.box("featherWhite", add(head, [0, 0.0, -s.neck * 0.3]), [G * 0.6, G * 0.2, s.neck * 0.45]);
  }
  b.cyl("beak", add(head, [0, -0.005, G * 0.45]), add(head, [0, -0.02, G * 0.45 + s.bill]), G * 0.12, 0.003, 6);
  /* 尾羽扇 */
  const tz = -L * 0.45;
  b.face(species === "crane" ? "featherDark" : s.main, [
    [G * 0.3, 0.01, tz], [s.tailFan, 0, tz - L * 0.34], [0, 0.005, tz - L * 0.42], [-s.tailFan, 0, tz - L * 0.34], [-G * 0.3, 0.01, tz],
  ]);
  if (s.legs && !lod)
    for (const x of [-0.035, 0.035]) {
      b.cyl("featherDark", [x, -G * 0.5, -L * 0.2], [x, -G * 0.75, -L * 0.45 - s.legs], 0.011, 0.008, 5);
      b.cyl("featherDark", [x, -G * 0.75, -L * 0.45 - s.legs], [x, -G * 0.8, -L * 0.45 - s.legs - 0.09], 0.008, 0.002, 4);
    }

  /* 双关节翅膀：内翼 + 外翼（带初级飞羽分指） */
  const half = s.span / 2 - G * 0.7;
  const c = s.chord;
  for (const side of [-1, 1]) {
    const inner = root.child(`wing${side}`, [side * G * 0.7, G * 0.25, L * 0.08]);
    inner.anim = { axis: [0, 0, side], period: s.period, amp: 0.45, offset: 0.08, phase: 0 };
    const x1 = side * half * 0.46;
    inner.face(s.main, [[0, 0, c * 0.55], [x1, 0.025, c * 0.48], [x1, 0.015, -c * 0.12], [0, 0, -c * 0.1]]);
    inner.face(s.flight, [[0, 0, -c * 0.1], [x1, 0.015, -c * 0.12], [x1, 0, -c * 0.52], [0, -0.005, -c * 0.45]]);
    if (!lod) inner.cyl(s.under, [0, -0.008, c * 0.5], [x1, 0.015, c * 0.45], c * 0.07, c * 0.045, 6);
    const outer = inner.child(`tip${side}`, [x1, 0.02, 0]);
    outer.anim = { axis: [0, 0, side], period: s.period, amp: 0.38, offset: -0.04, phase: -1.1 };
    const x2 = side * half * 0.54;
    const mid = side * half * 0.32;
    outer.face(s.main, [[0, 0, c * 0.48], [mid, 0, c * 0.36], [mid, -0.003, -c * 0.1], [0, -0.005, -c * 0.12]]);
    outer.face(s.flight, [[0, -0.005, -c * 0.12], [mid, -0.003, -c * 0.1], [mid, -0.01, -c * 0.44], [0, -0.02, -c * 0.52]]);
    if (!s.fingers || lod) outer.face(s.flight, [[mid, 0, c * 0.36], [x2, 0, -c * 0.12], [mid, -0.01, -c * 0.44]]);
    else
      for (let i = 0; i < s.fingers; i++) {
        const t = i / s.fingers;
        const z0 = c * (0.36 - 0.8 * t), z1 = z0 - (c * 0.8) / s.fingers;
        const reach = 1 - Math.abs(t - 0.25) * 0.45;
        const tip: V3 = [mid + (x2 - mid) * reach, 0.012 - t * 0.02, z0 - c * (0.18 + t * 0.55)];
        outer.face(s.flight, [[mid, 0, z0], tip, lerp([mid, -0.004, z1], tip, 0.08), [mid, -0.006, z1 + 0.006]]);
      }
  }
  return root;
}

/* ------------------------------ 场务车辆 ------------------------------ */
export type VehicleKind = "fire" | "fuel" | "patrol" | "follow";

export function vehicle(kind: VehicleKind, lod: 0 | 1 = 0) {
  const root = new Node("vehicle");
  const b = root.child("chassis");
  const paint: MatKey = kind === "fire" ? "fireRed" : kind === "follow" ? "vehicleYellow" : kind === "patrol" ? "vehicleBlue" : "tankWhite";
  const heavy = kind === "fire" || kind === "fuel";
  const len = kind === "fire" ? 11 : kind === "fuel" ? 9.6 : kind === "patrol" ? 5.4 : 4.8;
  const w = heavy ? 2.9 : 1.95;
  const r = heavy ? 0.68 : 0.4;
  const axles = kind === "fire" ? [len * 0.33, -len * 0.16, -len * 0.34] : kind === "fuel" ? [len * 0.34, -len * 0.18, -len * 0.33] : [len * 0.31, -len * 0.3];
  b.box("steelDark", [0, r + 0.12, 0], [w * 0.86, 0.34, len * 0.96]);
  for (const z of axles)
    for (const sx of [-1, 1]) {
      const x = sx * (w / 2 - 0.16);
      if (lod) b.cyl("rubber", [x - 0.2, r, z], [x + 0.2, r, z], r, r, 8);
      else {
        /* 胎肩倒角 + 轮毂 + 螺栓 */
        b.cyl("rubber", [x - 0.14, r, z], [x + 0.14, r, z], r, r, 32, false);
        for (const s of [-1, 1]) b.cyl("rubber", [x + s * 0.14, r, z], [x + s * 0.21, r, z], r, r * 0.86, 32);
      }
      if (!lod) {
        b.cyl("rim", [x + sx * 0.21, r, z], [x + sx * 0.235, r, z], r * 0.6, r * 0.52, 24);
        b.cyl("steelDark", [x + sx * 0.235, r, z], [x + sx * 0.28, r, z], r * 0.17, r * 0.12, 12);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2, by = r + Math.sin(a) * r * 0.34, bz = z + Math.cos(a) * r * 0.34;
          b.cyl("steel", [x + sx * 0.23, by, bz], [x + sx * 0.255, by, bz], 0.028, 0.028, 6);
        }
        b.box(heavy ? "steelDark" : paint, [x, r * 2 + 0.07, z], [0.5, 0.1, r * 2.2]);
      }
    }
  /* 驾驶室：梯形截面放样 */
  const cab = (z0: number, z1: number, y0: number, h: number, slope: number) => {
    const sec = (z: number, top: number): V3[] => [[-w / 2, y0, z], [w / 2, y0, z], [w / 2, y0 + top * 0.55, z], [w * 0.43, y0 + top, z], [-w * 0.43, y0 + top, z], [-w / 2, y0 + top * 0.55, z]];
    b.loft(paint, [sec(z0, h), sec(z1 - slope, h), sec(z1, h * 0.56)].map((q) => q), { capStart: true, capEnd: true });
    b.quad("glass", [w * 0.4, y0 + h * 0.6, z1 - slope * 0.1 + 0.02], [w * 0.38, y0 + h * 0.93, z1 - slope * 0.82 + 0.03], [-w * 0.38, y0 + h * 0.93, z1 - slope * 0.82 + 0.03], [-w * 0.4, y0 + h * 0.6, z1 - slope * 0.1 + 0.02]);
    for (const sx of [-1, 1]) b.box("glass", [sx * (w * 0.47), y0 + h * 0.75, (z0 + z1 - slope) / 2], [0.06, h * 0.26, (z1 - slope - z0) * 0.82], { roll: sx * 0.12 });
  };
  const beacon = (y: number, z: number, m: MatKey) => {
    b.box("steelDark", [0, y, z], [w * 0.55, 0.08, 0.28]);
    for (const x of [-1, 1]) b.box(m, [x * w * 0.2, y + 0.11, z], [w * 0.14, 0.14, 0.24]);
    const spin = root.child("beacon", [0, y + 0.14, z]);
    spin.anim = { axis: [0, 1, 0], period: 1, spin: true };
    spin.box(m, [0, 0.02, 0], [0.34, 0.1, 0.1]);
  };
  const floor = r + 0.28;
  if (heavy) {
    cab(len * 0.2, len * 0.5, floor, 2.15, 0.7);
    beacon(floor + 2.2, len * 0.27, kind === "fire" ? "lampRed" : "lampAmber");
  }
  if (kind === "fire") {
    if (lod) b.box("fireRed", [0, floor + 0.95, -1.6], [w, 1.9, 7]);
    else b.rbox("fireRed", [0, floor + 0.95, -1.6], [w, 1.9, 7], 0.3, 6);
    for (let i = 0; i < 4; i++)
      for (const sx of [-1, 1]) {
        b.box("steel", [sx * (w / 2 + 0.01), floor + 0.85, -4.3 + i * 1.72], [0.04, 1.35, 1.5]);
        if (!lod) for (let y = 0.35; y < 1.4; y += 0.17) b.box("steelDark", [sx * (w / 2 + 0.035), floor + y + 0.04, -4.3 + i * 1.72], [0.012, 0.022, 1.42]);
        b.box("steelDark", [sx * (w / 2 + 0.05), floor + 0.3, -4.3 + i * 1.72], [0.05, 0.08, 0.5]);
      }
    b.box("tankWhite", [0, floor + 0.2, -1.6], [w + 0.04, 0.18, 7.02]);
    b.cyl("steel", [0, floor + 1.9, 0.6], [0, floor + 2.45, 0.6], 0.3, 0.24, 12);
    b.cyl("titanium", [0, floor + 2.4, 0.6], [0, floor + 2.7, 2.5], 0.16, 0.09, 10);
    for (const x of [-0.9, 0.9]) b.cyl("steel", [x, floor + 2.02, -4.6], [x, floor + 2.02, -0.6], 0.06, 0.06, 6);
  } else if (kind === "fuel") {
    b.loft("tankWhite", [-4.7, -4.45, 1.4, 1.65].map((z, i) => Node.ring([0, floor + 1.05, z], i % 3 ? 1.38 : 0.9, i % 3 ? 1.05 : 0.7, lod ? 10 : 24)), { capStart: true, capEnd: true });
    for (const z of [-3.6, -1.6, 0.4]) {
      b.loft("steel", [z, z + 0.12].map((q) => Node.ring([0, floor + 1.05, q], 1.41, 1.08, lod ? 10 : 24)));
      b.cyl("steel", [0, floor + 2.08, z + 0.8], [0, floor + 2.25, z + 0.8], 0.3, 0.3, 12);
    }
    b.box("paintRed", [0, floor + 1.05, -1.6], [2.8, 0.2, 5]);
    b.box("steelDark", [0, floor + 0.3, -4.9], [2.4, 0.9, 0.3]);
  } else {
    const hood = kind === "patrol" ? 0.55 : 0.62;
    if (lod) b.box(paint, [0, floor + 0.32, 0], [w, 0.66, len]);
    else b.rbox(paint, [0, floor + 0.32, 0], [w, 0.66, len], 0.2, 5);
    cab(kind === "patrol" ? -0.3 : -len * 0.46, len * 0.5 - len * hood * 0.34, floor + 0.62, 0.98, 0.72);
    beacon(floor + 1.66, 0.2, "lampAmber");
    for (const sx of [-1, 1]) {
      b.box("lampWhite", [sx * w * 0.33, floor + 0.45, len / 2 + 0.01], [0.38, 0.16, 0.05]);
      b.box("lampRed", [sx * w * 0.38, floor + 0.45, -len / 2 - 0.01], [0.24, 0.2, 0.05]);
    }
    if (kind === "follow")
      for (let i = 0; i < 8; i++)
        for (const sx of [-1, 1]) b.box(i % 2 ? "plastic" : "paintWhite", [sx * (w / 2 + 0.012), floor + 0.34, -len * 0.44 + i * 0.6], [0.02, 0.26, 0.6]);
    else {
      /* 定向声波驱鸟阵列 */
      for (const sx of [-1, 1]) b.box("steel", [sx * w * 0.46, floor + 0.85, -1.7], [0.08, 0.4, 1.6]);
      b.cyl("steel", [0, floor + 0.6, -1.7], [0, floor + 1.55, -1.7], 0.1, 0.08, 8);
      b.cyl("tankWhite", [0, floor + 1.75, -1.85], [0, floor + 1.78, -1.55], 0.42, 0.72, lod ? 8 : 16);
      b.cyl("intake", [0, floor + 1.78, -1.56], [0, floor + 1.78, -1.5], 0.62, 0.62, lod ? 8 : 16);
    }
  }
  if (!lod) {
    /* 保险杠、后视镜、灯组与反光条 */
    const front = heavy ? len * 0.5 : len / 2;
    const mirrorZ = heavy ? front - 0.45 : front - len * (kind === "patrol" ? 0.55 : 0.62) * 0.34 - 0.2;
    const mirrorY = floor + (heavy ? 1.5 : 1.15);
    b.box("steelDark", [0, floor - 0.02, front + 0.08], [w * 0.98, 0.3, 0.22]);
    b.box("steelDark", [0, floor - 0.02, -len / 2 - 0.06], [w * 0.96, 0.24, 0.18]);
    for (const sx of [-1, 1]) {
      b.cyl("steelDark", [sx * w * 0.48, mirrorY, mirrorZ], [sx * (w / 2 + 0.26), mirrorY + 0.12, mirrorZ + 0.08], 0.03, 0.03, 6);
      b.box("steelDark", [sx * (w / 2 + 0.29), mirrorY + 0.12, mirrorZ + 0.08], [0.1, heavy ? 0.46 : 0.24, 0.16]);
      b.box("paintWhite", [sx * (w / 2 + 0.015), floor + 0.08, -len * 0.04], [0.02, 0.09, len * 0.78]);
      if (heavy) {
        b.box("lampWhite", [sx * w * 0.34, floor + 0.28, front + 0.04], [0.34, 0.16, 0.05]);
        b.box("lampRed", [sx * w * 0.4, floor + 0.28, -len / 2 - 0.08], [0.2, 0.22, 0.05]);
      }
    }
    if (kind === "fire") {
      for (const x of [-0.34, 0.34]) b.cyl("titanium", [x, floor + 2.12, -4.9], [x, floor + 2.12, 0.1], 0.04, 0.04, 6);
      for (let z = -4.7; z < 0; z += 0.42) b.cyl("titanium", [-0.34, floor + 2.12, z], [0.34, floor + 2.12, z], 0.025, 0.025, 5);
    }
  }
  return root;
}

/* ------------------------------ 地面人员（1.75 m） ------------------------------ */
export function person() {
  const root = new Node("person");
  for (const side of [-1, 1]) {
    const leg = root.child(`leg${side}`, [side * 0.11, 0.9, 0]);
    leg.anim = { axis: [1, 0, 0], period: 1.1, amp: side * 0.42 };
    leg.cyl("cloth", [0, 0, 0], [0, -0.82, 0], 0.095, 0.065, 9);
    leg.box("rubber", [0, -0.86, 0.05], [0.13, 0.09, 0.28]);
    const arm = root.child(`arm${side}`, [side * 0.27, 1.45, 0]);
    arm.anim = { axis: [1, 0, 0], period: 1.1, amp: -side * 0.36 };
    arm.cyl("hiVis", [0, 0, 0], [side * 0.04, -0.32, 0], 0.065, 0.05, 8);
    arm.cyl("cloth", [side * 0.04, -0.32, 0], [side * 0.06, -0.62, 0.02], 0.048, 0.036, 8);
  }
  const t = root.child("torso");
  t.loft("hiVis", [[0.88, 0.17, 0.11], [1.15, 0.18, 0.12], [1.4, 0.23, 0.14], [1.52, 0.14, 0.1]].map(([y, rx, rz]) =>
    Array.from({ length: 12 }, (_, i) => [Math.cos((-i / 12) * Math.PI * 2) * rx, y, Math.sin((-i / 12) * Math.PI * 2) * rz] as V3)), { capStart: true, capEnd: true });
  t.lathe("paintWhite", [[0.19, 1.12], [0.19, 1.17]], [0, 0, 0], 12);
  t.lathe("skin", [[0.05, 1.5], [0.11, 1.6], [0.1, 1.68]], [0, 0, 0], 10, false);
  t.lathe("tankWhite", [[0.15, 1.66], [0.13, 1.74], [0.08, 1.79], [0.001, 1.81]], [0, 0, 0], 12, false);
  return root;
}

/* ------------------------------ 感知设备 ------------------------------ */
export type SensorKind = "radar" | "eo_ir" | "adsb" | "acoustic" | "perimeter" | "weather" | "bs5g";

function lattice(n: Node, h: number, base: number, top: number, lod: number) {
  const at = (i: number, t: number): V3 => {
    const r = base + (top - base) * t;
    return [(i === 0 || i === 3 ? -1 : 1) * r, h * t, (i < 2 ? -1 : 1) * r];
  };
  const levels = lod ? 2 : Math.ceil(h / 2.2);
  for (let i = 0; i < 4; i++) {
    n.cyl("steel", at(i, 0), at(i, 1), 0.11, 0.08, 6);
    for (let k = 0; k < levels; k++) {
      const a = k / levels, b = (k + 1) / levels;
      n.cyl("steel", at(i, b), at((i + 1) % 4, b), 0.04, 0.04, 4, false);
      n.cyl("steel", at(i, a), at((i + 1) % 4, b), 0.035, 0.035, 4, false);
    }
  }
}

export function sensor(kind: SensorKind, status: "statusOk" | "statusWarn", lod: 0 | 1 = 0) {
  const root = new Node(`sensor-${kind}`);
  if (kind === "bs5g" && !lod) {
    addSculta(root.child("mount"), "bs5g");
    return root;
  }
  const b = root.child("mount");
  b.lathe("concrete", [[3, 0], [3, 0.3], [0.01, 0.31]], [0, 0, 0], lod ? 8 : 20);
  b.box("tankWhite", [2, 0.95, 0], [0.9, 1.3, 1.3]);
  b.box(status, [2.47, 1.35, 0], [0.04, 0.12, 0.6]);
  if (kind === "radar") {
    lattice(b, 12, 1.6, 0.8, lod);
    b.box("steelDark", [0, 12.15, 0], [2.4, 0.3, 2.4]);
    b.cyl("tankWhite", [0, 12.3, 0], [0, 13.1, 0], 0.55, 0.42, 16);
    const head = root.child("antenna", [0, 14.2, 0]);
    if (status === "statusOk") head.anim = { axis: [0, 1, 0], period: 3, spin: true };
    head.box("tankWhite", [0, 0, 0], [2.6, 2.1, 0.32]);
    head.box("plastic", [0, 0, 0.17], [2.35, 1.86, 0.04]);
    if (!lod) for (let i = 0; i < 7; i++) head.box("steel", [0, -0.78 + i * 0.26, 0.2], [2.25, 0.025, 0.02]);
    head.box("steel", [0, -0.2, -0.35], [0.5, 0.8, 0.45]);
    b.lathe(status, [[0.6, 12.5], [0.6, 12.68]], [0, 0, 0], 16);
  } else if (kind === "eo_ir") {
    b.cyl("steel", [0, 0.3, 0], [0, 10, 0], 0.28, 0.16, 12);
    b.cyl("tankWhite", [0, 10, 0], [0, 10.4, 0], 0.34, 0.34, 14);
    b.box("tankWhite", [0, 10.95, 0], [0.8, 0.9, 0.7]);
    for (const x of [-0.62, 0.62]) {
      b.cyl("tankWhite", [x, 11.05, -0.4], [x, 11.05, 0.45], 0.27, 0.27, 16);
      b.cyl("glass", [x, 11.05, 0.45], [x, 11.05, 0.5], 0.2, 0.2, 16);
    }
    b.lathe(status, [[0.3, 9.6], [0.3, 9.8]], [0, 0, 0], 14);
  } else if (kind === "adsb") {
    b.cyl("steel", [0, 0.3, 0], [0, 12, 0], 0.18, 0.1, 10);
    b.cyl("tankWhite", [0, 12, 0], [0, 15.2, 0], 0.08, 0.06, 10);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const x = Math.cos(a) * 0.9, z = Math.sin(a) * 0.9;
      b.cyl("steel", [0, 10.5, 0], [x, 11, z], 0.04, 0.04, 6);
      b.cyl("tankWhite", [x, 11, z], [x, 12.4, z], 0.05, 0.05, 8);
      b.cyl("steel", [x * 2.6, 0.3, z * 2.6], [0, 9, 0], 0.02, 0.02, 4);
    }
    b.lathe(status, [[0.2, 11.7], [0.2, 11.9]], [0, 0, 0], 12);
  } else if (kind === "acoustic") {
    b.cyl("steel", [0, 0.3, 0], [0, 6, 0], 0.22, 0.18, 10);
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = i === 6 ? 0 : Math.cos(a) * 0.82, y = 6.8 + (i === 6 ? 0 : Math.sin(a) * 0.82);
      b.cyl("tankWhite", [x, y, -0.15], [x, y, 0.3], 0.18, 0.42, lod ? 8 : 14);
      b.cyl("intake", [x, y, 0.3], [x, y, 0.33], 0.36, 0.36, lod ? 8 : 14);
    }
    b.box(status, [0, 5.5, 0.25], [0.5, 0.14, 0.06]);
  } else if (kind === "perimeter") {
    for (const x of [-6, -3, 3, 6]) {
      b.cyl("steel", [x, 0, 0], [x, 3.2, 0], 0.07, 0.07, 8);
      b.box(status, [x, 3.3, 0], [0.16, 0.16, 0.16]);
    }
    for (const y of [1, 1.8, 2.6]) b.cyl("steelDark", [-6, y, 0], [6, y, 0], 0.025, 0.025, 4);
    b.cyl("steel", [0, 0.3, 0], [0, 5.5, 0], 0.12, 0.1, 8);
    b.box("tankWhite", [0, 5.6, 0.15], [0.35, 0.3, 0.6]);
  } else if (kind === "weather") {
    b.cyl("paintWhite", [0, 0.3, 0], [0, 7, 0], 0.09, 0.07, 8);
    for (let i = 0; i < 5; i++) b.cyl(i % 2 ? "paintWhite" : "fireRed", [i * 0.55, 6.8 - i * 0.05, 0], [(i + 1) * 0.55, 6.75 - i * 0.05, 0], 0.42 - i * 0.055, 0.365 - i * 0.055, 12, false);
  } else {
    /* 5G-A 通感基站：单管塔 + 三扇区 AAU */
    b.cyl("steel", [0, 0.3, 0], [0, 34, 0], 0.62, 0.3, lod ? 8 : 16);
    for (const y of [28, 33]) b.lathe("steelDark", [[1.1, y], [1.1, y + 0.14]], [0, 0, 0], 16);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const dir: V3 = [Math.sin(a), 0, Math.cos(a)];
      const at = (d: number, y: number): V3 => [dir[0] * d, y, dir[2] * d];
      for (const y of [28.1, 33.1]) b.cyl("steel", at(0.3, y), at(1.45, y), 0.05, 0.05, 5);
      b.box("tankWhite", at(1.55, 33), [0.75, 1.5, 0.24], { yaw: a });
      b.box("paintWhite", at(1.5, 28.6), [0.36, 2.3, 0.2], { yaw: a });
    }
    b.cyl("tankWhite", [0, 34, 0], [0, 35.4, 0], 0.08, 0.04, 8);
    b.lathe(status, [[0.4, 30.4], [0.4, 30.75]], [0, 0, 0], 16);
    b.box("lampRed", [0, 35.55, 0], [0.22, 0.22, 0.22]);
  }
  return root;
}

/* ------------------------------ 树木（实例化原型） ------------------------------ */
export function tree(conifer: boolean) {
  const n = new Node("tree");
  n.cyl("bark", [0, 0, 0], [0, 2.4, 0], 0.22, 0.14, 5, false);
  if (conifer) n.lathe("leaf", [[0.3, 1.6], [2.1, 2.3], [0.05, 7.6]], [0, 0, 0], 7);
  else n.lathe("leafLight", [[0.4, 1.9], [2.2, 3.1], [2.5, 4.3], [1.6, 5.5], [0.05, 6.1]], [0, 0, 0], 7, false);
  return n;
}
