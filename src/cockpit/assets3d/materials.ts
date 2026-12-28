/**
 * PBR 材质库与程序化贴图。按真实物理材质区分：沥青、混凝土、金属屋面、玻璃幕墙、橡胶、漆面、羽毛、植被。
 * 贴图在浏览器中以 Canvas 生成后嵌入 GLB。
 */
export interface Material {
  color: [number, number, number, number];
  metal: number;
  rough: number;
  emissive?: [number, number, number];
  map?: string;
  normal?: string;
  emissiveMap?: string;
  /** 贴图铺贴尺寸（米） */
  tile?: number;
  double?: boolean;
  alpha?: "BLEND" | "MASK";
}

const c = (r: number, g: number, b: number, a = 1): [number, number, number, number] => [r, g, b, a];
const m = (color: Material["color"], metal: number, rough: number, extra: Partial<Material> = {}): Material => ({ color, metal, rough, ...extra });

export const MATERIALS = {
  /* 场道 */
  asphalt: m(c(0.075, 0.08, 0.088), 0, 0.93, { map: "asphalt", normal: "grain", tile: 14 }),
  shoulder: m(c(0.14, 0.145, 0.15), 0, 0.95, { map: "asphalt", tile: 9 }),
  concrete: m(c(0.24, 0.245, 0.245), 0, 0.86, { map: "slab", normal: "slabN", tile: 20 }),
  paintWhite: m(c(0.82, 0.83, 0.82), 0, 0.62),
  paintYellow: m(c(0.82, 0.55, 0.06), 0, 0.6),
  paintRed: m(c(0.55, 0.05, 0.04), 0, 0.55),
  road: m(c(0.11, 0.115, 0.125), 0, 0.92),
  water: m(c(0.015, 0.04, 0.055), 0.2, 0.1),
  /* 建筑 */
  roofMetal: m(c(0.3, 0.37, 0.43), 0.35, 0.42, { map: "seam", normal: "seamN", tile: 8 }),
  roofEdge: m(c(0.7, 0.74, 0.78), 0.45, 0.34),
  roofFlat: m(c(0.2, 0.21, 0.22), 0, 0.9, { map: "asphalt", tile: 6 }),
  roofBlue: m(c(0.12, 0.3, 0.55), 0.3, 0.5, { map: "seam", tile: 6 }),
  roofTile: m(c(0.38, 0.09, 0.06), 0, 0.75, { map: "seam", tile: 3 }),
  membrane: m(c(0.82, 0.83, 0.81), 0, 0.7),
  curtain: m(c(1, 1, 1), 0.35, 0.12, { map: "curtain", emissiveMap: "curtainGlow", emissive: [0.55, 0.42, 0.24], tile: 12 }),
  facade: m(c(0.62, 0.64, 0.68), 0, 0.75, { map: "facade", emissiveMap: "facadeGlow", emissive: [0.5, 0.38, 0.2], tile: 12.8 }),
  towerGlass: m(c(0.05, 0.13, 0.17, 0.82), 0.5, 0.05, { alpha: "BLEND", double: true }),
  skyGlass: m(c(0.04, 0.12, 0.15), 0.55, 0.08),
  stucco: m(c(0.42, 0.41, 0.39), 0, 0.85),
  stone: m(c(0.2, 0.2, 0.21), 0, 0.8),
  massing: m(c(0.2, 0.21, 0.22), 0, 0.9),
  steel: m(c(0.5, 0.53, 0.57), 0.65, 0.38),
  steelDark: m(c(0.09, 0.1, 0.12), 0.45, 0.5),
  titanium: m(c(0.66, 0.69, 0.73), 0.6, 0.3),
  warm: m(c(0.9, 0.75, 0.5), 0, 0.6, { emissive: [0.6, 0.42, 0.18] }),
  sign: m(c(1, 1, 1), 0, 0.5, { map: "sign", emissiveMap: "sign", emissive: [0.6, 0.6, 0.6], tile: 1 }),
  fence: m(c(0.55, 0.6, 0.64), 0.4, 0.5, { map: "mesh", alpha: "MASK", double: true, tile: 2 }),
  /* 航空器 / 车辆 */
  hull: m(c(0.8, 0.82, 0.84), 0.15, 0.32),
  fuselage: m(c(1, 1, 1), 0.15, 0.3, { map: "fuselage", tile: 37.6 }),
  wing: m(c(0.52, 0.55, 0.59), 0.35, 0.38),
  liveryBlue: m(c(0.02, 0.1, 0.32), 0.2, 0.28),
  liveryRed: m(c(0.45, 0.025, 0.03), 0.2, 0.28),
  liveryTeal: m(c(0.01, 0.22, 0.26), 0.2, 0.28),
  intake: m(c(0.02, 0.022, 0.026), 0.4, 0.45),
  glass: m(c(0.015, 0.03, 0.045), 0.6, 0.06),
  rubber: m(c(0.018, 0.018, 0.02), 0, 0.88),
  rim: m(c(0.45, 0.47, 0.5), 0.7, 0.35),
  fireRed: m(c(0.55, 0.018, 0.012), 0.2, 0.3),
  tankWhite: m(c(0.76, 0.78, 0.8), 0.3, 0.25),
  vehicleYellow: m(c(0.9, 0.55, 0.01), 0.15, 0.35),
  vehicleBlue: m(c(0.02, 0.12, 0.28), 0.25, 0.32),
  plastic: m(c(0.035, 0.038, 0.045), 0.05, 0.42),
  droneShell: m(c(0.14, 0.15, 0.17), 0.2, 0.34),
  carbon: m(c(0.015, 0.016, 0.02), 0.3, 0.38),
  rotorBlur: m(c(0.5, 0.55, 0.6, 0.16), 0, 0.5, { alpha: "BLEND", double: true }),
  lampAmber: m(c(1, 0.55, 0.05), 0, 0.3, { emissive: [1, 0.48, 0.02] }),
  lampRed: m(c(1, 0.08, 0.05), 0, 0.3, { emissive: [1, 0.05, 0.03] }),
  lampGreen: m(c(0.1, 1, 0.4), 0, 0.3, { emissive: [0.05, 0.9, 0.3] }),
  lampWhite: m(c(1, 0.96, 0.88), 0, 0.3, { emissive: [1, 0.92, 0.75] }),
  statusOk: m(c(0.15, 0.8, 0.9), 0, 0.3, { emissive: [0.08, 0.65, 0.8] }),
  statusWarn: m(c(1, 0.6, 0.1), 0, 0.3, { emissive: [0.9, 0.45, 0.03] }),
  /* 人员 / 生物 / 植被 */
  hiVis: m(c(0.65, 0.85, 0.02), 0, 0.7, { emissive: [0.08, 0.11, 0] }),
  cloth: m(c(0.03, 0.045, 0.075), 0, 0.9),
  skin: m(c(0.45, 0.24, 0.15), 0, 0.65),
  craneGrey: m(c(0.27, 0.29, 0.31), 0, 0.82, { double: true }),
  featherDark: m(c(0.035, 0.035, 0.04), 0, 0.75, { double: true }),
  featherWhite: m(c(0.86, 0.86, 0.83), 0, 0.72, { double: true }),
  featherBrown: m(c(0.17, 0.085, 0.035), 0, 0.8, { double: true }),
  featherBuff: m(c(0.5, 0.36, 0.2), 0, 0.8, { double: true }),
  featherSlate: m(c(0.14, 0.16, 0.2), 0.1, 0.65, { double: true }),
  beak: m(c(0.85, 0.5, 0.05), 0, 0.5),
  leaf: m(c(0.022, 0.055, 0.022), 0, 0.95),
  leafLight: m(c(0.045, 0.082, 0.025), 0, 0.95),
  bark: m(c(0.08, 0.05, 0.03), 0, 0.95),
} satisfies Record<string, Material>;

export type MatKey = keyof typeof MATERIALS;

/* ------------------------------ 贴图 ------------------------------ */
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvas(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  paint(el.getContext("2d")!);
  return el;
}

const fill = (g: CanvasRenderingContext2D, css: string, x = 0, y = 0, w = g.canvas.width, h = g.canvas.height) => {
  g.fillStyle = css;
  g.fillRect(x, y, w, h);
};

function speckle(g: CanvasRenderingContext2D, n: number, lo: number, hi: number, size = 2) {
  for (let i = 0; i < n; i++) {
    const v = Math.round(lo + rnd() * (hi - lo));
    fill(g, `rgb(${v},${v},${v})`, rnd() * g.canvas.width, rnd() * g.canvas.height, size, size);
  }
}

/** 高度图 → 切线空间法线贴图 */
function normalFrom(src: HTMLCanvasElement, strength: number) {
  const { width: w, height: h } = src;
  const d = src.getContext("2d")!.getImageData(0, 0, w, h).data;
  return canvas(w, h, (g) => {
    const out = g.createImageData(w, h);
    const at = (x: number, y: number) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y - 1) - at(x, y + 1)) * strength;
        const l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
        out.data[i] = (nx / l / 2 + 0.5) * 255;
        out.data[i + 1] = (ny / l / 2 + 0.5) * 255;
        out.data[i + 2] = (1 / l / 2 + 0.5) * 255;
        out.data[i + 3] = 255;
      }
    g.putImageData(out, 0, 0);
  });
}

const slab = () =>
  canvas(256, 256, (g) => {
    fill(g, "#e6e6e6");
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        const v = 222 + Math.round(rnd() * 26);
        fill(g, `rgb(${v},${v},${v - 3})`, x * 64, y * 64, 64, 64);
      }
    speckle(g, 2200, 180, 245);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = "rgba(60,55,45,.07)";
      g.beginPath();
      g.ellipse(rnd() * 256, rnd() * 256, 8 + rnd() * 20, 4 + rnd() * 9, rnd() * 3, 0, 7);
      g.fill();
    }
    for (let i = 0; i <= 256; i += 64) {
      fill(g, "#8d8d8d", i - 1, 0, 2, 256);
      fill(g, "#8d8d8d", 0, i - 1, 256, 2);
    }
  });

const seam = () =>
  canvas(128, 128, (g) => {
    fill(g, "#dcdcdc");
    speckle(g, 500, 205, 232, 1);
    for (let x = 0; x < 128; x += 16) {
      fill(g, "#ffffff", x, 0, 2, 128);
      fill(g, "#9a9a9a", x + 2, 0, 1, 128);
    }
    fill(g, "#b4b4b4", 0, 63, 128, 1);
  });

/** 幕墙：12m × 12m = 6 列竖梃 × 3 层 */
const curtain = (glow: boolean) =>
  canvas(256, 256, (g) => {
    seed = 5;
    fill(g, glow ? "#000" : "#10242f");
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 6; x++) {
        const px = x * (256 / 6), py = y * (256 / 3);
        const lit = rnd();
        if (glow) fill(g, lit > 0.55 ? `rgba(255,214,150,${(lit - 0.45) * 0.9})` : "rgba(90,120,140,.08)", px, py + 24, 43, 56);
        else {
          const v = rnd() * 18;
          fill(g, `rgb(${18 + v},${48 + v},${64 + v * 1.3})`, px, py, 43, 86);
          fill(g, "rgba(170,210,230,.1)", px, py, 43, 30);
        }
      }
    if (!glow) {
      for (let x = 0; x <= 256; x += 256 / 6) fill(g, "#aeb9c2", x - 1, 0, 2.5, 256);
      for (let y = 0; y <= 256; y += 256 / 3) {
        fill(g, "#c3ccd4", 0, y - 3, 256, 6);
        fill(g, "#7d8a94", 0, y + 22, 256, 1.5);
      }
    }
  });

/** 办公 / 后勤建筑立面：12.8m × 12.8m = 4 层 */
const facade = (glow: boolean) =>
  canvas(256, 256, (g) => {
    seed = 23;
    fill(g, glow ? "#000" : "#b9b6ae");
    if (!glow) speckle(g, 1400, 165, 195);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 5; x++) {
        const px = x * 51.2 + 10, py = y * 64 + 18;
        const lit = rnd();
        if (glow) {
          if (lit > 0.72) fill(g, `rgba(255,208,140,${(lit - 0.6) * 1.6})`, px, py, 31, 28);
          continue;
        }
        fill(g, "#e2e0da", px - 2, py - 2, 35, 33);
        fill(g, "#1f323f", px, py, 31, 28);
        fill(g, "rgba(150,190,215,.28)", px, py, 31, 9);
        fill(g, "#e2e0da", px + 15, py, 1.5, 28);
      }
    if (!glow) for (let y = 0; y <= 256; y += 64) fill(g, "#96938b", 0, y - 2, 256, 3);
  });

/** 机身：u = 周向（0 为右舷水平线，0.25 为顶部），v = 机尾→机头 */
const fuselage = () =>
  canvas(512, 1024, (g) => {
    fill(g, "#eef1f4");
    fill(g, "#aab3bd", 512 * 0.62, 0, 512 * 0.26, 1024); // 腹部
    for (const u of [0.04, 0.46]) {
      fill(g, "#b9c1ca", u * 512 - 9, 160, 1.5, 730);
      for (let y = 190; y < 860; y += 14) {
        g.fillStyle = "#14222f";
        g.beginPath();
        g.ellipse(u * 512, y, 4.5, 3.6, 0, 0, 7);
        g.fill();
      }
      for (const y of [176, 500, 876]) {
        g.strokeStyle = "#7f8a95";
        g.lineWidth = 1.5;
        g.strokeRect(u * 512 - 14, y - 10, 28, 15);
      }
    }
    for (let y = 100; y < 1000; y += 128) fill(g, "rgba(120,130,140,.16)", 0, y, 512, 1);
  });

const mesh = () =>
  canvas(64, 64, (g) => {
    g.strokeStyle = "#dfe6ea";
    g.lineWidth = 3;
    for (let i = -64; i < 128; i += 16) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 64, 64);
      g.moveTo(i + 64, 0);
      g.lineTo(i, 64);
      g.stroke();
    }
    fill(g, "#eef2f4", 0, 0, 64, 5);
    fill(g, "#eef2f4", 0, 0, 4, 64);
  });

const sign = () =>
  canvas(1024, 128, (g) => {
    fill(g, "#0e1b26");
    g.fillStyle = "#f4f7fa";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '600 76px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
    g.fillText("保 山 云 瑞 机 场", 512, 68);
  });

const GENERATORS: Record<string, () => HTMLCanvasElement> = {
  asphalt: () =>
    canvas(256, 256, (g) => {
      fill(g, "#dadada");
      speckle(g, 5200, 165, 255);
      for (let i = 0; i < 26; i++) fill(g, `rgba(0,0,0,${rnd() * 0.09})`, rnd() * 256, 0, 1 + rnd() * 3, 256);
    }),
  grain: () => normalFrom(canvas(128, 128, (g) => (fill(g, "#808080"), speckle(g, 2600, 70, 190))), 0.7),
  slab,
  slabN: () => normalFrom(slab(), 1.6),
  seam,
  seamN: () => normalFrom(seam(), 2.2),
  curtain: () => curtain(false),
  curtainGlow: () => curtain(true),
  facade: () => facade(false),
  facadeGlow: () => facade(true),
  fuselage,
  mesh,
  sign,
};

const cache = new Map<string, { bytes: Uint8Array; mime: string }>();

export function textureBytes(key: string) {
  let hit = cache.get(key);
  if (!hit) {
    seed = 11;
    const mime = key === "mesh" || key.endsWith("N") || key === "grain" ? "image/png" : "image/jpeg";
    const url = GENERATORS[key]().toDataURL(mime, 0.9);
    const bin = atob(url.slice(url.indexOf(",") + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    cache.set(key, (hit = { bytes, mime }));
  }
  return hit;
}
