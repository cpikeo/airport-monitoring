/**
 * 业务实体 → 空间对象。统一以业务 ID 关联（person:{id} / vehicle:{id} / station:{id} / alert:{id}），不依赖显示名称。
 * 位置来源：
 *   - 现有数据仅有「示意图坐标 schematicPos」与区域 ID，并无 GIS 坐标。
 *   - 这里把示意图坐标作为「区域内相对位置」放入该区域的几何内（method=zone-relative-demo-placement），
 *     结果标记为 SIMULATED，精度「未验证」，不得当作真实定位。
 *   - 没有 schematicPos 或设备离线 → 不给位置（none），不伪造点位。
 */
import type { AirportPlatformState, AlertEvent, ControlledZone } from "../../airport/types/domain";
import { isAlertClosed } from "../../airport/services/alertRules.ts";
import { zoneGeometry, type SpatialRecord } from "./airport.ts";
import { isPresent } from "../metrics/metrics.ts";

export type ObjectKind = "person" | "vehicle" | "station" | "alert";
export type ObjectStatus = "normal" | "attention" | "alarm" | "offline";

export interface SpatialObject {
  id: string;
  kind: ObjectKind;
  refId: string;
  label: string;
  sub?: string;
  zoneId: string | null;
  status: ObjectStatus;
  pos: SpatialRecord | null;
  noPosReason?: string;
  /** 分层：L5 业务对象，L6 空域（模拟） */
  layer: "L5" | "L6";
}

type SpatialState = Pick<
  AirportPlatformState,
  "zones" | "baseStations" | "badges" | "terminals" | "personnel" | "vehicles" | "runwayAccessRecords" | "alerts"
>;

function placeInZone(
  zone: ControlledZone | undefined,
  sp: { x: number; y: number } | undefined,
  source: string,
  updatedAt: string | null,
): SpatialRecord | null {
  if (!zone || !sp) return null;
  const g = zoneGeometry(zone.id);
  if (!g) return null;
  const r = zone.schematicRect;
  const u = (sp.x - r.x) / r.w;
  const v = (sp.y - r.y) / r.h;
  const [lon, lat] = g.sample(u, v);
  return {
    lon, lat, heightRef: "CLAMP_TO_GROUND", originalCrs: "ZONE_RELATIVE", original: { schematic: sp, zoneId: zone.id, u, v },
    targetCrs: "WGS84", method: "zone-relative-demo-placement（示意图坐标 → 区域几何内相对位置，非 GIS 转换）",
    source, quality: "SIMULATED", accuracy: "未验证（演示放置，不代表真实位置）", precision: "point", updatedAt,
  };
}

function zoneLevelPos(zone: ControlledZone | undefined, source: string): SpatialRecord | null {
  if (!zone) return null;
  const g = zoneGeometry(zone.id);
  if (!g) return null;
  return {
    lon: g.centroid[0], lat: g.centroid[1], heightRef: "CLAMP_TO_GROUND", originalCrs: "ZONE_RELATIVE",
    original: { zoneId: zone.id }, targetCrs: "WGS84", method: "区域质心（仅区域级定位）", source,
    quality: "SIMULATED", accuracy: "区域级，无点位精度", precision: "zone", updatedAt: null,
  };
}

export function riskToStatus(a: AlertEvent): ObjectStatus {
  return a.risk.level === "高" ? "alarm" : a.risk.level === "中" ? "attention" : "normal";
}

export function buildSpatialObjects(state: SpatialState): SpatialObject[] {
  const out: SpatialObject[] = [];
  const zoneById = new Map(state.zones.map((z) => [z.id, z]));
  const badgeById = new Map(state.badges.map((b) => [b.id, b]));
  const termById = new Map(state.terminals.map((t) => [t.id, t]));
  const openAlerts = state.alerts.filter((a) => !isAlertClosed(a.status));
  const targetAlarm = new Set(openAlerts.filter((a) => a.ground?.targetId).map((a) => a.ground!.targetId as string));
  const presentRecord = new Map(state.runwayAccessRecords.filter(isPresent).map((r) => [`${r.targetType}:${r.targetId}`, r]));

  for (const s of state.baseStations) {
    out.push({
      id: `station:${s.id}`, kind: "station", refId: s.id, label: s.name, sub: s.code, zoneId: s.zoneId,
      status: s.online ? "normal" : "offline", layer: "L5",
      pos: placeInZone(zoneById.get(s.zoneId), s.schematicPos, "基站台账 schematicPos", null),
    });
  }

  for (const p of state.personnel) {
    const rec = presentRecord.get(`personnel:${p.id}`);
    if (!rec) continue;
    const badge = (p.badgeId && badgeById.get(p.badgeId)) || null;
    const live = badge && badge.onlineStatus !== "离线";
    const zone = zoneById.get(rec.zoneId);
    const pos = live ? placeInZone(zone, badge.schematicPos, `工牌 ${badge.code} 定位（模拟适配器）`, badge.lastReportAt) : null;
    out.push({
      id: `person:${p.id}`, kind: "person", refId: p.id, label: p.name, sub: p.empNo, zoneId: rec.zoneId,
      status: rec.status === "异常告警" || targetAlarm.has(p.id) ? "alarm" : !live ? "offline" : badge.onlineStatus === "异常" ? "attention" : "normal",
      pos, noPosReason: pos ? undefined : !badge ? "未绑定工牌，无定位数据" : !live ? "工牌离线，无实时定位" : "工牌无定位坐标", layer: "L5",
    });
  }

  for (const v of state.vehicles) {
    const rec = presentRecord.get(`vehicle:${v.id}`);
    if (!rec) continue;
    const term = (v.terminalId && termById.get(v.terminalId)) || null;
    const live = term && term.onlineStatus !== "离线";
    const zone = zoneById.get(rec.zoneId);
    const pos = live ? placeInZone(zone, term.schematicPos, `车载终端 ${term.code} 定位（模拟适配器）`, term.lastHeartbeatAt) : null;
    out.push({
      id: `vehicle:${v.id}`, kind: "vehicle", refId: v.id, label: v.plateNumber, sub: v.vehicleType, zoneId: rec.zoneId,
      status: rec.status === "异常告警" || targetAlarm.has(v.id) ? "alarm" : !live ? "offline" : term.onlineStatus === "异常" ? "attention" : "normal",
      pos, noPosReason: pos ? undefined : !term ? "未绑定车载终端，无定位数据" : !live ? "终端离线，无实时定位" : "终端无定位坐标", layer: "L5",
    });
  }

  const byId = new Map(out.map((o) => [o.refId + o.kind, o]));
  for (const a of state.alerts) {
    const closed = isAlertClosed(a.status);
    let pos: SpatialRecord | null = null;
    let layer: "L5" | "L6" = "L5";
    if (a.domain === "airspace" && a.airspace) {
      layer = "L6";
      pos = {
        lon: a.airspace.longitude, lat: a.airspace.latitude, heightRef: "CLAMP_TO_GROUND", originalCrs: "WGS84",
        original: { lon: a.airspace.longitude, lat: a.airspace.latitude, altitudeM: a.airspace.altitudeM },
        targetCrs: "WGS84", method: "事件自带经纬度（演示数据，未做转换）", source: "空域事件演示数据",
        quality: "SIMULATED", accuracy: "演示数据，无真实空域数据源", precision: "point", updatedAt: a.triggeredAt,
      };
    } else if (a.ground?.targetId) {
      const t = byId.get(a.ground.targetId + (a.ground.targetKind === "vehicle" ? "vehicle" : "person"));
      if (t?.pos) pos = { ...t.pos, source: `${t.pos.source}（经告警关联目标）` };
    }
    if (!pos) pos = zoneLevelPos(zoneById.get(a.zoneId), "告警所属区域");
    out.push({
      id: `alert:${a.id}`, kind: "alert", refId: a.id, label: a.title, sub: a.alertNo, zoneId: a.zoneId,
      status: closed ? "offline" : riskToStatus(a), pos, layer,
      noPosReason: pos ? undefined : "区域无几何数据",
    });
  }
  return out;
}
