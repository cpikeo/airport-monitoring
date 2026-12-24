"use client";
import type { CesiumNS } from "./cesium-loader";

/**
 * Terrain provider for AWS Terrain Tiles ("Terrarium" encoding, Web-Mercator tiles) — public DEM, PROVISIONAL.
 *   height_m = (R·256 + G + B/256) − 32768     (orthometric / AMSL as published; geoid separation NOT applied)
 * Failure is reported through `onDegraded` so the UI can show an explicit degraded state instead of a silent flat earth.
 */
export const TERRARIUM_URL = process.env.NEXT_PUBLIC_TERRAIN_URL || "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
export const TERRAIN_MAX_LEVEL = 13;

export function createTerrariumProvider(C: CesiumNS, onDegraded: (msg: string) => void) {
  const tilingScheme = new C.WebMercatorTilingScheme();
  const levelZeroError = C.TerrainProvider.getEstimatedLevelZeroGeometricErrorForAHeightmap(C.Ellipsoid.WGS84, 65, tilingScheme.getNumberOfXTilesAtLevel(0));
  let failures = 0;
  let ok = 0;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

  const provider = {
    tilingScheme,
    hasWaterMask: false,
    hasVertexNormals: false,
    availability: undefined,
    errorEvent: new C.Event(),
    credit: new C.Credit("DEM: AWS Terrain Tiles (Terrarium) — 暂定数据，非测绘级"),
    getLevelMaximumGeometricError: (level: number) => levelZeroError / (1 << level),
    getTileDataAvailable: (_x: number, _y: number, level: number) => level <= TERRAIN_MAX_LEVEL,
    loadTileDataAvailability: () => undefined,
    requestTileGeometry(x: number, y: number, level: number, request?: InstanceType<CesiumNS["Request"]>) {
      if (level > TERRAIN_MAX_LEVEL) return undefined;
      const url = TERRARIUM_URL.replace("{z}", String(level)).replace("{x}", String(x)).replace("{y}", String(y));
      const p = C.Resource.fetchImage({ url, request, crossOrigin: "anonymous" } as never);
      if (!p) return undefined; // request throttled — Cesium retries
      return Promise.resolve(p).then((img) => {
        if (!img) return undefined;
        ctx.clearRect(0, 0, 256, 256);
        ctx.drawImage(img as CanvasImageSource, 0, 0, 256, 256);
        const px = ctx.getImageData(0, 0, 256, 256).data;
        const heights = new Float32Array(256 * 256);
        for (let i = 0, j = 0; i < heights.length; i++, j += 4) heights[i] = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
        ok++;
        return new C.HeightmapTerrainData({ buffer: heights, width: 256, height: 256, childTileMask: level < TERRAIN_MAX_LEVEL ? 15 : 0, structure: undefined, createdByUpsampling: false });
      }).catch((e: unknown) => {
        failures++;
        if (failures >= 6 && ok < failures) onDegraded(`地形服务不可用（${(e as Error)?.message ?? "加载失败"}），已降级为平坦地表`);
        return undefined;
      });
    },
  };
  return provider as unknown as InstanceType<CesiumNS["EllipsoidTerrainProvider"]>;
}
