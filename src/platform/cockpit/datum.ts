/**
 * 跑道基准 Runway Datum：全场空地事件的统一坐标语言。
 *   里程 K —— 距 01 端（南端）入口沿跑道中线的米数，向 19 端为正
 *   侧距   —— 距中线的横向距离（西侧为航站楼侧）
 *   场高   —— 相对机场基准面高度
 * 跑道端点与方位来自影像量测（PROVISIONAL），换算结果不可用于运行放行。
 */
import { ZPBS_ARP } from "./utils/geospatial";

export const HALF_RUNWAY = ZPBS_ARP.runwayLengthM / 2;
export const STRIP_HALF_M = 75;
export const THRESHOLD_OFFSET_M = 60;
export const APPROACH_LENGTH_M = 3000;
export const APPROACH_SLOPE = 0.02;

const rad = (ZPBS_ARP.runwayHeadingDeg * Math.PI) / 180;

export interface DatumPoint {
  /** 以跑道中点为 0 的纵向坐标，向 19 端（北）为正 */
  along: number;
  /** 向西（航站楼侧）为正 */
  west: number;
  agl: number;
}

export const toDatum = (east: number, north: number, agl = 0): DatumPoint => ({
  along: east * Math.sin(rad) + north * Math.cos(rad),
  west: -(east * Math.cos(rad) - north * Math.sin(rad)),
  agl,
});

export function chainage(along: number) {
  const k = Math.round((along + HALF_RUNWAY) / 10) * 10;
  const sign = k < 0 ? "−" : "";
  const abs = Math.abs(k);
  return `K${sign}${Math.floor(abs / 1000)}+${String(abs % 1000).padStart(3, "0")}`;
}

export const lateral = (west: number) => (Math.abs(west) < 5 ? "中线" : `${west > 0 ? "西" : "东"} ${Math.round(Math.abs(west) / 5) * 5} m`);

/** 按空间位置给出的区域判读（示意，不等同于业务系统判定） */
export function zoneOf({ along, west, agl }: DatumPoint) {
  const beyond = Math.abs(along) - HALF_RUNWAY;
  if (agl > 6) {
    const d = beyond - THRESHOLD_OFFSET_M;
    if (d > 0 && d <= APPROACH_LENGTH_M && Math.abs(west) <= STRIP_HALF_M + d * 0.1)
      return agl >= d * APPROACH_SLOPE ? "进近面上方" : "进近面下方";
    return agl < 120 ? "低空" : "空域";
  }
  if (beyond <= THRESHOLD_OFFSET_M && Math.abs(west) <= STRIP_HALF_M) return "跑道升降带内";
  return west > STRIP_HALF_M ? "航站区一侧" : "场道外围";
}
