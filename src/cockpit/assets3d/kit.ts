/**
 * 资产建模工具库：硬表面网格 → PBR → glTF 2.0 (GLB)。
 * 坐标：glTF Y-up，米；+Z 前向，+X 左舷。
 * 支持：UV、平滑/硬边法线、顶点烘焙 AO、节点层级与动画、EXT_mesh_gpu_instancing。
 */
import { MATERIALS, textureBytes, type MatKey } from "./materials";

export type V3 = [number, number, number];
export type Q = [number, number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l < 1e-9 ? [0, 1, 0] : [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const quat = (axis: V3, rad: number): Q => {
  const [x, y, z] = norm(axis);
  const s = Math.sin(rad / 2);
  return [x * s, y * s, z * s, Math.cos(rad / 2)];
};

export function rotate(p: V3, q: Q): V3 {
  const [x, y, z, w] = q;
  const t = mul(cross([x, y, z], p), 2);
  return add(add(p, mul(t, w)), cross([x, y, z], t));
}

export class Geo {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  get count() {
    return this.pos.length / 3;
  }
  vertex(p: V3, n: V3, u: number, v: number, ao: number) {
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    const c = Math.round(Math.max(0, Math.min(1, ao)) * 255);
    this.col.push(c, c, c, 255);
    return this.count - 1;
  }
}

export interface Anim {
  /** 旋转轴 */
  axis: V3;
  /** 周期（秒） */
  period: number;
  /** spin = 连续旋转；否则按 offset + amp·sin(t + phase) 摆动（弧度） */
  spin?: boolean;
  amp?: number;
  phase?: number;
  offset?: number;
}

export interface Instance {
  t: V3;
  yaw?: number;
  s?: number;
}

export class Node {
  geos = new Map<MatKey, Geo>();
  children: Node[] = [];
  anim?: Anim;
  instances?: Instance[];
  constructor(
    public name: string,
    public t: V3 = [0, 0, 0],
    /** 是否按离地高度烘焙 AO（移动部件关闭） */
    public groundAo = true,
  ) {}

  child(name: string, t: V3 = [0, 0, 0]) {
    const n = new Node(name, t, false);
    this.children.push(n);
    return n;
  }

  geo(m: MatKey) {
    let g = this.geos.get(m);
    if (!g) this.geos.set(m, (g = new Geo()));
    return g;
  }

  private ao(p: V3, n: V3) {
    let a = 1;
    if (this.groundAo) a = 0.66 + 0.34 * Math.min(1, Math.max(0, p[1]) / 4);
    if (n[1] < -0.5) a *= 0.68;
    if (this.groundAo && n[1] > 0.9) a = Math.max(a, 0.94);
    return a;
  }

  /** 按主法线方向做盒式投影 UV（单位：贴图铺贴尺寸） */
  private planarUv(m: MatKey, p: V3, n: V3): [number, number] {
    const s = MATERIALS[m].tile ?? 4;
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    if (ay >= ax && ay >= az) return [p[0] / s, p[2] / s];
    return ax >= az ? [p[2] / s, -p[1] / s] : [p[0] / s, -p[1] / s];
  }

  /** 平面多边形（扇形三角化，逆时针为正面） */
  face(m: MatKey, pts: V3[], uvs?: [number, number][]) {
    let n: V3 = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      n = add(n, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]);
    }
    n = norm(n);
    const g = this.geo(m);
    const base = g.count;
    pts.forEach((p, i) => {
      const [u, v] = uvs ? uvs[i] : this.planarUv(m, p, n);
      g.vertex(p, n, u, v, this.ao(p, n));
    });
    for (let i = 1; i < pts.length - 1; i++) g.idx.push(base, base + i, base + i + 1);
  }

  quad(m: MatKey, a: V3, b: V3, c: V3, d: V3, uvs?: [number, number][]) {
    this.face(m, [a, b, c, d], uvs);
  }

  /** 倒角长方体（bevel=0 时为 6 面体），支持偏航 / 俯仰 / 滚转 */
  box(m: MatKey, c: V3, s: V3, rot: { yaw?: number; pitch?: number; roll?: number } = {}) {
    const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2];
    const tf = (p: V3): V3 => {
      let q = p;
      if (rot.roll) q = rotate(q, quat([0, 0, 1], rot.roll));
      if (rot.pitch) q = rotate(q, quat([1, 0, 0], rot.pitch));
      if (rot.yaw) q = rotate(q, quat([0, 1, 0], rot.yaw));
      return add(q, c);
    };
    const v = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
    ].map((p) => tf(p as V3));
    for (const f of [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]])
      this.face(m, f.map((i) => v[i]));
  }

  /** 倒圆车身 / 设备舱：圆角矩形截面沿 Z 放样，两端带收边。c 为中心，s 为长宽高 */
  rbox(m: MatKey, c: V3, s: V3, r = 0.14, steps = 4) {
    const [w, h, d] = s;
    const rad = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 4);
    const section = (z: number, inset: number): V3[] => {
      const hx = w / 2 - inset, hy = h / 2 - inset, k = Math.max(0.01, rad - inset);
      const out: V3[] = [];
      for (const [cx, cy, a0] of [[hx - k, hy - k, 0], [-(hx - k), hy - k, 90], [-(hx - k), -(hy - k), 180], [hx - k, -(hy - k), 270]])
        for (let i = 0; i <= steps; i++) {
          const a = ((a0 + (i / steps) * 90) * Math.PI) / 180;
          out.push([c[0] + cx + Math.cos(a) * k, c[1] + cy + Math.sin(a) * k, z]);
        }
      return out;
    };
    const z0 = c[2] - d / 2, z1 = c[2] + d / 2;
    this.loft(m, [section(z0, rad * 0.7), section(z0 + rad * 0.3, rad * 0.15), section(z0 + rad, 0), section(z1 - rad, 0), section(z1 - rad * 0.3, rad * 0.15), section(z1, rad * 0.7)], { capStart: true, capEnd: true });
  }

  /**
   * 放样：rings[i][j] 为第 i 个截面的第 j 个点（闭合截面）。法线按网格平滑。
   * uvMode "param"：u = 周向 0..1，v = 累计长度 / tile。
   * 约定：截面点序沿放样方向看为顺时针时法线朝外（由 ring() 生成即满足）。
   */
  loft(m: MatKey, rings: V3[][], opt: { capStart?: boolean; capEnd?: boolean; flip?: boolean; param?: boolean } = {}) {
    const R = rings.length, N = rings[0].length;
    const g = this.geo(m);
    const base = g.count;
    const tile = MATERIALS[m].tile ?? 4;
    let len = 0;
    for (let i = 0; i < R; i++) {
      if (i) len += Math.hypot(...sub(rings[i][0], rings[i - 1][0]));
      for (let j = 0; j <= N; j++) {
        const p = rings[i][j % N];
        const du = sub(rings[i][(j + 1) % N], rings[i][(j - 1 + N) % N]);
        const dv = sub(rings[Math.min(i + 1, R - 1)][j % N], rings[Math.max(i - 1, 0)][j % N]);
        let n = norm(cross(du, dv));
        if (opt.flip) n = mul(n, -1);
        const [u, v] = opt.param ? [j / N, len / tile] : this.planarUv(m, p, n);
        g.vertex(p, n, u, v, this.ao(p, n));
      }
    }
    for (let i = 0; i < R - 1; i++)
      for (let j = 0; j < N; j++) {
        const a = base + i * (N + 1) + j, b = a + 1, c = a + N + 1, d = c + 1;
        if (opt.flip) g.idx.push(a, c, b, b, c, d);
        else g.idx.push(a, b, c, b, d, c);
      }
    const cap = (ring: V3[], reverse: boolean) => this.face(m, reverse ? [...ring].reverse() : ring);
    if (opt.capStart) cap(rings[0], !opt.flip);
    if (opt.capEnd) cap(rings[R - 1], !!opt.flip);
  }

  /** 两点间圆台（任意朝向） */
  cyl(m: MatKey, a: V3, b: V3, r0: number, r1 = r0, segs = 12, caps = true) {
    const d = norm(sub(b, a));
    const u = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const v = cross(d, u);
    const make = (c: V3, r: number) =>
      Array.from({ length: segs }, (_, i) => {
        const t = (i / segs) * Math.PI * 2;
        return add(c, add(mul(u, Math.cos(t) * r), mul(v, Math.sin(t) * r)));
      });
    if (segs <= 6) {
      const A = make(a, r0), B = make(b, r1);
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % segs;
        this.face(m, [A[i], A[j], B[j], B[i]]);
      }
      if (caps) {
        this.face(m, [...A].reverse());
        this.face(m, B);
      }
    } else this.loft(m, [make(a, r0), make(b, r1)], { capStart: caps && r0 > 0.001, capEnd: caps && r1 > 0.001 });
  }

  /** 绕 Y 轴旋成体，profile = [半径, 高度] 自下而上 */
  lathe(m: MatKey, profile: [number, number][], c: V3 = [0, 0, 0], segs = 16, hard = true) {
    const rings = profile.map(([r, y]) =>
      Array.from({ length: segs }, (_, i) => {
        const t = (-i / segs) * Math.PI * 2;
        return [c[0] + Math.cos(t) * r, c[1] + y, c[2] + Math.sin(t) * r] as V3;
      }),
    );
    if (hard) for (let i = 0; i < rings.length - 1; i++) this.loft(m, [rings[i], rings[i + 1]]);
    else this.loft(m, rings);
  }

  /** 椭圆截面（XY 平面）—— 沿 +Z 放样时法线朝外 */
  static ring(c: V3, rx: number, ry: number, n: number): V3[] {
    return Array.from({ length: n }, (_, i) => {
      const t = (i / n) * Math.PI * 2;
      return [c[0] + Math.cos(t) * rx, c[1] + Math.sin(t) * ry, c[2]] as V3;
    });
  }

  /** XZ 平面任意多边形（耳切法），y 朝上 */
  poly(m: MatKey, pts: [number, number][], y: number | ((x: number, z: number) => number)) {
    const Y = typeof y === "number" ? () => y : y;
    for (const tri of earclip(pts)) {
      const [a, b, c] = tri.map((i) => [pts[i][0], Y(pts[i][0], pts[i][1]), pts[i][1]] as V3);
      const up = cross(sub(b, a), sub(c, a))[1] > 0;
      this.face(m, up ? [a, b, c] : [a, c, b]);
    }
  }

  /** 多边形挤出：侧墙 + 顶面 */
  prism(side: MatKey, top: MatKey | null, pts: [number, number][], y0: number, y1: number) {
    const ccw = area(pts) > 0;
    const ring = ccw ? pts : [...pts].reverse();
    let run = 0;
    const tile = MATERIALS[side].tile ?? 4;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
      const len = Math.hypot(bx - ax, bz - az);
      const u0 = run / tile, u1 = (run + len) / tile;
      run += len;
      /* XZ 面积为正时，外法线需要 b→a 方向绕序 */
      this.quad(side, [bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz], [
        [u1, -y0 / tile], [u0, -y0 / tile], [u0, -y1 / tile], [u1, -y1 / tile],
      ]);
    }
    if (top) this.poly(top, pts, y1);
  }

  /** 沿折线的贴地带状面（道路 / 滑行道 / 标线） */
  ribbon(m: MatKey, pts: [number, number][], width: number, y: (x: number, z: number) => number, step = 40) {
    const path: [number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
      for (let j = 0; j < k; j++) path.push([ax + ((bx - ax) * j) / k, az + ((bz - az) * j) / k]);
    }
    path.push(pts[pts.length - 1]);
    const sides = path.map(([x, z], i) => {
      const [px, pz] = path[Math.max(0, i - 1)], [qx, qz] = path[Math.min(path.length - 1, i + 1)];
      const l = Math.hypot(qx - px, qz - pz) || 1;
      const nx = -(qz - pz) / l, nz = (qx - px) / l;
      const L: V3 = [x + (nx * width) / 2, 0, z + (nz * width) / 2];
      const R: V3 = [x - (nx * width) / 2, 0, z - (nz * width) / 2];
      L[1] = y(L[0], L[2]);
      R[1] = y(R[0], R[2]);
      return [L, R] as const;
    });
    for (let i = 0; i < sides.length - 1; i++) {
      const [a, b] = sides[i], [c, d] = sides[i + 1];
      const up = cross(sub(c, a), sub(b, a))[1] > 0;
      if (up) this.quad(m, a, c, d, b);
      else this.quad(m, a, b, d, c);
    }
  }
}

function area(p: [number, number][]) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function earclip(p: [number, number][]) {
  const ids = p.map((_, i) => i);
  if (area(p) < 0) ids.reverse();
  const out: number[][] = [];
  const cr = (a: number, b: number, c: number) =>
    (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]);
  let guard = 2000;
  while (ids.length > 3 && guard--) {
    let cut = false;
    for (let i = 0; i < ids.length; i++) {
      const a = ids[(i + ids.length - 1) % ids.length], b = ids[i], c = ids[(i + 1) % ids.length];
      if (cr(a, b, c) <= 0) continue;
      if (ids.some((q) => q !== a && q !== b && q !== c && cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0)) continue;
      out.push([a, b, c]);
      ids.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (ids.length >= 3) out.push([ids[0], ids[1], ids[2]]);
  return out;
}

/* ------------------------------ 统计 ------------------------------ */
export function assetStats(root: Node) {
  let tris = 0, parts = 0;
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  const walk = (n: Node, offset: V3) => {
    const at = add(offset, n.t);
    for (const g of n.geos.values()) {
      tris += (g.idx.length / 3) * (n.instances?.length ?? 1);
      parts++;
      if (n.instances) continue;
      for (let i = 0; i < g.pos.length; i += 3)
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], g.pos[i + k] + at[k]);
          max[k] = Math.max(max[k], g.pos[i + k] + at[k]);
        }
    }
    n.children.forEach((c) => walk(c, at));
  };
  walk(root, [0, 0, 0]);
  const size: V3 = Number.isFinite(min[0]) ? sub(max, min) : [0, 0, 0];
  return { tris: Math.round(tris), parts, size, min, max };
}

/* ------------------------------ GLB ------------------------------ */
export function toGlb(root: Node): ArrayBuffer {
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const views: object[] = [];
  const accessors: object[] = [];
  const view = (data: ArrayBufferView, target?: number) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) });
    chunks.push(bytes);
    offset += bytes.length;
    const pad = (4 - (offset % 4)) % 4;
    if (pad) {
      chunks.push(new Uint8Array(pad));
      offset += pad;
    }
    return views.length - 1;
  };
  const accessor = (data: Float32Array | Uint16Array | Uint32Array | Uint8Array, type: string, size: number, extra: object = {}, target?: number) => {
    const componentType = data instanceof Float32Array ? 5126 : data instanceof Uint32Array ? 5125 : data instanceof Uint16Array ? 5123 : 5121;
    accessors.push({ bufferView: view(data, target), componentType, count: data.length / size, type, ...extra });
    return accessors.length - 1;
  };
  const bounds = (a: ArrayLike<number>, n: number) => {
    const min = Array(n).fill(Infinity), max = Array(n).fill(-Infinity);
    for (let i = 0; i < a.length; i++) {
      min[i % n] = Math.min(min[i % n], a[i]);
      max[i % n] = Math.max(max[i % n], a[i]);
    }
    return { min, max };
  };

  const images: object[] = [], textures: object[] = [], materials: object[] = [];
  const texCache = new Map<string, number>(), matCache = new Map<MatKey, number>();
  const usedExt = new Set<string>();
  const texture = (key: string) => {
    let i = texCache.get(key);
    if (i === undefined) {
      const { bytes, mime } = textureBytes(key);
      images.push({ bufferView: view(bytes), mimeType: mime });
      textures.push({ source: images.length - 1, sampler: 0 });
      texCache.set(key, (i = textures.length - 1));
    }
    return { index: i };
  };
  const material = (key: MatKey) => {
    let i = matCache.get(key);
    if (i === undefined) {
      const m = MATERIALS[key];
      materials.push({
        name: key,
        doubleSided: !!m.double,
        ...(m.alpha ? { alphaMode: m.alpha, ...(m.alpha === "MASK" ? { alphaCutoff: 0.4 } : {}) } : {}),
        pbrMetallicRoughness: {
          baseColorFactor: m.color,
          metallicFactor: m.metal,
          roughnessFactor: m.rough,
          ...(m.map ? { baseColorTexture: texture(m.map) } : {}),
        },
        ...(m.normal ? { normalTexture: texture(m.normal) } : {}),
        ...(m.emissive ? { emissiveFactor: m.emissive } : {}),
        ...(m.emissiveMap ? { emissiveTexture: texture(m.emissiveMap) } : {}),
      });
      matCache.set(key, (i = materials.length - 1));
    }
    return i;
  };

  const nodes: Record<string, unknown>[] = [], meshes: object[] = [];
  const samplers: object[] = [], channels: object[] = [];
  const emit = (n: Node): number => {
    const json: Record<string, unknown> = { name: n.name };
    const index = nodes.push(json) - 1;
    if (n.t.some(Boolean)) json.translation = n.t;
    const primitives = [...n.geos]
      .filter(([, g]) => g.idx.length)
      .map(([mat, g]) => {
        const pos = new Float32Array(g.pos);
        const wide = g.count > 65535;
        return {
          attributes: {
            POSITION: accessor(pos, "VEC3", 3, bounds(pos, 3), 34962),
            NORMAL: accessor(new Float32Array(g.nrm), "VEC3", 3, {}, 34962),
            TEXCOORD_0: accessor(new Float32Array(g.uv), "VEC2", 2, {}, 34962),
            COLOR_0: accessor(new Uint8Array(g.col), "VEC4", 4, { normalized: true }, 34962),
          },
          indices: accessor(wide ? new Uint32Array(g.idx) : new Uint16Array(g.idx), "SCALAR", 1, {}, 34963),
          material: material(mat),
        };
      });
    if (primitives.length) json.mesh = meshes.push({ primitives }) - 1;
    if (n.instances?.length) {
      const T = new Float32Array(n.instances.flatMap((i) => i.t));
      const R = new Float32Array(n.instances.flatMap((i) => quat([0, 1, 0], i.yaw ?? 0)));
      const S = new Float32Array(n.instances.flatMap((i) => [i.s ?? 1, i.s ?? 1, i.s ?? 1]));
      usedExt.add("EXT_mesh_gpu_instancing");
      json.extensions = {
        EXT_mesh_gpu_instancing: {
          attributes: { TRANSLATION: accessor(T, "VEC3", 3, bounds(T, 3)), ROTATION: accessor(R, "VEC4", 4), SCALE: accessor(S, "VEC3", 3) },
        },
      };
    }
    if (n.anim) {
      const a = n.anim;
      const steps = a.spin ? 8 : 16;
      const times = new Float32Array(steps + 1), quats: number[] = [];
      for (let k = 0; k <= steps; k++) {
        times[k] = (k / steps) * a.period;
        const x = (k / steps) * Math.PI * 2;
        quats.push(...quat(a.axis, a.spin ? x : (a.offset ?? 0) + (a.amp ?? 0) * Math.sin(x + (a.phase ?? 0))));
      }
      samplers.push({ input: accessor(times, "SCALAR", 1, { min: [0], max: [a.period] }), output: accessor(new Float32Array(quats), "VEC4", 4), interpolation: "LINEAR" });
      channels.push({ sampler: samplers.length - 1, target: { node: index, path: "rotation" } });
    }
    if (n.children.length) json.children = n.children.map(emit);
    return index;
  };
  const rootIndex = emit(root);

  const gltf = {
    asset: { version: "2.0", generator: "Baoshan-Twin AssetKit 2.0" },
    ...(usedExt.size ? { extensionsUsed: [...usedExt], extensionsRequired: [...usedExt] } : {}),
    scene: 0,
    scenes: [{ nodes: [rootIndex] }],
    nodes,
    meshes,
    materials,
    ...(textures.length ? { textures, images, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }] } : {}),
    ...(channels.length ? { animations: [{ name: "loop", samplers, channels }] } : {}),
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: offset }],
  };

  let json = new TextEncoder().encode(JSON.stringify(gltf));
  if (json.length % 4) {
    const padded = new Uint8Array(json.length + 4 - (json.length % 4)).fill(32);
    padded.set(json);
    json = padded;
  }
  const total = 12 + 8 + json.length + 8 + offset;
  const out = new ArrayBuffer(total);
  const dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, json.length, true);
  dv.setUint32(16, 0x4e4f534a, true);
  u8.set(json, 20);
  let at = 20 + json.length;
  dv.setUint32(at, offset, true);
  dv.setUint32(at + 4, 0x004e4942, true);
  at += 8;
  for (const c of chunks) {
    u8.set(c, at);
    at += c.length;
  }
  return out;
}
