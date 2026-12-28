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

export function createTerrain(Cesium: typeof CesiumNS, onError: () => void) {
  let failed = false;
  const fail = () => {
    if (!failed) onError();
    failed = true;
  };
  const s = 2 ** 12;
  const fx = ((ZPBS_ARP.lon + 180) / 360) * s;
  const lr = (ZPBS_ARP.lat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * s;
  const datum = loadTile(12, Math.floor(fx), Math.floor(fy))
    .then((d) => elevation(d, Math.floor((fx % 1) * 256), Math.floor((fy % 1) * 256)))
    .catch(() => ZPBS_ARP.elevationMsl);

  return new Cesium.CustomHeightmapTerrainProvider({
    width: SIZE,
    height: SIZE,
    tilingScheme: new Cesium.WebMercatorTilingScheme(),
    callback: async (x: number, y: number, level: number) => {
      const out = new Float32Array(SIZE * SIZE);
      const z = Math.min(level, MAX_LEVEL);
      const k = 2 ** (level - z);
      try {
        const [data, base] = await Promise.all([loadTile(z, Math.floor(x / k), Math.floor(y / k)), datum]);
        const n = 2 ** level;
        for (let j = 0; j < SIZE; j++) {
          const v = (y + j / (SIZE - 1)) / n;
          const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI;
          const py = Math.min(255, Math.floor((((y % k) + j / (SIZE - 1)) / k) * 256));
          for (let i = 0; i < SIZE; i++) {
            const lon = ((x + i / (SIZE - 1)) / n) * 360 - 180;
            const px = Math.min(255, Math.floor((((x % k) + i / (SIZE - 1)) / k) * 256));
            out[j * SIZE + i] = (elevation(data, px, py) - base) * reliefWeight(lon, lat);
          }
        }
      } catch {
        fail();
      }
      return out;
    },
  });
}
