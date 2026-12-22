import type { SnapshotState } from "./useSnapshot";
import type { SpatialObject } from "@/lib/spatial/objects";
import { FACILITIES, ZONE_GEOMETRY } from "@/lib/spatial/airport";
import { isAlertClosed } from "@/airport/services/alertRules";
import { bizDate, formatBiz, parseBizTime } from "@/lib/metrics/time";
import { isAuthorizationEffective, isPresent } from "@/lib/metrics/metrics";

export interface DetailRow { k: string; v: string; tone?: "warn" | "alarm" | "muted" | "ok" }
export interface DetailLink { id: string; label: string; kind: string }
export interface DetailModel {
  id: string;
  kind: string;
  title: string;
  subtitle?: string;
  badge?: { text: string; tone: "ok" | "warn" | "alarm" | "muted" };
  rows: DetailRow[];
  related: DetailLink[];
  history: Array<{ id: string; text: string; time: string }>;
  spatial: string[];
  admin?: { href: string; label: string };
  zoneId?: string | null;
}

const admin = (route: string, id: string, label: string) => ({ href: `/admin#/${route}?id=${encodeURIComponent(id)}`, label });
const fmt = (s: string | null | undefined) => (s ? s.slice(0, 16) : "—");

export function buildDetail(id: string, st: SnapshotState, objects: SpatialObject[], now: number): DetailModel | null {
  const obj = objects.find((o) => o.id === id);
  const zoneName = (zid: string | null | undefined) => st.zones.find((z) => z.id === zid)?.name ?? "—";
  const deptName = (did: string) => st.departments.find((d) => d.id === did)?.name ?? "—";
  const posNotes = (o?: SpatialObject): string[] => {
    if (!o) return [];
    if (!o.pos) return [`无定位：${o.noPosReason ?? "无位置数据"}`];
    return [
      `${o.pos.quality === "SIMULATED" ? "模拟位置" : "公开参考位置"} · ${o.pos.precision === "zone" ? "仅区域级" : "点位"}`,
      `来源：${o.pos.source}`, `方法：${o.pos.method}`, `精度：${o.pos.accuracy}`,
      `坐标：${o.pos.lat.toFixed(5)}°N, ${o.pos.lon.toFixed(5)}°E (WGS84)${o.pos.updatedAt ? ` · 更新 ${o.pos.updatedAt}` : ""}`,
    ];
  };
  const [kind, ...rest] = id.split(":");
  const ref = rest.join(":");

  if (kind === "alert") {
    const a = st.alerts.find((x) => x.id === ref);
    if (!a) return null;
    const related: DetailLink[] = [];
    const g = a.ground;
    if (g?.targetId) {
      if (g.targetKind === "personnel") {
        const p = st.personnel.find((x) => x.id === g.targetId);
        if (p) related.push({ id: `person:${p.id}`, label: `人员 ${p.name}`, kind: "person" });
      } else if (g.targetKind === "vehicle") {
        const v = st.vehicles.find((x) => x.id === g.targetId);
        if (v) related.push({ id: `vehicle:${v.id}`, label: `车辆 ${v.plateNumber}`, kind: "vehicle" });
      }
    }
    if (g?.deviceId) {
      const b = st.badges.find((x) => x.id === g.deviceId);
      const t = st.terminals.find((x) => x.id === g.deviceId);
      if (b) related.push({ id: `device:badge:${b.id}`, label: `工牌 ${b.code}`, kind: "device" });
      if (t) related.push({ id: `device:terminal:${t.id}`, label: `终端 ${t.code}`, kind: "device" });
    }
    related.push({ id: `zone:${a.zoneId}`, label: `区域 ${zoneName(a.zoneId)}`, kind: "zone" });
    const hist = st.alerts
      .filter((x) => x.id !== a.id && (x.zoneId === a.zoneId || (g?.targetId && x.ground?.targetId === g.targetId)))
      .sort((x, y) => (y.triggeredAt > x.triggeredAt ? 1 : -1)).slice(0, 5)
      .map((x) => ({ id: `alert:${x.id}`, text: `${x.category} · ${x.status}`, time: fmt(x.triggeredAt) }));
    const assignee = a.assigneeId ? st.personnel.find((p) => p.id === a.assigneeId)?.name : null;
    return {
      id, kind, title: a.title, subtitle: `${a.alertNo} · ${a.category}`,
      badge: { text: `${a.risk.level}风险 · ${a.status}`, tone: isAlertClosed(a.status) ? "muted" : a.risk.level === "高" ? "alarm" : a.risk.level === "中" ? "warn" : "ok" },
      rows: [
        { k: "发生时间", v: a.triggeredAt },
        { k: "所在区域", v: `${zoneName(a.zoneId)}${a.locationDetail ? ` · ${a.locationDetail}` : ""}` },
        { k: "数据来源", v: `${a.source} / ${a.sourceDevice}` },
        { k: "处理状态", v: a.status, tone: isAlertClosed(a.status) ? "muted" : "warn" },
        { k: "责任人", v: assignee ?? "未指派", tone: assignee ? undefined : "muted" },
        { k: "影响", v: a.impact || "—" },
        { k: "数据性质", v: a.dataOrigin, tone: "muted" },
      ],
      related, history: hist, spatial: posNotes(obj),
      admin: admin("alerts", a.id, "在后台处置该告警"), zoneId: a.zoneId,
    };
  }

  if (kind === "person") {
    const p = st.personnel.find((x) => x.id === ref);
    if (!p) return null;
    const badge = st.badges.find((b) => b.id === p.badgeId);
    const auths = st.authorizations.filter((a) => a.personnelIds.includes(p.id));
    const effective = auths.filter((a) => isAuthorizationEffective(a, now));
    const rec = st.runwayAccessRecords.find((r) => r.targetType === "personnel" && r.targetId === p.id && isPresent(r));
    const trainingOk = p.safetyTrainingValidUntil >= bizDate(now);
    const related: DetailLink[] = [];
    if (badge) related.push({ id: `device:badge:${badge.id}`, label: `工牌 ${badge.code}`, kind: "device" });
    if (rec) related.push({ id: `zone:${rec.zoneId}`, label: `区域 ${zoneName(rec.zoneId)}`, kind: "zone" });
    st.alerts.filter((a) => a.ground?.targetId === p.id).forEach((a) => related.push({ id: `alert:${a.id}`, label: `告警 ${a.alertNo}`, kind: "alert" }));
    return {
      id, kind, title: p.name, subtitle: `${p.empNo} · ${p.post}`,
      badge: { text: rec ? (rec.status === "异常告警" ? "在场 · 异常" : "当前在场") : "不在场", tone: rec?.status === "异常告警" ? "alarm" : rec ? "ok" : "muted" },
      rows: [
        { k: "所属部门", v: deptName(p.departmentId) },
        { k: "人员类型", v: p.personType },
        { k: "工牌绑定", v: badge ? `${badge.code}（${badge.onlineStatus}${badge.onlineStatus === "在线" ? ` · 电量 ${badge.battery}%` : ""}）` : "未绑定", tone: badge ? undefined : "warn" },
        { k: "授权状态", v: effective.length ? `有效 ${effective.length} 项（${effective.map((a) => a.code).join("、")}）` : auths.length ? "无有效授权（均已失效/未生效）" : "无授权方案", tone: effective.length ? "ok" : "warn" },
        { k: "安全培训", v: `有效期至 ${p.safetyTrainingValidUntil}`, tone: trainingOk ? undefined : "alarm" },
        { k: "当前区域", v: rec ? zoneName(rec.zoneId) : "—" },
        { k: "最后上报", v: badge ? badge.lastReportAt : "—", tone: badge ? undefined : "muted" },
      ],
      related,
      history: st.runwayAccessRecords.filter((r) => r.targetType === "personnel" && r.targetId === p.id)
        .sort((a, b) => (b.enterTime > a.enterTime ? 1 : -1)).slice(0, 5)
        .map((r) => ({ id: `rec:${r.id}`, text: `${r.recordNo} · ${r.status} · ${zoneName(r.zoneId)}`, time: fmt(r.enterTime) })),
      spatial: posNotes(obj), admin: admin("personnel", p.id, "在后台查看人员档案"), zoneId: rec?.zoneId,
    };
  }

  if (kind === "vehicle") {
    const v = st.vehicles.find((x) => x.id === ref);
    if (!v) return null;
    const term = st.terminals.find((t) => t.id === v.terminalId);
    const auths = st.authorizations.filter((a) => a.vehicleIds.includes(v.id));
    const effective = auths.filter((a) => isAuthorizationEffective(a, now));
    const rec = st.runwayAccessRecords.find((r) => r.targetType === "vehicle" && r.targetId === v.id && isPresent(r));
    const related: DetailLink[] = [];
    if (term) related.push({ id: `device:terminal:${term.id}`, label: `终端 ${term.code}`, kind: "device" });
    if (rec) related.push({ id: `zone:${rec.zoneId}`, label: `区域 ${zoneName(rec.zoneId)}`, kind: "zone" });
    st.alerts.filter((a) => a.ground?.targetId === v.id).forEach((a) => related.push({ id: `alert:${a.id}`, label: `告警 ${a.alertNo}`, kind: "alert" }));
    return {
      id, kind, title: v.plateNumber, subtitle: `${v.vehicleType} · ${v.vehicleCode}`,
      badge: { text: rec ? (rec.status === "异常告警" ? "在场 · 异常" : "当前在场") : v.runStatus, tone: rec?.status === "异常告警" ? "alarm" : rec ? "ok" : "muted" },
      rows: [
        { k: "所属部门", v: deptName(v.departmentId) },
        { k: "驾驶员", v: v.driverName },
        { k: "运行状态", v: v.runStatus },
        { k: "车载终端", v: term ? `${term.code}（${term.onlineStatus} · 信号${term.signalQuality}）` : "未绑定", tone: term ? undefined : "warn" },
        { k: "授权状态", v: effective.length ? `有效 ${effective.length} 项` : "无有效授权", tone: effective.length ? "ok" : "warn" },
        { k: "年检有效期", v: v.inspectionValidUntil, tone: v.inspectionValidUntil >= bizDate(now) ? undefined : "alarm" },
        { k: "最后心跳", v: term ? term.lastHeartbeatAt : "—", tone: term ? undefined : "muted" },
      ],
      related,
      history: st.runwayAccessRecords.filter((r) => r.targetType === "vehicle" && r.targetId === v.id)
        .sort((a, b) => (b.enterTime > a.enterTime ? 1 : -1)).slice(0, 5)
        .map((r) => ({ id: `rec:${r.id}`, text: `${r.recordNo} · ${r.status} · ${zoneName(r.zoneId)}`, time: fmt(r.enterTime) })),
      spatial: posNotes(obj), admin: admin("vehicles", v.id, "在后台查看车辆档案"), zoneId: rec?.zoneId,
    };
  }

  if (kind === "device") {
    const [dk, ...r2] = ref.split(":");
    const did = r2.join(":");
    if (dk === "badge") {
      const b = st.badges.find((x) => x.id === did);
      if (!b) return null;
      const holder = st.personnel.find((p) => p.id === b.holderId);
      const bs = st.baseStations.find((s) => s.id === b.baseStationId);
      return {
        id, kind: "device", title: `工牌 ${b.code}`, subtitle: b.model,
        badge: { text: b.onlineStatus, tone: b.onlineStatus === "在线" ? "ok" : b.onlineStatus === "异常" ? "warn" : "muted" },
        rows: [
          { k: "佩戴人员", v: holder ? holder.name : "未绑定", tone: holder ? undefined : "muted" },
          { k: "发放状态", v: b.issueStatus },
          { k: "电量", v: `${b.battery}%`, tone: b.battery < 20 ? "warn" : undefined },
          { k: "信号 (RSSI)", v: `${b.signalDbm} dBm` },
          { k: "接入基站", v: bs ? bs.name : "—" },
          { k: "所在区域", v: zoneName(b.zoneId) },
          { k: "最后上报", v: b.lastReportAt },
          { k: "数据来源", v: b.dataSource, tone: "muted" },
          { k: "定位精度", v: "设备未提供精度字段", tone: "muted" },
        ],
        related: [
          ...(holder ? [{ id: `person:${holder.id}`, label: `人员 ${holder.name}`, kind: "person" }] : []),
          ...(bs ? [{ id: `station:${bs.id}`, label: `基站 ${bs.code}`, kind: "station" }] : []),
        ],
        history: b.anomalies.slice(0, 5).map((x) => ({ id: x.id, text: `${x.type} · ${x.detail}`, time: fmt(x.time) })),
        spatial: posNotes(objects.find((o) => o.id === `person:${b.holderId}`)), admin: admin("badges", b.id, "在后台查看工牌"), zoneId: b.zoneId,
      };
    }
    const t = st.terminals.find((x) => x.id === did);
    if (!t) return null;
    const veh = st.vehicles.find((v) => v.id === t.vehicleId);
    const bs = st.baseStations.find((s) => s.id === t.baseStationId);
    return {
      id, kind: "device", title: `车载终端 ${t.code}`, subtitle: t.model,
      badge: { text: t.onlineStatus, tone: t.onlineStatus === "在线" ? "ok" : t.onlineStatus === "异常" ? "warn" : "muted" },
      rows: [
        { k: "所属车辆", v: veh ? veh.plateNumber : "未绑定", tone: veh ? undefined : "muted" },
        { k: "信号质量", v: `${t.signalQuality}（${t.rssiDbm} dBm）` },
        { k: "供电", v: t.batteryOrVoltage },
        { k: "定位置信度", v: t.positioningConfidence, tone: "muted" },
        { k: "接入基站", v: bs ? bs.name : "—" },
        { k: "所在区域", v: zoneName(t.zoneId) },
        { k: "最后心跳", v: t.lastHeartbeatAt },
        { k: "数据来源", v: t.dataSource, tone: "muted" },
      ],
      related: [
        ...(veh ? [{ id: `vehicle:${veh.id}`, label: `车辆 ${veh.plateNumber}`, kind: "vehicle" }] : []),
        ...(bs ? [{ id: `station:${bs.id}`, label: `基站 ${bs.code}`, kind: "station" }] : []),
      ],
      history: t.faultLogs.slice(0, 5).map((x) => ({ id: x.id, text: `${x.level} · ${x.detail}`, time: fmt(x.time) })),
      spatial: posNotes(objects.find((o) => o.id === `vehicle:${t.vehicleId}`)), admin: admin("terminals", t.id, "在后台查看车载终端"), zoneId: t.zoneId,
    };
  }

  if (kind === "station") {
    const s = st.baseStations.find((x) => x.id === ref);
    if (!s) return null;
    const conn = [
      ...st.badges.filter((b) => b.baseStationId === s.id).map((b) => ({ id: `device:badge:${b.id}`, label: `工牌 ${b.code}`, kind: "device" })),
      ...st.terminals.filter((t) => t.baseStationId === s.id).map((t) => ({ id: `device:terminal:${t.id}`, label: `终端 ${t.code}`, kind: "device" })),
    ];
    return {
      id, kind, title: s.name, subtitle: `5G-A 基站 · ${s.code}`,
      badge: { text: s.online ? "在线" : "离线", tone: s.online ? "ok" : "muted" },
      rows: [
        { k: "所属区域", v: zoneName(s.zoneId) },
        { k: "覆盖率", v: `${s.signalCoverage}%（适配器模拟指标）`, tone: "muted" },
        { k: "时延", v: `${s.latencyMs} ms（适配器模拟指标）`, tone: "muted" },
        { k: "接入数", v: `${s.connectedCount}`, tone: "muted" },
        { k: "最后更新", v: "基站台账未提供时间戳", tone: "muted" },
      ],
      related: conn, history: [], spatial: posNotes(obj), zoneId: s.zoneId,
    };
  }

  if (kind === "zone") {
    const z = st.zones.find((x) => x.id === ref);
    if (!z) return null;
    const present = objects.filter((o) => o.zoneId === z.id);
    const openAlerts = st.alerts.filter((a) => a.zoneId === z.id && !isAlertClosed(a.status));
    const g = ZONE_GEOMETRY[z.id];
    return {
      id, kind, title: z.name, subtitle: `${z.code} · ${z.level}`,
      badge: { text: openAlerts.length ? `${openAlerts.length} 条未闭环告警` : "无未闭环告警", tone: openAlerts.length ? "alarm" : "ok" },
      rows: [
        { k: "区域说明", v: z.description },
        { k: "区域内人员", v: `${present.filter((o) => o.kind === "person").length}` },
        { k: "区域内车辆", v: `${present.filter((o) => o.kind === "vehicle").length}` },
        { k: "区域内基站", v: `${present.filter((o) => o.kind === "station").length}` },
        { k: "未闭环告警", v: `${openAlerts.length}`, tone: openAlerts.length ? "alarm" : undefined },
      ],
      related: [
        ...present.filter((o) => o.kind !== "alert").map((o) => ({ id: o.id, label: `${o.kind === "person" ? "人员" : o.kind === "vehicle" ? "车辆" : "基站"} ${o.label}`, kind: o.kind })),
        ...openAlerts.map((a) => ({ id: `alert:${a.id}`, label: `告警 ${a.alertNo}`, kind: "alert" })),
      ],
      history: [],
      spatial: [g ? (g.quality === "SIMULATED" ? "模拟边界（非机场确认的管控边界）" : "公开参考轮廓（OSM）") : "无几何", ...(g ? [g.basis] : [])],
      zoneId: z.id,
    };
  }

  if (kind === "facility") {
    const f = FACILITIES.find((x) => x.id === id);
    if (!f) return null;
    return {
      id, kind, title: f.name, subtitle: "三维建筑 · 模拟资产", badge: { text: "SIMULATED", tone: "warn" },
      rows: [
        { k: "模型", v: `${f.model}（Sculta 生成 GLB）` },
        { k: "坐标", v: `${f.lat.toFixed(5)}°N, ${f.lon.toFixed(5)}°E (WGS84)` },
        { k: "高度基准", v: "贴地显示；未使用设施测绘高程", tone: "muted" },
      ],
      related: [], history: [], spatial: [f.basis],
    };
  }

  if (kind === "ref") {
    const names: Record<string, string> = { runway: "跑道 01/19（OSM）", taxiway: "平行滑行道（OSM）", apron: "机坪（OSM）", terminal: "航站楼轮廓（OSM）", boundary: "机场边界（OSM）" };
    return {
      id, kind, title: names[ref] ?? ref, subtitle: "公开参考数据 · 非测绘成果", badge: { text: "PUBLIC REF", tone: "muted" },
      rows: [{ k: "来源", v: "OpenStreetMap contributors（ODbL）" }, { k: "可信度", v: "众包描绘，未经机场确认", tone: "warn" }],
      related: [], history: [], spatial: ["不得作为机场正式 GIS / 测绘成果使用"],
    };
  }
  return null;
}

export { formatBiz, parseBizTime };
