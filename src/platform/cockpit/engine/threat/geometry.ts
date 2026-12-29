/**
 * 瞄点几何：全部在单位坐标系（X 东 / Y 北 / Z 上，半径 = 1）中定义，
 * 由 modelMatrix 统一做「落位 + 屏幕稳定缩放 + 旋转」，动画过程中不重建几何。
 */
export type V3 = [number, number, number];
export type Path = V3[];

const TAU = Math.PI * 2;
const rad = (d: number) => (d * Math.PI) / 180;

/** 方位角（自正北顺时针，度）→ 水平面坐标 */
export const polar = (r: number, deg: number, z = 0): V3 => [r * Math.sin(rad(deg)), r * Math.cos(rad(deg)), z];

export function arc(r: number, from: number, to: number, z = 0): Path {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 5));
  return Array.from({ length: n + 1 }, (_, i) => polar(r, from + ((to - from) * i) / n, z));
}

export const circle = (r: number, z = 0) => arc(r, 0, 360, z);

/** 等分断环：count 段，每段之间留 gap 度 */
export function brokenRing(r: number, count: number, gap: number, offset = 0, z = 0): Path[] {
  const span = 360 / count;
  return Array.from({ length: count }, (_, i) => arc(r, offset + i * span + gap / 2, offset + (i + 1) * span - gap / 2, z));
}

/** 方位刻度：每 step 度一根，major 倍数处加长 */
export function ticks(r: number, step: number, len: number, major: number, z = 0): Path[] {
  return Array.from({ length: 360 / step }, (_, i) => {
    const d = i * step;
    return [polar(r, d, z), polar(r - (d % major === 0 ? len * 2.2 : len), d, z)];
  });
}

/** 正北指示楔形 */
export const northNotch = (r: number, z = 0): Path => [polar(r + 0.05, -6, z), polar(r + 0.2, 0, z), polar(r + 0.05, 6, z), polar(r + 0.05, -6, z)];

/** 立体锁定框的角件：half 为半边长，z0..z1 为高度范围；每个角三条短边 */
export function cageCorners(half: number, z0: number, z1: number, len = 0.34): Path[] {
  const out: Path[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const [z, sz] of [[z0, 1], [z1, -1]]) {
        const c: V3 = [sx * half, sy * half, z];
        out.push([[c[0] - sx * len, c[1], z], c, [c[0], c[1] - sy * len, z]]);
        out.push([c, [c[0], c[1], z + sz * len * 0.7]]);
      }
  return out;
}

/** 等级形体：高危 = 八面体（双层），预警 = 四棱锥（尖端向下指向目标），提示 = 六角环 */
export function core(kind: "critical" | "warning" | "notice", r: number, z: number): Path[] {
  if (kind === "notice") {
    const hex = Array.from({ length: 7 }, (_, i) => polar(r, i * 60, z));
    return [hex, [polar(r, 0, z), [0, 0, z + r], polar(r, 180, z)], [polar(r, 90, z), [0, 0, z + r], polar(r, 270, z)]];
  }
  const eq = [0, 90, 180, 270].map((d) => polar(r, d, z));
  const top: V3 = [0, 0, z + (kind === "warning" ? 0.15 * r : 1.5 * r)];
  const bottom: V3 = [0, 0, z - 1.5 * r];
  const loop = [...eq, eq[0]];
  const ribs = eq.map((p) => [top, p, bottom] as Path);
  if (kind === "warning") return [loop, ...ribs];
  const inner = [0, 90, 180, 270].map((d) => polar(r * 0.45, d + 45, z));
  return [loop, ...ribs, [...inner, inner[0]]];
}

/** 竖直面内的弧（空中目标的姿态环）：plane 决定所在竖直面 */
export function verticalArc(r: number, plane: number, from: number, to: number): Path {
  const n = Math.ceil((to - from) / 6);
  return Array.from({ length: n + 1 }, (_, i) => {
    const e = rad(from + ((to - from) * i) / n);
    return [r * Math.cos(e) * Math.sin(rad(plane)), r * Math.cos(e) * Math.cos(rad(plane)), r * Math.sin(e)] as V3;
  });
}

/* ------------------------------ 面片（st.s 为渐隐轴） ------------------------------ */
export interface Mesh {
  positions: number[];
  st: number[];
  indices: number[];
}

/** 环带：内缘透明 → 外缘实 */
export function annulus(r0: number, r1: number, z: number, seg = 72): Mesh {
  const m: Mesh = { positions: [], st: [], indices: [] };
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * TAU;
    m.positions.push(r0 * Math.sin(a), r0 * Math.cos(a), z, r1 * Math.sin(a), r1 * Math.cos(a), z);
    m.st.push(0, 0, 1, 1);
    if (i < seg) {
      const k = i * 2;
      m.indices.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
  return m;
}

/** 扫描扇面：尾部透明 → 前缘实 */
export function sector(r: number, span: number, z: number, seg = 24): Mesh {
  const m: Mesh = { positions: [], st: [], indices: [] };
  for (let i = 0; i <= seg; i++) {
    const s = i / seg;
    const [x0, y0] = polar(0.16, s * span);
    const [x1, y1] = polar(r, s * span);
    m.positions.push(x0, y0, z, x1, y1, z);
    m.st.push(s * s, 0, s * s, 1);
    if (i < seg) {
      const k = i * 2;
      m.indices.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
  return m;
}

/** 空心光柱：底部实 → 顶部透明 */
export function column(r: number, h: number, seg = 20): Mesh {
  const m: Mesh = { positions: [], st: [], indices: [] };
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * TAU;
    m.positions.push(r * Math.sin(a), r * Math.cos(a), 0, r * Math.sin(a), r * Math.cos(a), h);
    m.st.push(1, 0, 0, 1);
    if (i < seg) {
      const k = i * 2;
      m.indices.push(k, k + 2, k + 3, k, k + 3, k + 1);
    }
  }
  return m;
}
