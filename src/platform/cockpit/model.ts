import type { AlertItem, Risk } from "../data/mock";
import { INITIAL_TARGETS } from "./data/baoshanAirport";
import type { AirportTarget } from "./types";
import { enuToGeo, geoToEnu, interpolateWaypoints, runwayToEnu } from "./utils/geospatial";

/* ----------------------------- 设计色 ----------------------------- */
export const RISK_COLOR: Record<Risk, string> = { high: "#dc6872", mid: "#d8a45c", low: "#79c5d5" };
export const RISK_TEXT: Record<Risk, string> = { high: "高", mid: "中", low: "低" };

/* ----------------------------- 坐标换算 ----------------------------- */
/**
 * 后台态势示意图坐标（800×420）→ 跑道坐标系（米）。
 * 示意图中跑道 x:90–710 对应 2400m（左 01 端 / 右 19 端），y:206 为跑道中线，向下为航站楼一侧。
 */
export function schematicToRunway([x, y]: [number, number]) {
  if (y > 300 && x >= 500) {
    // 机坪区域单独映射到 T1 前方机坪
    return { along: (x - 620) * 1.4 - 230, cross: 270 + (y - 300) * 0.9 };
  }
  return { along: (x - 400) * (2500 / 620), cross: (y - 206) * 2.2 };
}

export function schematicToGeo(pos: [number, number], upM = 0) {
  const { along, cross } = schematicToRunway(pos);
  return enuToGeo(runwayToEnu(cross, along, upM));
}

/* ----------------------------- 时间轴 ----------------------------- */
export const WINDOW_MS = 6 * 3600_000;

export const parseTime = (s: string) => {
  const [d, t = "00:00:00"] = s.split(" ");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm, ss] = t.split(":").map(Number);
  return new Date(y, m - 1, day, hh, mm, ss || 0).getTime();
};

/** 以当前演示时钟向上取整到半小时，向前回看 6 小时 */
export function timeWindow(now: Date) {
  const half = 30 * 60_000;
  const end = Math.ceil(now.getTime() / half) * half;
  return { start: end - WINDOW_MS, end };
}

export const hm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/* ----------------------------- 态势指数 ----------------------------- */
const WEIGHT: Record<Risk, number> = { high: 5, mid: 2, low: 1 };

export function safetyPosture(alerts: AlertItem[]) {
  const open = alerts.filter((a) => !a.closed);
  const high = open.filter((a) => a.risk === "high").length;
  const mid = open.filter((a) => a.risk === "mid").length;
  const low = open.length - high - mid;
  const score = Math.max(0, 100 - open.reduce((s, a) => s + WEIGHT[a.risk], 0));
  const level = high > 0 ? "一级预警" : mid > 0 ? "重点关注" : "运行平稳";
  const color = high > 0 ? RISK_COLOR.high : mid > 0 ? RISK_COLOR.mid : "#72b49a";
  return { open, high, mid, low, score, level, color };
}

export const sortByUrgency = (list: AlertItem[]) => {
  const rank: Record<Risk, number> = { high: 0, mid: 1, low: 2 };
  return [...list].sort(
    (a, b) => Number(a.closed) - Number(b.closed) || rank[a.risk] - rank[b.risk] || b.time.localeCompare(a.time),
  );
};

/* ----------------------------- 处置流程（与后台告警管理一致） ----------------------------- */
export interface DisposalAction {
  label: string;
  patch: Partial<AlertItem>;
  msg: (id: string) => string;
  action: string;
  tone: "primary" | "ghost";
}

export const STEPS = ["发现", "确认", "处置", "闭环"] as const;

export const stepIndex = (a: AlertItem) =>
  a.status === "已关闭" ? 3 : a.status === "处置中" ? 2 : a.status === "已确认" ? 1 : 0;

export function disposalActions(a: AlertItem): DisposalAction[] {
  switch (a.status) {
    case "待核实":
      return [
        { label: "误报关闭", tone: "ghost", patch: { status: "已关闭", closed: true, resolution: "误报", reason: "值班员现场核实" }, msg: () => "已标记误报并关闭", action: "误报关闭" },
        { label: "转复核", tone: "ghost", patch: { status: "待复核", owner: "王磊" }, msg: () => "已转待复核", action: "转复核" },
        { label: "确认告警", tone: "primary", patch: { status: "已确认" }, msg: (id) => `已确认 ${id}`, action: "确认告警" },
      ];
    case "待复核":
      return [
        { label: "关闭", tone: "ghost", patch: { status: "已关闭", closed: true }, msg: () => "已关闭", action: "关闭告警" },
        { label: "复核通过", tone: "primary", patch: { status: "已确认" }, msg: (id) => `已确认 ${id}`, action: "复核通过" },
      ];
    case "已确认":
      return [{ label: "派单处置", tone: "primary", patch: { status: "处置中", owner: "张超" }, msg: () => "已派单给 张超", action: "指派告警" }];
    case "处置中":
      return [{ label: "完成处置并关闭", tone: "primary", patch: { status: "已关闭", closed: true }, msg: () => "处置完成，告警已闭环", action: "关闭告警" }];
    default:
      return [{ label: "重新打开", tone: "ghost", patch: { status: "待复核", closed: false }, msg: () => "已重新打开，转待复核", action: "重新打开告警" }];
  }
}

/* ----------------------------- 空间关联 ----------------------------- */
/** 关联仅按水平距离推算，不代表业务系统中的确认关系 */
const ASSOCIATE_M = 600;
const CATEGORY_OF_TYPE: Record<string, string> = { drone: "uav", bird: "bird", person: "personnel", vehicle: "vehicle" };

function distanceTo(target: AirportTarget, alert: AlertItem, minute: number) {
  const t = interpolateWaypoints(target.waypoints, minute, target.headingDeg);
  const a = geoToEnu({ ...schematicToGeo(alert.pos), alt: 0 });
  return Math.round(Math.hypot(t.east - a.east, t.north - a.north) / 10) * 10;
}

export function nearestTarget(alert: AlertItem, minute: number) {
  const category = CATEGORY_OF_TYPE[alert.type];
  return (
    INITIAL_TARGETS.filter((t) => !category || t.category === category)
      .map((target) => ({ target, distance: distanceTo(target, alert, minute) }))
      .filter((x) => x.distance <= ASSOCIATE_M)
      .sort((a, b) => a.distance - b.distance)[0] ?? null
  );
}

export function nearbyAlerts(target: AirportTarget, alerts: AlertItem[], minute: number) {
  return alerts
    .filter((a) => !a.closed)
    .map((alert) => ({ alert, distance: distanceTo(target, alert, minute) }))
    .filter((x) => x.distance <= ASSOCIATE_M)
    .sort((a, b) => a.distance - b.distance);
}
