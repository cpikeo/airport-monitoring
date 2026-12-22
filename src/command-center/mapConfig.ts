/**
 * 地图服务选型与配置（详见 README「地图技术选型」）。
 *
 * 主渲染方案：CesiumJS（开源引擎，仅负责渲染）+ 在线 WGS84 影像/地形服务。
 *  - 首选 天地图（国家地理信息公共服务平台）：影像 img_w / 矢量 vec_w / 地形晕渲 ter_w + 注记 cia/cva/cta，
 *    WMTS（EPSG:3857 瓦片，CGCS2000≈WGS84）。需自行在天地图控制台申请「浏览器端」Key 并绑定域名白名单：
 *    NEXT_PUBLIC_TIANDITU_KEY。该 Key 属浏览器端 Key，本身会出现在前端请求中，安全依赖域名白名单与配额，
 *    不得使用具备服务端权限的 Key。
 *  - 地形：天地图地形服务 swdx（同一 Key），或 Cesium ion World Terrain（NEXT_PUBLIC_CESIUM_ION_TOKEN）。
 *  - 无 Key 时回退：Esri World Imagery 等 ArcGIS Online 公共瓦片（WGS84，署名要求）。仅用于开发预览，
 *    商用/生产请先确认 Esri 服务条款，或配置天地图 Key。可设 NEXT_PUBLIC_MAP_FALLBACK=off 禁用回退。
 *  - 不使用高德：高德瓦片为 GCJ-02 偏移坐标系，与 WGS84 的 OSM/机场 GIS 叠加会产生 50–700 m 错位；
 *    且高德 JS API 自带渲染引擎，与 Cesium 并存属于重复引擎。仅保留 GCJ-02 转换工具以便后续对接高德 POI/地名。
 */
import type { Basemap } from "./types";

const TK = process.env.NEXT_PUBLIC_TIANDITU_KEY?.trim() || "";
const ION = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN?.trim() || "";
const FALLBACK_OFF = process.env.NEXT_PUBLIC_MAP_FALLBACK === "off";

export interface TileSource {
  url: string;
  subdomains?: string[];
  maximumLevel: number;
  credit: string;
}
export interface MapPlan {
  provider: "tianditu" | "esri-dev-fallback" | "none";
  providerName: string;
  tianditu: boolean;
  ion: boolean;
  /** 配置缺失导致无法加载底图时的说明 */
  blocked: string | null;
  base: Record<Basemap, TileSource | null>;
  labels: Record<Basemap, TileSource | null>;
  terrain: { kind: "tianditu" | "ion" | "none"; url?: string };
  noteForUi: string;
}

const td = (layer: string, matrix: string, max = 18): TileSource => ({
  url: `https://t{s}.tianditu.gov.cn/${layer}_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TK}`,
  subdomains: ["0", "1", "2", "3", "4", "5", "6", "7"],
  maximumLevel: max,
  credit: `天地图 · 国家地理信息公共服务平台（${matrix}）`,
});

const esri = (path: string, max: number, credit: string): TileSource => ({
  url: `https://services.arcgisonline.com/ArcGIS/rest/services/${path}/MapServer/tile/{z}/{y}/{x}`,
  maximumLevel: max,
  credit,
});

export function getMapPlan(): MapPlan {
  if (TK) {
    return {
      provider: "tianditu", providerName: "天地图（WMTS）", tianditu: true, ion: !!ION, blocked: null,
      base: { satellite: td("img", "影像"), vector: td("vec", "矢量"), relief: td("ter", "地形晕渲", 14) },
      labels: { satellite: td("cia", "影像注记"), vector: td("cva", "矢量注记"), relief: td("cta", "地形注记", 14) },
      terrain: ION ? { kind: "ion" } : { kind: "tianditu", url: `https://t0.tianditu.gov.cn/mapservice/swdx?tk=${TK}` },
      noteForUi: "底图：天地图（审图号以天地图官网标注为准）",
    };
  }
  if (!FALLBACK_OFF) {
    return {
      provider: "esri-dev-fallback", providerName: "Esri World Imagery（开发预览回退）", tianditu: false, ion: !!ION, blocked: null,
      base: {
        satellite: esri("World_Imagery", 18, "Esri, Maxar, Earthstar Geographics, and the GIS User Community"),
        vector: esri("World_Street_Map", 18, "Esri, HERE, Garmin, OpenStreetMap contributors"),
        relief: esri("World_Shaded_Relief", 13, "Esri, USGS, NOAA"),
      },
      labels: {
        satellite: esri("Reference/World_Boundaries_and_Places", 18, "Esri"),
        vector: null,
        relief: esri("Reference/World_Boundaries_and_Places", 13, "Esri"),
      },
      terrain: ION ? { kind: "ion" } : { kind: "none" },
      noteForUi: "未配置天地图 Key：当前为开发预览回退底图（Esri），生产使用前请配置 NEXT_PUBLIC_TIANDITU_KEY 或确认 Esri 授权",
    };
  }
  return {
    provider: "none", providerName: "未配置", tianditu: false, ion: !!ION,
    blocked: "未配置地图服务：请设置 NEXT_PUBLIC_TIANDITU_KEY（天地图浏览器端 Key）。已禁用无 Key 回退底图。",
    base: { satellite: null, vector: null, relief: null }, labels: { satellite: null, vector: null, relief: null },
    terrain: { kind: "none" }, noteForUi: "地图服务未配置",
  };
}
export const CESIUM_ION_TOKEN = ION;
