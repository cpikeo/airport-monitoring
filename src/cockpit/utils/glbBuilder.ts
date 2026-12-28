/**
 * Pure TypeScript binary glTF 2.0 (.glb) builder for CesiumJS Entity.model rendering.
 * Zero external dependencies — emits strictly aligned 4-byte padded GLB buffers with
 * PBR metallic-roughness materials, smooth/flat normals, and alpha transparency support.
 */

export interface GlbMaterialDef {
  name: string;
  baseColor: [number, number, number, number]; // linear RGBA 0..1
  metallic: number; // 0..1
  roughness: number; // 0..1
  emissive?: [number, number, number]; // linear RGB 0..1
  doubleSided?: boolean;
  alphaMode?: 'OPAQUE' | 'BLEND';
}

export interface MeshPart {
  positions: number[]; // flat xyz triplets
  normals: number[]; // flat xyz triplets
  indices: number[]; // triangle indices
  materialIndex: number;
}

export type Vec3 = [number, number, number];

function normalizeVec3(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-8) return [0, 0, 1];
  return [v[0] / len, v[1] / len, v[2] / len];
}

function subVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export class GlbMeshBuilder {
  private readonly materials: GlbMaterialDef[] = [];
  private readonly parts: MeshPart[] = [];

  addMaterial(def: GlbMaterialDef): number {
    const idx = this.materials.length;
    this.materials.push(def);
    return idx;
  }

  private getOrCreatePart(materialIndex: number): MeshPart {
    let part = this.parts.find((p) => p.materialIndex === materialIndex);
    if (!part) {
      part = { positions: [], normals: [], indices: [], materialIndex };
      this.parts.push(part);
    }
    return part;
  }

  /**
   * Adds a quad (a, b, c, d in CCW order looking from outside) with auto flat normal.
   * Coordinates follow glTF Y-up convention (+X right, +Y up, +Z forward).
   */
  addQuad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, materialIndex: number, customNormal?: Vec3) {
    const part = this.getOrCreatePart(materialIndex);
    const n = customNormal
      ? normalizeVec3(customNormal)
      : normalizeVec3(crossVec3(subVec3(b, a), subVec3(c, a)));
    const base = part.positions.length / 3;
    part.positions.push(...a, ...b, ...c, ...d);
    part.normals.push(...n, ...n, ...n, ...n);
    part.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  addTriangle(a: Vec3, b: Vec3, c: Vec3, materialIndex: number, customNormal?: Vec3) {
    const part = this.getOrCreatePart(materialIndex);
    const n = customNormal
      ? normalizeVec3(customNormal)
      : normalizeVec3(crossVec3(subVec3(b, a), subVec3(c, a)));
    const base = part.positions.length / 3;
    part.positions.push(...a, ...b, ...c);
    part.normals.push(...n, ...n, ...n);
    part.indices.push(base, base + 1, base + 2);
  }

  /** Axis-aligned or transformed box centered at (cx, cy, cz) with optional rotation around Y (yaw) and X (pitch) */
  addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    materialIndex: number,
    yawRad = 0,
    pitchRad = 0,
    rollRad = 0
  ) {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;

    const xform = (x: number, y: number, z: number): Vec3 => {
      // Roll around Z
      const cr = Math.cos(rollRad);
      const sr = Math.sin(rollRad);
      const rx = x * cr - y * sr;
      const ry = x * sr + y * cr;
      const rz = z;
      // Pitch around X
      const cp = Math.cos(pitchRad);
      const sp = Math.sin(pitchRad);
      const px = rx;
      const py = ry * cp - rz * sp;
      const pz = ry * sp + rz * cp;
      // Yaw around Y
      const cyw = Math.cos(yawRad);
      const syw = Math.sin(yawRad);
      return [
        cx + px * cyw + pz * syw,
        cy + py,
        cz - px * syw + pz * cyw,
      ];
    };

    const p = [
      xform(-hx, -hy, hz), // 0 front-bl
      xform(hx, -hy, hz), // 1 front-br
      xform(hx, hy, hz), // 2 front-tr
      xform(-hx, hy, hz), // 3 front-tl
      xform(-hx, -hy, -hz), // 4 back-bl
      xform(hx, -hy, -hz), // 5 back-br
      xform(hx, hy, -hz), // 6 back-tr
      xform(-hx, hy, -hz), // 7 back-tl
    ];

    this.addQuad(p[0], p[1], p[2], p[3], materialIndex); // front (+Z)
    this.addQuad(p[5], p[4], p[7], p[6], materialIndex); // back (-Z)
    this.addQuad(p[1], p[5], p[6], p[2], materialIndex); // right (+X)
    this.addQuad(p[4], p[0], p[3], p[7], materialIndex); // left (-X)
    this.addQuad(p[3], p[2], p[6], p[7], materialIndex); // top (+Y)
    this.addQuad(p[4], p[5], p[1], p[0], materialIndex); // bottom (-Y)
  }

  /**
   * Builds a smooth surface of revolution around the Y axis (great for control towers, fuselage, nacelles, radomes).
   * profile = array of [radius, y] pairs from bottom to top.
   */
  addLatheY(
    profile: Array<[number, number]>,
    segments: number,
    materialIndex: number,
    cx = 0,
    cy = 0,
    cz = 0,
    capBottom = true,
    capTop = true
  ) {
    const part = this.getOrCreatePart(materialIndex);
    const rings: number[][] = [];

    for (let i = 0; i < profile.length; i++) {
      const [r, y] = profile[i];
      const prev = profile[Math.max(0, i - 1)];
      const next = profile[Math.min(profile.length - 1, i + 1)];
      const dr = next[0] - prev[0];
      const dy = next[1] - prev[1];

      const ring: number[] = [];
      for (let s = 0; s <= segments; s++) {
        const theta = (s / segments) * Math.PI * 2;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);
        const x = cx + r * ct;
        const z = cz + r * st;
        const n = normalizeVec3([dy * ct, -dr, dy * st]);
        const idx = part.positions.length / 3;
        part.positions.push(x, cy + y, z);
        part.normals.push(...n);
        ring.push(idx);
      }
      rings.push(ring);
    }

    for (let i = 0; i < rings.length - 1; i++) {
      const a = rings[i];
      const b = rings[i + 1];
      for (let s = 0; s < segments; s++) {
        part.indices.push(a[s], a[s + 1], b[s + 1]);
        part.indices.push(a[s], b[s + 1], b[s]);
      }
    }

    if (capBottom && profile[0][0] > 1e-4) {
      const [r0, y0] = profile[0];
      const centerIdx = part.positions.length / 3;
      part.positions.push(cx, cy + y0, cz);
      part.normals.push(0, -1, 0);
      for (let s = 0; s < segments; s++) {
        const t0 = (s / segments) * Math.PI * 2;
        const t1 = ((s + 1) / segments) * Math.PI * 2;
        const i0 = part.positions.length / 3;
        part.positions.push(cx + r0 * Math.cos(t0), cy + y0, cz + r0 * Math.sin(t0));
        part.normals.push(0, -1, 0);
        const i1 = part.positions.length / 3;
        part.positions.push(cx + r0 * Math.cos(t1), cy + y0, cz + r0 * Math.sin(t1));
        part.normals.push(0, -1, 0);
        part.indices.push(centerIdx, i1, i0);
      }
    }

    if (capTop && profile[profile.length - 1][0] > 1e-4) {
      const [rt, yt] = profile[profile.length - 1];
      const centerIdx = part.positions.length / 3;
      part.positions.push(cx, cy + yt, cz);
      part.normals.push(0, 1, 0);
      for (let s = 0; s < segments; s++) {
        const t0 = (s / segments) * Math.PI * 2;
        const t1 = ((s + 1) / segments) * Math.PI * 2;
        const i0 = part.positions.length / 3;
        part.positions.push(cx + rt * Math.cos(t0), cy + yt, cz + rt * Math.sin(t0));
        part.normals.push(0, 1, 0);
        const i1 = part.positions.length / 3;
        part.positions.push(cx + rt * Math.cos(t1), cy + yt, cz + rt * Math.sin(t1));
        part.normals.push(0, 1, 0);
        part.indices.push(centerIdx, i0, i1);
      }
    }
  }

  /** Tube / fuselage along the +Z axis using elliptical rings [z, rx, ry, yOffset] */
  addLoftZ(
    stations: Array<[number, number, number, number]>,
    segments: number,
    materialIndex: number,
    cx = 0,
    cy = 0,
    cz = 0
  ) {
    const part = this.getOrCreatePart(materialIndex);
    const rings: number[][] = [];

    for (let i = 0; i < stations.length; i++) {
      const [z, rx, ry, yo] = stations[i];
      const prev = stations[Math.max(0, i - 1)];
      const next = stations[Math.min(stations.length - 1, i + 1)];
      const dz = next[0] - prev[0];
      const dr = (next[1] + next[2] - (prev[1] + prev[2])) * 0.5;

      const ring: number[] = [];
      for (let s = 0; s <= segments; s++) {
        const theta = (s / segments) * Math.PI * 2;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);
        const x = cx + rx * ct;
        const y = cy + yo + ry * st;
        const n = normalizeVec3([ct * Math.max(ry, 0.01), st * Math.max(rx, 0.01), -dr * (dz >= 0 ? 0.5 : -0.5)]);
        const idx = part.positions.length / 3;
        part.positions.push(x, y, cz + z);
        part.normals.push(...n);
        ring.push(idx);
      }
      rings.push(ring);
    }

    for (let i = 0; i < rings.length - 1; i++) {
      const a = rings[i];
      const b = rings[i + 1];
      for (let s = 0; s < segments; s++) {
        part.indices.push(a[s], b[s], b[s + 1]);
        part.indices.push(a[s], b[s + 1], a[s + 1]);
      }
    }
  }

  /** Extrudes a closed or thin curved slab along Z from z0..z1 given a list of top/bottom profile points */
  addExtrudedRibbonZ(
    sectionFn: (u: number, v: number) => { top: Vec3; bottom: Vec3 },
    uSegs: number,
    vSegs: number,
    materialIndex: number
  ) {
    for (let iu = 0; iu < uSegs; iu++) {
      const u0 = iu / uSegs;
      const u1 = (iu + 1) / uSegs;
      for (let iv = 0; iv < vSegs; iv++) {
        const v0 = iv / vSegs;
        const v1 = (iv + 1) / vSegs;
        const p00 = sectionFn(u0, v0);
        const p10 = sectionFn(u1, v0);
        const p11 = sectionFn(u1, v1);
        const p01 = sectionFn(u0, v1);

        // Top surface
        this.addQuad(p00.top, p01.top, p11.top, p10.top, materialIndex);
        // Bottom soffit surface
        this.addQuad(p00.bottom, p10.bottom, p11.bottom, p01.bottom, materialIndex);

        if (iu === 0) {
          this.addQuad(p00.bottom, p01.bottom, p01.top, p00.top, materialIndex);
        }
        if (iu === uSegs - 1) {
          this.addQuad(p10.top, p11.top, p11.bottom, p10.bottom, materialIndex);
        }
        if (iv === 0) {
          this.addQuad(p00.top, p10.top, p10.bottom, p00.bottom, materialIndex);
        }
        if (iv === vSegs - 1) {
          this.addQuad(p01.bottom, p11.bottom, p11.top, p01.top, materialIndex);
        }
      }
    }
  }

  /** Serializes everything into a valid binary glTF 2.0 ArrayBuffer (.glb) */
  buildGlb(): ArrayBuffer {
    const bufferViews: Array<{
      buffer: number;
      byteOffset: number;
      byteLength: number;
      target: number;
    }> = [];
    const accessors: Array<{
      bufferView: number;
      componentType: number;
      count: number;
      type: string;
      min?: number[];
      max?: number[];
    }> = [];
    const primitives: Array<{
      attributes: { POSITION: number; NORMAL: number };
      indices: number;
      material: number;
    }> = [];

    const chunks: Uint8Array[] = [];
    let byteOffset = 0;

    const pushChunk = (typed: Uint8Array, target: number) => {
      const viewIndex = bufferViews.length;
      bufferViews.push({
        buffer: 0,
        byteOffset,
        byteLength: typed.byteLength,
        target,
      });
      chunks.push(typed);
      byteOffset += typed.byteLength;
      const pad = (4 - (byteOffset % 4)) % 4;
      if (pad > 0) {
        chunks.push(new Uint8Array(pad));
        byteOffset += pad;
      }
      return viewIndex;
    };

    for (const part of this.parts) {
      if (part.indices.length === 0) continue;

      const posArr = new Float32Array(part.positions);
      const normArr = new Float32Array(part.normals);
      const idxArr = new Uint32Array(part.indices);

      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let i = 0; i < posArr.length; i += 3) {
        const x = posArr[i], y = posArr[i + 1], z = posArr[i + 2];
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (z < minZ) minZ = z;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (z > maxZ) maxZ = z;
      }

      const posView = pushChunk(new Uint8Array(posArr.buffer), 34962); // ARRAY_BUFFER
      const posAccessor = accessors.length;
      accessors.push({
        bufferView: posView,
        componentType: 5126, // FLOAT
        count: posArr.length / 3,
        type: 'VEC3',
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
      });

      const normView = pushChunk(new Uint8Array(normArr.buffer), 34962);
      const normAccessor = accessors.length;
      accessors.push({
        bufferView: normView,
        componentType: 5126,
        count: normArr.length / 3,
        type: 'VEC3',
      });

      const idxView = pushChunk(new Uint8Array(idxArr.buffer), 34963); // ELEMENT_ARRAY_BUFFER
      const idxAccessor = accessors.length;
      accessors.push({
        bufferView: idxView,
        componentType: 5125, // UNSIGNED_INT
        count: idxArr.length,
        type: 'SCALAR',
      });

      primitives.push({
        attributes: { POSITION: posAccessor, NORMAL: normAccessor },
        indices: idxAccessor,
        material: part.materialIndex,
      });
    }

    const gltf = {
      asset: { version: '2.0', generator: 'BaoshanDigitalTwin-GLBBuilder' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives }],
      materials: this.materials.map((m) => ({
        name: m.name,
        doubleSided: Boolean(m.doubleSided),
        alphaMode: m.alphaMode || 'OPAQUE',
        pbrMetallicRoughness: {
          baseColorFactor: m.baseColor,
          metallicFactor: m.metallic,
          roughnessFactor: m.roughness,
        },
        ...(m.emissive ? { emissiveFactor: m.emissive } : {}),
      })),
      bufferViews,
      accessors,
      buffers: [{ byteLength: byteOffset }],
    };

    const encoder = new TextEncoder();
    const jsonBytesRaw = encoder.encode(JSON.stringify(gltf));
    const jsonPad = (4 - (jsonBytesRaw.byteLength % 4)) % 4;
    const jsonChunkLen = jsonBytesRaw.byteLength + jsonPad;

    const totalLen = 12 + 8 + jsonChunkLen + 8 + byteOffset;
    const out = new ArrayBuffer(totalLen);
    const dv = new DataView(out);
    const u8 = new Uint8Array(out);

    // GLB Header
    dv.setUint32(0, 0x46546c67, true); // "glTF"
    dv.setUint32(4, 2, true); // version 2
    dv.setUint32(8, totalLen, true);

    // JSON Chunk
    dv.setUint32(12, jsonChunkLen, true);
    dv.setUint32(16, 0x4e4f534a, true); // "JSON"
    u8.set(jsonBytesRaw, 20);
    for (let i = 0; i < jsonPad; i++) {
      u8[20 + jsonBytesRaw.byteLength + i] = 0x20; // ASCII space padding
    }

    // BIN Chunk
    const binHeaderOffset = 20 + jsonChunkLen;
    dv.setUint32(binHeaderOffset, byteOffset, true);
    dv.setUint32(binHeaderOffset + 4, 0x004e4942, true); // "BIN\0"

    let cursor = binHeaderOffset + 8;
    for (const c of chunks) {
      u8.set(c, cursor);
      cursor += c.byteLength;
    }

    return out;
  }
}

export function glbBufferToObjectUrl(buffer: ArrayBuffer): string {
  const blob = new Blob([buffer], { type: 'model/gltf-binary' });
  return URL.createObjectURL(blob);
}
