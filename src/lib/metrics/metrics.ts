/**
 * 统一统计服务：后台首页与指挥中心共用的指标口径。纯函数，无 IO，可独立测试。
 * 业务状态判断全部复用现有权威逻辑（isAlertClosed 等），这里只做聚合与口径声明。
 */
import type {
  AlertEvent, AirportPlatformState, AuthorizationScheme, BadgeDevice, FiveGABaseStation,
  InspectionTask, RunwayAccessRecord, VehicleTerminal,
} from "../../airport/types/domain";
import { isAlertClosed } from "../../airport/services/alertRules.ts";
import { bizDate, bucketIndex, bucketLabels, parseBizTime, type TimeRange } from "./time.ts";

/** 数据可信等级（统一语义） */
export type Trust = "LIVE" | "SIMULATED" | "STALE" | "OFFLINE" | "UNKNOWN";

export type MetricsInput = Pick<
  AirportPlatformState,
  "alerts" | "runwayAccessRecords" | "inspections" | "authorizations" | "baseStations" | "badges" | "terminals"
>;

export type Comparison = "ok" | "insufficient" | "none";

export interface Metric {
  key: string;
  name: string;
  unit: string;
  /** null = 无法计算（分母为 0 / 无数据），界面显示「—」，不得当作 0 */
  value: number | null;
  /** 辅助文本，如 "3 / 5" */
  detail?: string;
  previous: number | null;
  comparison: Comparison;
  formula: string;
  source: string;
  filter: string;
  scope: "时间范围" | "当前快照";
  nullRule: string;
  trust: Trust;
  drill: { route: string; query?: Record<string, string> };
}

export interface Series {
  key: string;
  name: string;
  unit: string;
  labels: string[];
  current: Array<number | null>;
  previous: Array<number | null> | null;
  comparison: Comparison;
  available: boolean;
  reason?: string;
  trust: Trust;
}

export interface MetricsResult {
  range: TimeRange;
  now: number;
  metrics: Record<string, Metric>;
  series: Record<string, Series>;
  /** 业务数据最早记录时间；用于判断上一周期是否有足够历史 */
  earliest: number | null;
}

const ACTIVE_ACCESS: RunwayAccessRecord["status"][] = ["在场", "异常告警"];

/** 数据来源可信度：现有适配器全部为「模拟适配器 / 演示数据」，如实标注 SIMULATED，绝不标 LIVE */
export function deviceTrust(devs: Array<{ dataSource?: string }>): Trust {
  if (devs.length === 0) return "UNKNOWN";
  return devs.every((d) => d.dataSource === "模拟适配器") ? "SIMULATED" : "UNKNOWN";
}
export function alertTrust(alerts: Array<Pick<AlertEvent, "dataOrigin">>): Trust {
  if (alerts.length === 0) return "UNKNOWN";
  return alerts.every((a) => a.dataOrigin === "演示数据") ? "SIMULATED" : "UNKNOWN";
}

export function isPresent(r: RunwayAccessRecord): boolean {
  return ACTIVE_ACCESS.includes(r.status) && !r.exitTime;
}

export function isAuthorizationEffective(a: AuthorizationScheme, now: number): boolean {
  if (a.status !== "已授权") return false;
  const today = bizDate(now);
  return a.validFrom <= today && today <= a.validTo;
}

/** 有效设备：工牌需为「已发放」；车载终端/基站无停用字段，全部计入 */
export function effectiveBadges(badges: BadgeDevice[]): BadgeDevice[] {
  return badges.filter((b) => b.issueStatus === "已发放");
}

const inRange = (t: number | null, s: number, e: number) => t !== null && t >= s && t < e;

function earliestTime(s: MetricsInput): number | null {
  const ts: number[] = [];
  for (const a of s.alerts) { const t = parseBizTime(a.triggeredAt); if (t !== null) ts.push(t); }
  for (const r of s.runwayAccessRecords) { const t = parseBizTime(r.enterTime); if (t !== null) ts.push(t); }
  for (const i of s.inspections) { const t = parseBizTime(i.planDate); if (t !== null) ts.push(t); }
  return ts.length ? Math.min(...ts) : null;
}

function onlineRate(online: number, total: number): number | null {
  return total === 0 ? null : Math.round((online / total) * 1000) / 10;
}

function inspectionRate(tasks: InspectionTask[], r: TimeRange, previous: boolean) {
  const s = bizDate(previous ? r.prevStart : r.start);
  const e = bizDate((previous ? r.prevEnd : r.end) - 1);
  const list = tasks.filter((t) => t.planDate >= s && t.planDate <= e);
  const done = list.filter((t) => t.status === "已完成").length;
  return { total: list.length, done, rate: list.length === 0 ? null : Math.round((done / list.length) * 1000) / 10 };
}

export function computeMetrics(state: MetricsInput, range: TimeRange, now: number): MetricsResult {
  const earliest = earliestTime(state);
  const prevCovered = earliest !== null && earliest <= range.prevStart;
  const comparison: Comparison = prevCovered ? "ok" : "insufficient";

  const countIn = <T,>(list: T[], pick: (x: T) => string, previous: boolean) => {
    const s = previous ? range.prevStart : range.start;
    const e = previous ? range.prevEnd : range.end;
    return list.filter((x) => inRange(parseBizTime(pick(x)), s, e)).length;
  };

  const present = state.runwayAccessRecords.filter(isPresent);
  const alertsAll = state.alerts;
  const pending = alertsAll.filter((a) => !isAlertClosed(a.status));
  const badges = effectiveBadges(state.badges);
  const bsOnline = state.baseStations.filter((b: FiveGABaseStation) => b.online).length;
  const badgeOnline = badges.filter((b) => b.onlineStatus === "在线").length;
  const termOnline = state.terminals.filter((t: VehicleTerminal) => t.onlineStatus === "在线").length;
  const insp = inspectionRate(state.inspections, range, false);
  const inspPrev = inspectionRate(state.inspections, range, true);
  const effAuth = state.authorizations.filter((a) => isAuthorizationEffective(a, now)).length;
  const simAccess: Trust = state.runwayAccessRecords.length ? "SIMULATED" : "UNKNOWN";
  const devOnlineNote = "在线状态取自设备适配器上报的 onlineStatus/online 字段；平台未定义心跳超时阈值，不自行设定。";

  const m = (x: Omit<Metric, "previous" | "comparison"> & { previous?: number | null; comparison?: Comparison }): Metric => ({
    previous: null,
    comparison: "none",
    ...x,
  });

  const metrics: Record<string, Metric> = {
    access: m({
      key: "access", name: "进出登记", unit: "条", value: countIn(state.runwayAccessRecords, (r) => r.enterTime, false),
      previous: countIn(state.runwayAccessRecords, (r) => r.enterTime, true), comparison,
      formula: "COUNT(进出记录 WHERE 进入时间 ∈ [范围起, 范围止))",
      source: "runwayAccessRecords.enterTime", filter: "全部状态（含待审批/已驳回）按业务确认的进入时间计", scope: "时间范围",
      nullRule: "无记录时为 0（登记数是计数，0 为真实结果）；上一周期历史未覆盖时标「数据不足」",
      trust: simAccess, drill: { route: "runway-access" },
    }),
    personnel: m({
      key: "personnel", name: "当前在场人员", unit: "人", value: present.filter((r) => r.targetType === "personnel").length,
      formula: "COUNT(进出记录 WHERE 对象=人员 AND 状态∈{在场,异常告警} AND 无离场时间)",
      source: "runwayAccessRecords.status / exitTime", filter: "对象类型=人员", scope: "当前快照",
      nullRule: "无在场记录时为 0", trust: simAccess, drill: { route: "runway-access" },
    }),
    vehicles: m({
      key: "vehicles", name: "当前在场车辆", unit: "辆", value: present.filter((r) => r.targetType === "vehicle").length,
      formula: "COUNT(进出记录 WHERE 对象=车辆 AND 状态∈{在场,异常告警} AND 无离场时间)",
      source: "runwayAccessRecords.status / exitTime", filter: "对象类型=车辆", scope: "当前快照",
      nullRule: "无在场记录时为 0", trust: simAccess, drill: { route: "runway-access" },
    }),
    alertsNew: m({
      key: "alertsNew", name: "新增告警", unit: "条", value: countIn(alertsAll, (a) => a.triggeredAt, false),
      previous: countIn(alertsAll, (a) => a.triggeredAt, true), comparison,
      formula: "COUNT(告警 WHERE 触发时间 ∈ [范围起, 范围止))",
      source: "alerts.triggeredAt", filter: "按首次触发时间计，状态流转不重复计入", scope: "时间范围",
      nullRule: "无告警为 0；上一周期历史未覆盖时标「数据不足」", trust: alertTrust(alertsAll), drill: { route: "alerts" },
    }),
    alertsPending: m({
      key: "alertsPending", name: "待处置告警", unit: "条", value: pending.length,
      formula: "COUNT(告警 WHERE 状态 ∉ {已完成, 误报, 已排除})",
      source: "alerts.status（isAlertClosed 状态机）", filter: "全部时间，未闭环即计入", scope: "当前快照",
      nullRule: "无未闭环告警为 0", trust: alertTrust(alertsAll), drill: { route: "alerts" },
    }),
    inspections: m({
      key: "inspections", name: "巡检完成率", unit: "%", value: insp.rate, detail: `${insp.done} / ${insp.total} 项`,
      previous: inspPrev.rate, comparison: inspPrev.total === 0 ? "insufficient" : comparison === "ok" ? "ok" : "insufficient",
      formula: "COUNT(状态=已完成) ÷ COUNT(计划日期 ∈ 范围) × 100",
      source: "inspections.planDate / status", filter: "按计划日期归属周期，已完成=状态已完成", scope: "时间范围",
      nullRule: "范围内无计划任务时为 null（显示「—」），不按 100% 或 0% 处理",
      trust: state.inspections.length ? "SIMULATED" : "UNKNOWN", drill: { route: "inspections" },
    }),
    auth: m({
      key: "auth", name: "有效授权", unit: "项", value: effAuth,
      formula: "COUNT(授权方案 WHERE 状态=已授权 AND 生效日 ≤ 今日(业务日) ≤ 失效日)",
      source: "authorizations.status / validFrom / validTo", filter: "同时满足状态与有效期", scope: "当前快照",
      nullRule: "无有效授权为 0", trust: state.authorizations.length ? "SIMULATED" : "UNKNOWN", drill: { route: "authorizations" },
    }),
    stations: m({
      key: "stations", name: "5G-A 基站在线", unit: "%", value: onlineRate(bsOnline, state.baseStations.length),
      detail: `${bsOnline} / ${state.baseStations.length} 台`,
      formula: "在线基站数 ÷ 基站总数 × 100", source: "baseStations.online", filter: devOnlineNote, scope: "当前快照",
      nullRule: "总数为 0 时为 null", trust: deviceTrust(state.baseStations.map(() => ({ dataSource: "模拟适配器" }))),
      drill: { route: "terminals" },
    }),
    badges: m({
      key: "badges", name: "工牌在线", unit: "%", value: onlineRate(badgeOnline, badges.length),
      detail: `${badgeOnline} / ${badges.length} 个`,
      formula: "在线工牌数 ÷ 有效工牌数 × 100", source: "badges.onlineStatus / issueStatus",
      filter: `有效工牌=发放状态为「已发放」。${devOnlineNote}`, scope: "当前快照",
      nullRule: "有效工牌为 0 时为 null", trust: deviceTrust(badges), drill: { route: "badges" },
    }),
    terminals: m({
      key: "terminals", name: "车载终端在线", unit: "%", value: onlineRate(termOnline, state.terminals.length),
      detail: `${termOnline} / ${state.terminals.length} 台`,
      formula: "在线终端数 ÷ 终端总数 × 100", source: "terminals.onlineStatus", filter: devOnlineNote, scope: "当前快照",
      nullRule: "总数为 0 时为 null", trust: deviceTrust(state.terminals), drill: { route: "terminals" },
    }),
  };

  // —— 序列 ——
  const labels = bucketLabels(range);
  const countSeries = (key: string, name: string, unit: string, times: Array<number | null>, trust: Trust): Series => {
    const cur = new Array<number | null>(range.bucketCount).fill(0);
    const prev = new Array<number | null>(range.bucketCount).fill(0);
    for (const t of times) {
      if (t === null) continue;
      const i = bucketIndex(range, t, false);
      if (i >= 0 && i < range.bucketCount) cur[i] = (cur[i] as number) + 1;
      const j = bucketIndex(range, t, true);
      if (j >= 0 && j < range.bucketCount) prev[j] = (prev[j] as number) + 1;
    }
    return {
      key, name, unit, labels, current: cur, previous: prevCovered ? prev : null,
      comparison, available: times.length > 0, reason: times.length ? undefined : "暂无记录", trust,
    };
  };

  // 巡检完成率按业务日分桶；小时口径下无意义，退化为当日单值
  const inspCur: Array<number | null> = [];
  const inspPrevSeries: Array<number | null> = [];
  const dayStep = 86_400_000;
  const dayCount = range.bucket === "day" ? range.bucketCount : 1;
  for (let i = 0; i < dayCount; i++) {
    const d = bizDate(range.bucket === "day" ? range.start + i * dayStep : range.start);
    const dp = bizDate(range.bucket === "day" ? range.prevStart + i * dayStep : range.prevStart);
    const rate = (day: string) => {
      const l = state.inspections.filter((t) => t.planDate === day);
      return l.length ? Math.round((l.filter((t) => t.status === "已完成").length / l.length) * 100) : null;
    };
    inspCur.push(rate(d));
    inspPrevSeries.push(rate(dp));
  }
  const inspLabels = Array.from({ length: dayCount }, (_, i) => bizDate(range.start + i * dayStep).slice(5));

  const series: Record<string, Series> = {
    alerts: countSeries("alerts", "告警触发", "条", state.alerts.map((a) => parseBizTime(a.triggeredAt)), alertTrust(alertsAll)),
    access: countSeries("access", "进出登记", "条", state.runwayAccessRecords.map((r) => parseBizTime(r.enterTime)), simAccess),
    inspections: {
      key: "inspections", name: "巡检完成率", unit: "%", labels: inspLabels, current: inspCur,
      previous: prevCovered ? inspPrevSeries : null, comparison,
      available: inspCur.some((v) => v !== null), reason: "该范围内无计划任务（null 不补零）",
      trust: state.inspections.length ? "SIMULATED" : "UNKNOWN",
    },
    devices: {
      key: "devices", name: "设备在线率", unit: "%", labels: [], current: [], previous: null, comparison: "none",
      available: false, reason: "平台尚未采集设备在线状态的历史时序，仅有当前快照；不以补零或推算曲线代替。",
      trust: "UNKNOWN",
    },
  };

  return { range, now, metrics, series, earliest };
}
