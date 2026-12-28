/**
 * 真实地形：AWS Terrain Tiles（Terrarium 编码 DEM，Web Mercator）。
 *
 * 场景以机场基准面为 0 高程（与业务数据的离地高度一致），因此地形高度统一减去
 * 机场基准高程；飞行区范围按场坪整平处理，避免 30m 级 DEM 噪声穿插跑道。
 */
import type * as CesiumNS from "cesium";
import { ZPBS_ARP } from "../utils/geospatial";

const URL = (z: number, x: number, y: number) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const MAX_LEVEL = 14;
const SIZE = 65;

const tiles = new Map<string, Promise<Uint8ClampedArray>>();

function loadTile(z: number, x: number, y: number) {
  const key = `${z}/${x}/${y}`;
  let p = tiles.get(key);
  if (!p) {
    p = fetch(URL(z, x, y))
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.blob();
      })
      .then((b) => createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" }))
      .then((img) => {
        const c = document.createElement("canvas");
        c.width = c.height = 256;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, 256, 256).data;
      });
    p.catch(() => tiles.delete(key));
    tiles.set(key, p);
    if (tiles.size > 160) tiles.delete(tiles.keys().next().value!);
  }
  return p;
}

const elevation = (d: Uint8ClampedArray, px: number, py: number) => {
  const i = (py * 256 + px) * 4;
  return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;
};

/** 0 = 场坪（整平），1 = 原始地形 */
function reliefWeight(lon: number, lat: number) {
  const e = (lon - ZPBS_ARP.lon) * 111320 * Math.cos((ZPBS_ARP.lat * Math.PI) / 180);
  const n = (lat - ZPBS_ARP.lat) * 110750;
  const h = (ZPBS_ARP.runwayHeadingDeg * Math.PI) / 180;
  const cross = e * Math.cos(h) - n * Math.sin(h);
  const along = e * Math.sin(h) + n * Math.cos(h);
  const d = Math.hypot(Math.max(0, Math.abs(cross + 200) - 650), Math.max(0, Math.abs(along) - 1600));
  const t = Math.min(1, d / 800);
  return t * t * (3 - 2 * t);
}

const tileXY = (lon: number, lat: number, z: number) => {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
};

/** 双线性采样单张瓦片（fx, fy ∈ 0..1） */
function sample(d: Uint8ClampedArray, fx: number, fy: number) {
  const px = Math.min(254.999, Math.max(0, fx * 256 - 0.5)), py = Math.min(254.999, Math.max(0, fy * 256 - 0.5));
  const x = Math.floor(px), y = Math.floor(py), u = px - x, v = py - y;
  return (
    (elevation(d, x, y) * (1 - u) + elevation(d, x + 1, y) * u) * (1 - v) +
    (elevation(d, x, y + 1) * (1 - u) + elevation(d, x + 1, y + 1) * u) * v
  );
}

let datumPromise: Promise<number> | null = null;
function datum() {
  return (datumPromise ??= (() => {
    const [fx, fy] = tileXY(ZPBS_ARP.lon, ZPBS_ARP.lat, 12);
    return loadTile(12, Math.floor(fx), Math.floor(fy))
      .then((d) => sample(d, fx % 1, fy % 1))
      .catch(() => ZPBS_ARP.elevationMsl);
  })());
}

/** 机场周边 ±4km 的同步地面高度查询（相对机场基准面），与渲染地形同源 */
export async function loadGround(): Promise<(lon: number, lat: number) => number> {
  const z = 14, R = 0.04;
  const base = await datum();
  const [x0, y0] = tileXY(ZPBS_ARP.lon - R, ZPBS_ARP.lat + R, z);
  const [x1, y1] = tileXY(ZPBS_ARP.lon + R, ZPBS_ARP.lat - R, z);
  const grid = new Map<string, Uint8ClampedArray>();
  const jobs: Promise<void>[] = [];
  for (let x = Math.floor(x0); x <= Math.floor(x1); x++)
    for (let y = Math.floor(y0); y <= Math.floor(y1); y++)
      jobs.push(loadTile(z, x, y).then((d) => void grid.set(`${x}/${y}`, d)).catch(() => {}));
  await Promise.all(jobs);
  return (lon, lat) => {
    const [fx, fy] = tileXY(lon, lat, z);
    const d = grid.get(`${Math.floor(fx)}/${Math.floor(fy)}`);
    return d ? (sample(d, fx % 1, fy % 1) - base) * reliefWeight(lon, lat) : 0;
  };
}

export function createTerrain(Cesium: typeof CesiumNS, onError: () => void) {
  let failed = false;
  const fail = () => {
    if (!failed) onError();
    failed = true;
  };
  return new Cesium.CustomHeightmapTerrainProvider({
    width: SIZE,
    height: SIZE,
    tilingScheme: new Cesium.WebMercatorTilingScheme(),
    callback: async (x: number, y: number, level: number) => {
      const out = new Float32Array(SIZE * SIZE);
      const z = Math.min(level, MAX_LEVEL);
      const k = 2 ** (level - z);
      try {
        const [data, base] = await Promise.all([loadTile(z, Math.floor(x / k), Math.floor(y / k)), datum()]);
        const n = 2 ** level;
        for (let j = 0; j < SIZE; j++) {
          const v = (y + j / (SIZE - 1)) / n;
          const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI;
          for (let i = 0; i < SIZE; i++) {
            const lon = ((x + i / (SIZE - 1)) / n) * 360 - 180;
            out[j * SIZE + i] = (sample(data, ((x % k) + i / (SIZE - 1)) / k, ((y % k) + j / (SIZE - 1)) / k) - base) * reliefWeight(lon, lat);
          }
        }
      } catch {
        fail();
      }
      return out;
    },
  });
}

/**
 * 地形光影层：由同一 DEM 计算晨间太阳方位下的山体阴影，叠加于卫星影像，
 * 使山脉、谷地与机场平原的高程层次可读。不改变影像地理内容。
 */
export function createHillshade(Cesium: typeof CesiumNS, azimuthDeg: number, elevationDeg: number) {
  const scheme = new Cesium.WebMercatorTilingScheme();
  const az = (azimuthDeg * Math.PI) / 180, el = (elevationDeg * Math.PI) / 180;
  const sun = [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
  const provider = {
    tileWidth: 256,
    tileHeight: 256,
    maximumLevel: MAX_LEVEL,
    minimumLevel: 0,
    tilingScheme: scheme,
    rectangle: scheme.rectangle,
    tileDiscardPolicy: undefined,
    errorEvent: new Cesium.Event(),
    credit: new Cesium.Credit("AWS Terrain Tiles"),
    proxy: undefined,
    hasAlphaChannel: true,
    getTileCredits: () => [],
    pickFeatures: () => undefined,
    requestImage: (x: number, y: number, level: number) => {
      const blank = document.createElement("canvas");
      blank.width = blank.height = 1;
      if (level < 9) return Promise.resolve(blank);
      return loadTile(level, x, y)
        .then((d) => {
          const N = 128;
          const c = document.createElement("canvas");
          c.width = c.height = N;
          const ctx = c.getContext("2d")!;
          const img = ctx.createImageData(N, N);
          const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** level)));
          const cell = (40075016 * Math.cos(lat)) / 2 ** level / 256;
          for (let j = 0; j < N; j++)
            for (let i = 0; i < N; i++) {
              const px = Math.min(253, i * 2 + 1), py = Math.min(253, j * 2 + 1);
              const dx = (elevation(d, px + 2, py) - elevation(d, px - 1, py)) / (3 * cell);
              const dy = (elevation(d, px, py - 1) - elevation(d, px, py + 2)) / (3 * cell);
              const nx = -dx * 1.6, ny = -dy * 1.6;
              const l = Math.hypot(nx, ny, 1);
              const diff = (nx * sun[0] + ny * sun[1] + sun[2]) / l - sun[2];
              const o = (j * N + i) * 4;
              const warm = diff > 0;
              img.data[o] = warm ? 255 : 4;
              img.data[o + 1] = warm ? 214 : 12;
              img.data[o + 2] = warm ? 165 : 28;
              img.data[o + 3] = Math.min(115, Math.abs(diff) * (warm ? 130 : 200));
            }
          ctx.putImageData(img, 0, 0);
          return c;
        })
        .catch(() => blank);
    },
  };
  return provider as unknown as CesiumNS.ImageryProvider;
}
