/**
 * 告警视觉状态机（纯函数，不依赖 Cesium / React）。
 * 三个维度独立建模，互不混用：
 *   severity  风险等级  ← AlertItem.risk     决定 颜色 + 几何形状
 *   phase     处置状态  ← AlertItem.status   决定 环是否闭合 + 运动方式
 *   focus     交互焦点  ← 用户选择 / 紧急度    决定 是否脉冲、锁定框、标签层级
 */
import type { AlertItem, Risk } from "../../../data/mock";

export type Severity = "critical" | "warning" | "notice";
export type Phase = "pending" | "ack" | "responding" | "resolved";
export type Focus = "selected" | "primary" | "none";

export const PALETTE = {
  ice: "#79c5d5",
  amber: "#d8a45c",
  red: "#dc6872",
  green: "#72b49a",
  text: "#e7edf2",
} as const;

export const SEVERITY: Record<Severity, { label: string; code: string; color: string; rank: number }> = {
  critical: { label: "高危", code: "CRITICAL", color: PALETTE.red, rank: 0 },
  warning: { label: "预警", code: "WARNING", color: PALETTE.amber, rank: 1 },
  notice: { label: "提示", code: "NOTICE", color: PALETTE.ice, rank: 2 },
};

export const PHASE_LABEL: Record<Phase, string> = { pending: "待确认", ack: "已确认", responding: "处置中", resolved: "已解除" };

export const severityOf = (risk: Risk): Severity => (risk === "high" ? "critical" : risk === "mid" ? "warning" : "notice");

export const phaseOf = (a: AlertItem): Phase =>
  a.closed || a.status === "已关闭" ? "resolved" : a.status === "处置中" ? "responding" : a.status === "已确认" ? "ack" : "pending";

export const colorOf = (a: AlertItem) => (phaseOf(a) === "resolved" ? PALETTE.green : SEVERITY[severityOf(a.risk)].color);

export const TYPE_LABEL: Record<string, string> = {
  drone: "无人机", bird: "鸟类", person: "人员", vehicle: "车辆", fod: "异物", unknown: "不明目标", anomaly: "道面异常", fence: "围界",
};

export const shortId = (id: string) => id.slice(id.lastIndexOf("-") + 1);

/** 紧急度：未解除优先 → 未确认优先 → 等级 → 时间新者优先 */
export function byPriority(a: AlertItem, b: AlertItem) {
  const order: Record<Phase, number> = { pending: 0, responding: 1, ack: 2, resolved: 3 };
  return (
    Number(a.closed) - Number(b.closed) ||
    SEVERITY[severityOf(a.risk)].rank - SEVERITY[severityOf(b.risk)].rank ||
    order[phaseOf(a)] - order[phaseOf(b)] ||
    b.time.localeCompare(a.time)
  );
}

/** 整场态势等级（无未闭环告警时为 NORMAL，不制造虚假警报） */
export function airfieldState(alerts: AlertItem[]) {
  const open = alerts.filter((a) => !a.closed);
  const count = (s: Severity) => open.filter((a) => severityOf(a.risk) === s).length;
  return {
    critical: count("critical"),
    warning: count("warning"),
    notice: count("notice"),
    pending: open.filter((a) => phaseOf(a) === "pending").length,
    handled: open.filter((a) => phaseOf(a) !== "pending").length,
    open: open.length,
  };
}
