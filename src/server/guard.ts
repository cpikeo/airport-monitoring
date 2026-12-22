/**
 * 服务端写入守卫：权限、状态流转、审计链完整性校验。
 * 前端隐藏按钮只是体验层；真正的权限边界在这里执行。
 *
 * 仅校验「已有业务制度能支撑」的规则（状态机沿用 domainLogic 中的定义）。
 * 跑道侵入判定、危险等级、处置时限等没有制度依据的内容不在此处硬编码。
 */
import {
  canTransitionAlertStatus,
  canTransitionAuthStatus,
  canTransitionInspectionStatus,
} from "@/airport/services/domainLogic";
import { ALERT_ACTIONS } from "@/airport/services/alertRules";
import type { AirportPlatformState, AlertStatus, AuthStatus, InspectionStatus } from "@/airport/types/domain";

export type CollectionKey = Exclude<keyof AirportPlatformState, "currentUserId">;

export const COLLECTION_KEYS: CollectionKey[] = [
  "zones",
  "baseStations",
  "departments",
  "permissions",
  "roles",
  "users",
  "personnel",
  "badges",
  "vehicles",
  "terminals",
  "authorizations",
  "runwayAccessRecords",
  "inspections",
  "alerts",
  "logs",
];

export type Row = Record<string, any> & { id: string };

export interface ChangeSet {
  upserts: Partial<Record<CollectionKey, Row[]>>;
  deletes: Partial<Record<CollectionKey, string[]>>;
}

export interface Actor {
  id: string;
  displayName: string;
  ip: string;
  perms: Set<string>;
}

export interface GuardResult {
  violations: string[];
  /** 经服务端规范化后允许写入的变更（例如覆盖 actor / ip / approver） */
  accepted: ChangeSet;
}

export function stable(value: unknown): string {
  return JSON.stringify(value, (_k, v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      return Object.keys(v as object)
        .sort()
        .reduce<Record<string, unknown>>((acc, key) => {
          acc[key] = (v as Record<string, unknown>)[key];
          return acc;
        }, {});
    }
    return v;
  });
}

const anyOf = (perms: Set<string>, ...codes: string[]) => codes.some((c) => perms.has(c));

function timelinePreserved(before: unknown[] | undefined, after: unknown[] | undefined): boolean {
  const b = before ?? [];
  const a = after ?? [];
  if (a.length < b.length) return false;
  return b.every((item, i) => stable(item) === stable(a[i]));
}

function appendedOperatorsOk(before: Row[] | undefined, after: Row[] | undefined, actorName: string): boolean {
  const b = before ?? [];
  const a = after ?? [];
  return a.slice(b.length).every((entry) => entry.operator === actorName);
}

export function evaluateChanges(
  actor: Actor,
  current: Record<CollectionKey, Row[]>,
  changes: ChangeSet,
): GuardResult {
  const violations: string[] = [];
  const accepted: ChangeSet = { upserts: {}, deletes: {} };
  const { perms } = actor;
  const deniedMsg = (module: string, code: string) => `无权限：${module}（需要 ${code}）`;

  const deletedRoleIds = new Set(changes.deletes.roles ?? []);
  const knownPermissionCodes = new Set(current.permissions.map((p) => p.code as string));

  const acceptUpsert = (key: CollectionKey, row: Row) => {
    (accepted.upserts[key] ??= []).push(row);
  };
  const acceptDelete = (key: CollectionKey, id: string) => {
    (accepted.deletes[key] ??= []).push(id);
  };

  for (const key of COLLECTION_KEYS) {
    const upserts = changes.upserts[key] ?? [];
    const deletes = changes.deletes[key] ?? [];
    if (upserts.length === 0 && deletes.length === 0) continue;

    const byId = new Map(current[key].map((r) => [r.id, r]));

    // ── 只读集合 ──
    if (key === "zones" || key === "baseStations" || key === "permissions") {
      violations.push(`「${key}」由平台/接口维护，不允许人工修改`);
      continue;
    }

    // ── 日志：仅可追加，actor / ip 由服务端覆盖 ──
    if (key === "logs") {
      if (deletes.length) violations.push("审计日志不可删除");
      for (const row of upserts) {
        if (byId.has(row.id)) {
          violations.push(`审计日志不可修改（${row.id}）`);
          continue;
        }
        acceptUpsert(key, { ...row, actor: actor.displayName, ip: actor.ip });
      }
      continue;
    }

    // ── 按集合的删除规则 ──
    for (const id of deletes) {
      const before = byId.get(id);
      if (!before) continue;
      let ok = true;
      switch (key) {
        case "departments":
          ok = perms.has("menu:sys-departments");
          if (!ok) violations.push(deniedMsg("部门管理", "menu:sys-departments"));
          else if (current.departments.some((d) => d.parentId === id))
            ((ok = false), violations.push(`部门「${before.name}」存在下级部门，不能删除`));
          else if (current.users.some((u) => u.departmentId === id) || current.personnel.some((p) => p.departmentId === id))
            ((ok = false), violations.push(`部门「${before.name}」仍有关联人员或账号，不能删除`));
          break;
        case "roles":
          ok = perms.has("menu:sys-roles");
          if (!ok) violations.push(deniedMsg("角色管理", "menu:sys-roles"));
          else if (before.builtin) ((ok = false), violations.push(`内置角色「${before.name}」不可删除`));
          break;
        case "vehicles":
        case "personnel":
          ok = perms.has("action:archive-edit");
          if (!ok) violations.push(deniedMsg("档案维护", "action:archive-edit"));
          break;
        case "badges":
        case "terminals":
          ok = anyOf(perms, "action:device-bind");
          if (!ok) violations.push(deniedMsg("设备管理", "action:device-bind"));
          break;
        default:
          ok = false;
          violations.push(`「${key}」记录不可删除，需保留追溯链路（${before.id}）`);
      }
      if (ok) acceptDelete(key, id);
    }

    // ── 按集合的新增/修改规则 ──
    for (const row of upserts) {
      const before = byId.get(row.id);
      if (before && stable(before) === stable(row)) continue; // 无变化

      let ok = true;
      let next: Row = row;
      const fail = (msg: string) => {
        ok = false;
        violations.push(msg);
      };

      switch (key) {
        case "departments":
          if (!perms.has("menu:sys-departments")) fail(deniedMsg("部门管理", "menu:sys-departments"));
          break;

        case "roles": {
          if (!perms.has("menu:sys-roles")) fail(deniedMsg("角色管理", "menu:sys-roles"));
          const codes = (row.permissionCodes as string[] | undefined) ?? [];
          const unknown = codes.filter((c) => !knownPermissionCodes.has(c));
          if (unknown.length) fail(`角色包含未知权限码：${unknown.join(", ")}`);
          // 禁止通过编辑自己的角色提升自身权限
          const ownRole = current.users.find((u) => u.id === actor.id)?.roleIds?.includes(row.id);
          if (before && ownRole) {
            const added = codes.filter((c) => !(before.permissionCodes as string[]).includes(c));
            if (added.length) fail("不能为自己所属的角色新增权限，请由其他管理员操作");
          }
          break;
        }

        case "users": {
          const canManage = perms.has("menu:sys-users");
          if (!canManage) {
            // 例外：删除角色时，仅允许同步剔除已删除的 roleId
            const onlyStripsDeleted =
              !!before &&
              perms.has("menu:sys-roles") &&
              stable({ ...before, roleIds: null }) === stable({ ...row, roleIds: null }) &&
              (before.roleIds as string[]).filter((r) => !deletedRoleIds.has(r)).join() === (row.roleIds as string[]).join();
            if (!onlyStripsDeleted) fail(deniedMsg("用户管理", "menu:sys-users"));
          } else if (before && row.id === actor.id) {
            if (stable(before.roleIds) !== stable(row.roleIds) || before.status !== row.status)
              fail("不能修改自己的角色或启停状态");
          }
          break;
        }

        case "personnel":
        case "vehicles":
          if (!perms.has("action:archive-edit")) fail(deniedMsg("档案维护", "action:archive-edit"));
          break;

        case "badges":
        case "terminals":
          if (!anyOf(perms, "action:device-bind", "action:archive-edit"))
            fail(deniedMsg("设备绑定/管理", "action:device-bind"));
          break;

        case "runwayAccessRecords": {
          if (!perms.has("menu:runway-access")) {
            fail(deniedMsg("跑道进出管理", "menu:runway-access"));
            break;
          }
          if (!before) {
            if (row.status !== "待审批" || row.approverName || row.exitTime)
              fail("新建进出申请的初始状态必须为「待审批」");
            else next = { ...row, applicantName: actor.displayName };
          } else if (before.status !== row.status) {
            if (before.status === "待审批" && (row.status === "在场" || row.status === "已驳回")) {
              if (!perms.has("action:runway-approve")) fail(deniedMsg("进出审批", "action:runway-approve"));
              else next = { ...row, approverName: actor.displayName };
            } else if ((before.status === "在场" || before.status === "异常告警") && row.status === "已离场") {
              // 登记离场：menu 权限即可
            } else fail(`进出记录状态不允许由「${before.status}」变更为「${row.status}」`);
          } else fail("进出记录除状态流转外不可修改");
          break;
        }

        case "inspections": {
          if (!perms.has("menu:inspections")) {
            fail(deniedMsg("场务巡检管理", "menu:inspections"));
            break;
          }
          if (!before) {
            if (row.status !== "待执行") fail("新建巡检任务的初始状态必须为「待执行」");
          } else if (before.status !== row.status) {
            if (!canTransitionInspectionStatus(before.status as InspectionStatus, row.status as InspectionStatus))
              fail(`巡检状态不允许由「${before.status}」变更为「${row.status}」`);
            else if (before.status === "待复核" && !perms.has("action:inspection-review"))
              fail(deniedMsg("巡检整改复核", "action:inspection-review"));
            else if (row.status === "已完成" && before.status === "执行中") {
              // 执行中 → 已完成：无需复核权限（无异常直接归档）
            }
          }
          break;
        }

        case "authorizations": {
          if (!perms.has("menu:authorizations")) {
            fail(deniedMsg("授权方案管理", "menu:authorizations"));
            break;
          }
          if (!before) {
            if (row.status !== "草稿" && row.status !== "待审批") fail("新建授权方案只能为「草稿」或「待审批」");
          } else {
            if (before.status !== row.status) {
              if (!canTransitionAuthStatus(before.status as AuthStatus, row.status as AuthStatus))
                fail(`授权状态不允许由「${before.status}」变更为「${row.status}」`);
              else if (["已授权", "已驳回", "已撤销"].includes(row.status) && !perms.has("action:auth-approve"))
                fail(deniedMsg("授权审批/撤销", "action:auth-approve"));
              else if (row.status === "已授权") next = { ...row, approverName: actor.displayName };
            }
            if (!timelinePreserved(before.auditTrail, row.auditTrail)) fail("授权审计轨迹只能追加，不可改写");
            else if (!appendedOperatorsOk(before.auditTrail, row.auditTrail, actor.displayName))
              fail("授权审计轨迹的操作人必须为当前登录用户");
          }
          break;
        }

        case "alerts": {
          if (!before) {
            fail("告警由感知链路生成，不允许人工创建");
            break;
          }
          if (!perms.has("action:alert-handle") && !perms.has("action:alert-review")) {
            fail(deniedMsg("告警核实与处置", "action:alert-handle"));
            break;
          }
          // 事件本体（分类、位置、来源、目标属性、监测证据、研判因子）由感知链路写入，处置过程不得改写
          const FROZEN = ["alertNo", "domain", "category", "title", "description", "zoneId", "locationDetail", "source", "sourceDevice", "triggeredAt", "impact", "ground", "airspace", "evidence", "dataOrigin"];
          const changed = FROZEN.find((k) => stable(before[k]) !== stable(row[k]));
          if (changed) {
            fail(`告警事件本体字段「${changed}」由感知链路写入，不可修改`);
            break;
          }
          const bRisk = before.risk ?? {};
          const rRisk = row.risk ?? {};
          if (stable(bRisk.factors) !== stable(rRisk.factors) || bRisk.autoLevel !== rRisk.autoLevel || bRisk.ruleVersion !== rRisk.ruleVersion) {
            fail("风险研判因子与系统建议等级不可改写");
            break;
          }
          const bs = before.status as AlertStatus;
          const as = row.status as AlertStatus;
          const grew = (row.timeline?.length ?? 0) > (before.timeline?.length ?? 0);
          if (bs === as) {
            if (before.assigneeId !== row.assigneeId) {
              // 转交：仅「处置中」允许，且必须追加记录、指定新责任人
              if (bs !== "处置中") fail("仅「处置中」的告警可以转交");
              else if (!perms.has("action:alert-handle")) fail(deniedMsg("告警转交", "action:alert-handle"));
              else if (!row.assigneeId) fail("转交必须指定新的责任人");
              else if (!grew) fail("转交必须追加处置记录");
            } else if (stable(before) !== stable(row)) {
              fail("告警状态未变化时不允许修改内容");
            }
          } else {
            const def = Object.values(ALERT_ACTIONS).find((d) => d.from === bs && d.to === as);
            if (!def || !canTransitionAlertStatus(bs, as)) fail(`告警状态不允许由「${bs}」变更为「${as}」`);
            else if (!perms.has(def.permission)) fail(deniedMsg(`告警「${def.label}」`, def.permission));
            else if (!grew) fail("告警状态变更必须追加处置记录");
            else if (as === "处置中" && !row.assigneeId) fail("派发处置必须指定责任人");
          }
          if (rRisk.level !== bRisk.level) {
            if (!(bs === "待核实" && as === "已确认")) fail("风险等级只能在「确认属实」时调整");
            else if (!String(rRisk.overrideReason ?? "").trim()) fail("调整风险等级必须填写原因");
          }
          if (!timelinePreserved(before.timeline, row.timeline)) fail("告警处置时间线只能追加，不可改写");
          else if (!appendedOperatorsOk(before.timeline, row.timeline, actor.displayName))
            fail("告警处置记录的操作人必须为当前登录用户");
          break;
        }
      }

      if (ok) acceptUpsert(key, next);
    }
  }

  return { violations, accepted };
}

/** 按权限裁剪下发数据：日志仅对有日志权限的用户可见；他人联系方式仅对用户管理员可见 */
export function redactState<T extends { logs: unknown[]; users: Row[] }>(state: T, actor: Actor): T {
  const next = { ...state };
  if (!actor.perms.has("menu:sys-logs")) next.logs = [];
  if (!actor.perms.has("menu:sys-users")) {
    next.users = state.users.map((u) =>
      u.id === actor.id ? u : { ...u, phone: "", email: "", lastLoginIp: "" },
    );
  }
  return next;
}

/**
 * 关联完整性校验（仅检查本次被写入的实体，避免历史数据问题阻塞所有写入）：
 * - 人员 ⇄ 工牌、车辆 ⇄ 车载终端 必须双向一致（1:1）
 * - 授权方案 / 进出记录 / 巡检任务引用的区域、人员、车辆必须存在
 * - 业务唯一键（工号、车牌、工牌号、终端号、账号、编码）不得重复
 */
export function checkIntegrity(
  current: Record<CollectionKey, Row[]>,
  accepted: ChangeSet,
): string[] {
  const errors: string[] = [];
  const merged = {} as Record<CollectionKey, Row[]>;
  for (const key of COLLECTION_KEYS) {
    const removed = new Set(accepted.deletes[key] ?? []);
    const upserts = accepted.upserts[key] ?? [];
    const upIds = new Set(upserts.map((r) => r.id));
    merged[key] = [...upserts, ...current[key].filter((r) => !removed.has(r.id) && !upIds.has(r.id))];
  }
  const find = (key: CollectionKey, id: string | null | undefined) =>
    id ? merged[key].find((r) => r.id === id) : undefined;
  const up = (key: CollectionKey) => accepted.upserts[key] ?? [];

  for (const b of up("badges")) {
    if (b.holderId) {
      const p = find("personnel", b.holderId);
      if (!p) errors.push(`工牌 ${b.code} 绑定的人员不存在`);
      else if (p.badgeId !== b.id) errors.push(`工牌 ${b.code} 与人员「${p.name}」的绑定关系不一致`);
    }
    if (b.holderId && merged.badges.some((o) => o.id !== b.id && o.holderId === b.holderId))
      errors.push(`人员已持有其他工牌，不能重复绑定（${b.code}）`);
  }
  for (const p of up("personnel")) {
    if (p.badgeId) {
      const b = find("badges", p.badgeId);
      if (!b) errors.push(`人员「${p.name}」绑定的工牌不存在`);
      else if (b.holderId !== p.id) errors.push(`人员「${p.name}」与工牌 ${b.code} 的绑定关系不一致`);
    }
  }
  for (const t of up("terminals")) {
    if (t.vehicleId) {
      const v = find("vehicles", t.vehicleId);
      if (!v) errors.push(`终端 ${t.code} 绑定的车辆不存在`);
      else if (v.terminalId !== t.id) errors.push(`终端 ${t.code} 与车辆 ${v.plateNumber} 的绑定关系不一致`);
    }
  }
  for (const v of up("vehicles")) {
    if (v.terminalId) {
      const t = find("terminals", v.terminalId);
      if (!t) errors.push(`车辆 ${v.plateNumber} 绑定的终端不存在`);
      else if (t.vehicleId !== v.id) errors.push(`车辆 ${v.plateNumber} 与终端 ${t.code} 的绑定关系不一致`);
    }
    if (!find("departments", v.departmentId)) errors.push(`车辆 ${v.plateNumber} 所属部门不存在`);
  }
  for (const p of up("personnel")) {
    if (!find("departments", p.departmentId)) errors.push(`人员「${p.name}」所属部门不存在`);
  }
  for (const a of up("authorizations")) {
    for (const z of (a.zoneIds as string[]) ?? []) if (!find("zones", z)) errors.push(`授权方案 ${a.code} 引用了不存在的区域`);
    for (const id of (a.personnelIds as string[]) ?? []) if (!find("personnel", id)) errors.push(`授权方案 ${a.code} 引用了不存在的人员`);
    for (const id of (a.vehicleIds as string[]) ?? []) if (!find("vehicles", id)) errors.push(`授权方案 ${a.code} 引用了不存在的车辆`);
    if (a.validFrom && a.validTo && a.validFrom > a.validTo) errors.push(`授权方案 ${a.code} 的生效日期晚于截止日期`);
  }
  for (const r of up("runwayAccessRecords")) {
    if (!find("zones", r.zoneId)) errors.push(`进出记录 ${r.recordNo} 引用了不存在的区域`);
    if (!find(r.targetType === "vehicle" ? "vehicles" : "personnel", r.targetId))
      errors.push(`进出记录 ${r.recordNo} 的进出对象不存在`);
  }
  for (const t of up("inspections")) {
    if (!find("personnel", t.assigneeId)) errors.push(`巡检任务 ${t.taskNo} 的执行人不存在`);
    for (const z of (t.zoneIds as string[]) ?? []) if (!find("zones", z)) errors.push(`巡检任务 ${t.taskNo} 引用了不存在的区域`);
  }
  for (const u of up("users")) {
    for (const rid of (u.roleIds as string[]) ?? []) if (!find("roles", rid)) errors.push(`账号 ${u.username} 引用了不存在的角色`);
  }

  const unique: Array<[CollectionKey, string, string]> = [
    ["personnel", "empNo", "工号"],
    ["vehicles", "plateNumber", "车牌号"],
    ["badges", "code", "工牌编号"],
    ["terminals", "code", "终端编号"],
    ["users", "username", "登录账号"],
    ["roles", "code", "角色编码"],
    ["departments", "code", "部门编码"],
  ];
  for (const [key, field, label] of unique) {
    for (const row of up(key)) {
      const v = String(row[field] ?? "").trim().toLowerCase();
      if (!v) errors.push(`${label}不能为空`);
      else if (merged[key].some((o) => o.id !== row.id && String(o[field] ?? "").trim().toLowerCase() === v))
        errors.push(`${label}「${row[field]}」已存在，不可重复`);
    }
  }
  return errors;
}
