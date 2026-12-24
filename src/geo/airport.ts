import { bearingOf, makeEnuFrame, fromEnu, toEnu, type EnuFrame, type Vec3 } from "./coords.ts";

/**
 * Baoshan Yunrui Airport (ZPBS) reference geometry.
 *
 * Runway end points are the first/last node of OSM way 24223570 (aeroway=runway, community-traced, source=bing),
 * i.e. PROVISIONAL, not surveyed. Field elevation 1662 m AMSL is the OSM aerodrome `ele` tag
 * (published values range 1662–1664.5 m depending on source) — PROVISIONAL.
 */
export const RUNWAY_01_END = { lon: 99.165162, lat: 25.0419514 } as const; // threshold of RWY 01 (south end)
export const RUNWAY_19_END = { lon: 99.1701253, lat: 25.0625844 } as const; // threshold of RWY 19 (north end)
export const FIELD_ELEVATION_AMSL = 1662;
export const PUBLISHED_RUNWAY = { lengthM: 2400, widthM: 45, designators: "01/19", source: "Wikipedia / CAAC public summary (not an AIP extract)" } as const;

export const ARP_LONLAT = {
  lon: (RUNWAY_01_END.lon + RUNWAY_19_END.lon) / 2,
  lat: (RUNWAY_01_END.lat + RUNWAY_19_END.lat) / 2,
} as const;

/** Local ENU frame: origin = runway midpoint, ground plane at field elevation (AMSL). */
export const FRAME: EnuFrame = makeEnuFrame(ARP_LONLAT.lon, ARP_LONLAT.lat, FIELD_ELEVATION_AMSL);

const s01 = toEnu(FRAME, RUNWAY_01_END.lon, RUNWAY_01_END.lat);
const s19 = toEnu(FRAME, RUNWAY_19_END.lon, RUNWAY_19_END.lat);

export const RUNWAY = {
  start: s01 as Vec3,
  end: s19 as Vec3,
  /** length of the OSM centreline (m) */
  lengthM: Math.hypot(s19[0] - s01[0], s19[1] - s01[1]),
  /** true bearing 01→19 (deg clockwise from north) */
  headingDeg: bearingOf(s19[0] - s01[0], s19[1] - s01[1]),
};

const H = (RUNWAY.headingDeg * Math.PI) / 180;
/** unit vectors (east,north) along the runway toward 19 and to its LEFT (west side, terminal side) */
export const FWD: [number, number] = [Math.sin(H), Math.cos(H)];
export const LEFT: [number, number] = [-Math.cos(H), Math.sin(H)];

/** Runway-relative coordinates (metres from RWY-01 threshold; left positive) → local ENU. */
export function runwayToEnu(along: number, left: number, up = 0): Vec3 {
  return [
    RUNWAY.start[0] + FWD[0] * along + LEFT[0] * left,
    RUNWAY.start[1] + FWD[1] * along + LEFT[1] * left,
    up,
  ];
}
export function enuToRunway(e: number, n: number): { along: number; left: number } {
  const dx = e - RUNWAY.start[0], dy = n - RUNWAY.start[1];
  return { along: dx * FWD[0] + dy * FWD[1], left: dx * LEFT[0] + dy * LEFT[1] };
}

/**
 * SCHEMATIC REGISTRATION (PROVISIONAL).
 * The legacy back-office stores alert positions in an 800×420 SVG schematic (runway: x 90…710 at y 206).
 * These are not survey coordinates. We register the schematic onto the real runway with an affine map:
 *   along  = (x − 90) · (runway length / 620)
 *   left   = (y − 206) · 1.6 m/unit         (the schematic is not to scale across-track; 1.6 keeps the apron/terminal row
 *                                            at the real ~250–300 m west offset of the OSM terminal)
 * Replace with real device/target coordinates as soon as the sensors report them.
 */
export const SCHEMATIC = { x0: 90, runwayY: 206, xSpan: 620, crossScale: 1.6 } as const;
export function schematicToEnu(x: number, y: number): Vec3 {
  const sAlong = RUNWAY.lengthM / SCHEMATIC.xSpan;
  return runwayToEnu((x - SCHEMATIC.x0) * sAlong, (y - SCHEMATIC.runwayY) * SCHEMATIC.crossScale);
}
export function schematicToGeo(x: number, y: number) {
  const [e, n] = schematicToEnu(x, y);
  const g = fromEnu(FRAME, e, n, 0);
  return { lon: g.lon, lat: g.lat };
}
/** Schematic metres-per-unit along-runway, used to convert schematic radii (e.g. 5G-A coverage) to metres. */
export const SCHEMATIC_M_PER_UNIT = () => RUNWAY.lengthM / SCHEMATIC.xSpan;

/* --------------------------- Geo data readiness matrix --------------------------- */

export type Verification = "VERIFIED" | "PROVISIONAL" | "SIMULATED" | "UNVERIFIED" | "MISSING";

export interface GeoReadinessRow {
  id: string;
  name: string;
  source: string;
  license: string;
  acquired: string;
  crs: string;
  accuracy: string;
  resolution: string;
  coverage: string;
  refresh: string;
  status: Verification;
  note: string;
}

export const GEO_READINESS: GeoReadinessRow[] = [
  { id: "aerodrome", name: "机场边界", source: "OpenStreetMap way 142693951", license: "ODbL 1.0", acquired: "2026-12-24", crs: "WGS84 / EPSG:4326", accuracy: "未测绘（众包描绘，数米级）", resolution: "矢量", coverage: "保山云瑞机场", refresh: "手动导入", status: "PROVISIONAL", note: "不是用地红线；待机场提供 CGCS2000 正式边界。" },
  { id: "runway", name: "跑道 01/19", source: "OpenStreetMap way 24223570（source=bing）", license: "ODbL 1.0", acquired: "2026-12-24", crs: "WGS84 / EPSG:4326", accuracy: "未测绘（影像描绘）", resolution: "矢量中心线", coverage: "跑道全长", refresh: "手动导入", status: "PROVISIONAL", note: "中心线 ≈2.3 km，公开资料为 2400 m；入口坐标未经 AIP/测绘核验。" },
  { id: "taxiway", name: "滑行道", source: "OpenStreetMap（34 段）", license: "ODbL 1.0", acquired: "2026-12-24", crs: "WGS84 / EPSG:4326", accuracy: "未测绘", resolution: "矢量中心线", coverage: "飞行区", refresh: "手动导入", status: "PROVISIONAL", note: "多数为短线段，连通性未经校验；车辆路径仅使用经筛选的最长连续段。" },
  { id: "apron", name: "机坪", source: "OpenStreetMap way 142693963", license: "ODbL 1.0", acquired: "2026-12-24", crs: "WGS84 / EPSG:4326", accuracy: "未测绘", resolution: "矢量面", coverage: "一期机坪", refresh: "手动导入", status: "PROVISIONAL", note: "二期机坪及机位线缺失。" },
  { id: "terminal", name: "航站楼 T2", source: "OpenStreetMap way 564039899；高度 27.8 m 取自公开资料", license: "ODbL 1.0 / 公开资料", acquired: "2026-12-24", crs: "WGS84 / EPSG:4326", accuracy: "轮廓未测绘；高度为公开数字", resolution: "L1 体量（轮廓拉伸）", coverage: "T2", refresh: "手动导入", status: "PROVISIONAL", note: "无 BIM/CAD；不得宣称高精度还原。" },
  { id: "tower", name: "塔台", source: "—", license: "—", acquired: "—", crs: "—", accuracy: "—", resolution: "—", coverage: "—", refresh: "—", status: "MISSING", note: "无位置与形体资料，场景中不绘制。" },
  { id: "roads", name: "道路", source: "OpenStreetMap highway（104 段）", license: "ODbL 1.0", acquired: "2026-12-24", crs: "WGS84 / EPSG:4326", accuracy: "未测绘", resolution: "矢量", coverage: "机场周边", refresh: "手动导入", status: "PROVISIONAL", note: "仅用于背景与周边识别。" },
  { id: "dem", name: "地形（DEM）", source: "AWS Terrain Tiles（Terrarium，Mapzen 聚合，运行时在线加载）", license: "公开数据集，需署名（见 registry.opendata.aws/terrain-tiles）", acquired: "运行时", crs: "Web Mercator 瓦片 / 正高 AMSL", accuracy: "约 30 m 级全球 DEM，非测绘级", resolution: "z≤14（约 10 m 像元）", coverage: "全球", refresh: "按需", status: "PROVISIONAL", note: "垂直基准为 AMSL；Cesium 椭球高与大地水准面差未应用（无 geoid 模型）→ 地形高度未验证。" },
  { id: "dsm", name: "DSM / DTM", source: "—", license: "—", acquired: "—", crs: "—", accuracy: "—", resolution: "—", coverage: "—", refresh: "—", status: "MISSING", note: "需要机场提供或授权采购倾斜摄影/LiDAR。" },
  { id: "imagery", name: "底图影像", source: "OpenStreetMap 标准瓦片（可通过 NEXT_PUBLIC_IMAGERY_URL 替换）", license: "ODbL / OSM 瓦片使用政策", acquired: "运行时", crs: "Web Mercator", accuracy: "—", resolution: "z≤19", coverage: "全球", refresh: "在线", status: "UNVERIFIED", note: "仅作背景参考；生产环境应换成授权影像或自建瓦片服务。不是机场 GIS 数据。" },
  { id: "buildings3d", name: "三维建筑模型", source: "—", license: "—", acquired: "—", crs: "—", accuracy: "—", resolution: "—", coverage: "—", refresh: "—", status: "MISSING", note: "无 BIM / 3D Tiles；航站楼仅为 L1 拉伸体量。" },
  { id: "schematic", name: "后台告警位置（示意图坐标）", source: "既有业务库 records.alerts[].pos（SVG 800×420）", license: "业务数据", acquired: "—", crs: "示意图像素", accuracy: "无地理含义", resolution: "—", coverage: "—", refresh: "实时", status: "SIMULATED", note: "通过仿射配准映射到真实跑道，仅供演示；接入真实设备坐标后替换。" },
];
