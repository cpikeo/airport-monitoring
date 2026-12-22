import test from "node:test";
import assert from "node:assert/strict";
import { computeMetrics, isAuthorizationEffective, type MetricsInput } from "./metrics.ts";
import { parseBizTime, resolveRange, startOfBizDay, bizDate, formatBiz } from "./time.ts";

const NOW = parseBizTime("2026-12-22 16:48:29")!;

test("业务时间按 Asia/Shanghai 解析，与运行时区无关", () => {
  assert.equal(new Date(parseBizTime("2026-12-22 00:00:00")!).toISOString(), "2026-12-21T16:00:00.000Z");
  assert.equal(formatBiz(parseBizTime("2026-12-22 08:30:00")!), "2026-12-22 08:30:00");
  assert.equal(parseBizTime("垃圾"), null);
  // UTC 16:30 已是上海次日 00:30
  assert.equal(bizDate(Date.parse("2026-12-21T16:30:00Z")), "2026-12-22");
});

test("时间范围：今日/7天/30天与上一周期等长紧邻", () => {
  const t = resolveRange("today", NOW);
  assert.equal(t.start, startOfBizDay(NOW));
  assert.equal(t.prevEnd, t.start);
  assert.equal(t.end - t.start, t.start - t.prevStart);
  const w = resolveRange("7d", NOW);
  assert.equal(bizDate(w.start), "2026-12-16");
  assert.equal(w.bucket, "day");
  assert.equal(resolveRange("30d", NOW).bucketCount, 30);
  const c = resolveRange("custom", NOW, { from: "2026-12-10", to: "2026-12-12" });
  assert.equal(c.end - c.start, 3 * 86_400_000);
  assert.equal(resolveRange("custom", NOW, { from: "2026-12-12", to: "2026-12-10" }).key, "today");
});

const state = {
  alerts: [
    { id: "a1", triggeredAt: "2026-12-18 14:28:32", status: "待核实", dataOrigin: "演示数据" },
    { id: "a2", triggeredAt: "2026-12-18 12:00:00", status: "已完成", dataOrigin: "演示数据" },
    { id: "a3", triggeredAt: "2026-12-22 09:00:00", status: "误报", dataOrigin: "演示数据" },
    { id: "a4", triggeredAt: "2026-12-22 10:00:00", status: "处置中", dataOrigin: "演示数据" },
  ],
  runwayAccessRecords: [
    { id: "r1", targetType: "personnel", enterTime: "2026-12-18 14:05:00", exitTime: null, status: "在场" },
    { id: "r2", targetType: "vehicle", enterTime: "2026-12-18 13:58:00", exitTime: null, status: "异常告警" },
    { id: "r3", targetType: "vehicle", enterTime: "2026-12-18 12:15:00", exitTime: "2026-12-18 13:30:00", status: "已离场" },
    { id: "r4", targetType: "personnel", enterTime: "2026-12-22 08:00:00", exitTime: null, status: "待审批" },
  ],
  inspections: [
    { id: "i1", planDate: "2026-12-18", status: "已完成" },
    { id: "i2", planDate: "2026-12-18", status: "待执行" },
    { id: "i3", planDate: "2026-12-19", status: "已完成" },
  ],
  authorizations: [
    { id: "u1", status: "已授权", validFrom: "2026-12-01", validTo: "2027-03-31" },
    { id: "u2", status: "已授权", validFrom: "2026-11-01", validTo: "2026-11-30" },
    { id: "u3", status: "待审批", validFrom: "2026-12-01", validTo: "2027-03-31" },
  ],
  baseStations: [{ id: "b1", online: true }, { id: "b2", online: false }],
  badges: [
    { id: "g1", onlineStatus: "在线", issueStatus: "已发放", dataSource: "模拟适配器" },
    { id: "g2", onlineStatus: "离线", issueStatus: "已发放", dataSource: "模拟适配器" },
    { id: "g3", onlineStatus: "在线", issueStatus: "库存待发", dataSource: "模拟适配器" },
  ],
  terminals: [],
} as unknown as MetricsInput;

test("核心口径：今日仅计今日；在场；新增 vs 待处置；授权有效期；巡检率", () => {
  const today = computeMetrics(state, resolveRange("today", NOW), NOW).metrics;
  assert.equal(today.access.value, 1); // 12-18 的记录不计入今日
  assert.equal(today.alertsNew.value, 2);
  assert.equal(today.alertsPending.value, 2); // a1 待核实 + a4 处置中；已完成/误报不计
  assert.equal(today.personnel.value, 1);
  assert.equal(today.vehicles.value, 1);
  assert.equal(today.auth.value, 1); // 过期 / 待审批均不计
  assert.equal(today.inspections.value, null); // 今日无计划 → null，不补 0/100
  const week = computeMetrics(state, resolveRange("7d", NOW), NOW).metrics;
  assert.equal(week.access.value, 4);
  assert.equal(week.inspections.value, 66.7);
});

test("设备在线率：分别统计，工牌仅计已发放，空集合为 null", () => {
  const m = computeMetrics(state, resolveRange("today", NOW), NOW).metrics;
  assert.equal(m.stations.value, 50);
  assert.equal(m.badges.value, 50);
  assert.equal(m.terminals.value, null);
  assert.equal(m.badges.trust, "SIMULATED");
});

test("同期对比：历史未覆盖上一周期时标「数据不足」且不补零", () => {
  const r = computeMetrics(state, resolveRange("30d", NOW), NOW);
  assert.equal(r.metrics.alertsNew.comparison, "insufficient");
  assert.equal(r.series.alerts.previous, null);
  const r2 = computeMetrics(state, resolveRange("today", NOW), NOW); // 上一周期=昨日，最早数据 12-18 ≤ 12-21
  assert.equal(r2.metrics.alertsNew.comparison, "ok");
  assert.equal(r.series.devices.available, false);
});

test("授权有效期边界（含首尾日）", () => {
  const a = { status: "已授权", validFrom: "2026-12-22", validTo: "2026-12-22" } as never;
  assert.equal(isAuthorizationEffective(a, NOW), true);
  assert.equal(isAuthorizationEffective(a, NOW + 86_400_000), false);
});
