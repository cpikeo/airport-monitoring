import { computeMetrics } from '../../lib/metrics/metrics';
import { resolveRange } from '../../lib/metrics/time';
import { ALERT_ACTIONS, isAlertClosed } from './alertRules';
import {
  AirportPlatformState,
  AlertActionKey,
  AlertEvent,
  AlertTask,
  RiskLevel,
  AlertStatus,
  AuthStatus,
  AuthorizationScheme,
  BadgeDevice,
  InspectionStatus,
  InspectionTask,
  Personnel,
  SystemUser,
  Vehicle,
  VehicleTerminal,
} from '../types/domain';

/** 告警状态机（待核实→已确认→处置中→待复核→已完成；核实阶段可判定误报/已排除）。转交不改变状态，见 ALERT_ACTIONS.transfer */
const ALERT_TRANSITIONS: Record<AlertStatus, AlertStatus[]> = {
  待核实: ['已确认', '误报', '已排除'],
  已确认: ['处置中'],
  处置中: ['待复核'],
  待复核: ['已完成', '处置中'],
  已完成: [],
  误报: [],
  已排除: [],
};

const AUTH_TRANSITIONS: Record<AuthStatus, AuthStatus[]> = {
  草稿: ['待审批'],
  待审批: ['已授权', '已驳回'],
  已授权: ['已撤销', '已过期'],
  已驳回: ['待审批'],
  已撤销: [],
  已过期: [],
};

const INSPECTION_TRANSITIONS: Record<InspectionStatus, InspectionStatus[]> = {
  待执行: ['执行中'],
  执行中: ['待整改', '已完成'],
  待整改: ['待复核'],
  待复核: ['已完成', '待整改'],
  已完成: [],
};

export function canTransitionAlertStatus(from: AlertStatus, to: AlertStatus): boolean {
  return ALERT_TRANSITIONS[from].includes(to);
}

export function canTransitionAuthStatus(from: AuthStatus, to: AuthStatus): boolean {
  return AUTH_TRANSITIONS[from].includes(to);
}

export function canTransitionInspectionStatus(from: InspectionStatus, to: InspectionStatus): boolean {
  return INSPECTION_TRANSITIONS[from].includes(to);
}

export function validateAccessAuthorization(params: {
  targetType: 'personnel' | 'vehicle';
  targetId: string;
  zoneId: string;
  timeHHMM: string; // "HH:MM"
  dateYYYYMMDD: string; // "YYYY-MM-DD"
  schemes: AuthorizationScheme[];
}): {
  authorized: boolean;
  matchedScheme: AuthorizationScheme | null;
  reason: string;
} {
  const { targetType, targetId, zoneId, timeHHMM, dateYYYYMMDD, schemes } = params;

  const activeSchemes = schemes.filter((s) => s.status === '已授权');
  const targetMatches = activeSchemes.filter((s) =>
    targetType === 'personnel' ? s.personnelIds.includes(targetId) : s.vehicleIds.includes(targetId)
  );

  if (targetMatches.length === 0) {
    return {
      authorized: false,
      matchedScheme: null,
      reason: '未检索到有效的已授权方案',
    };
  }

  const zoneMatches = targetMatches.filter((s) => s.zoneIds.includes(zoneId));
  if (zoneMatches.length === 0) {
    return {
      authorized: false,
      matchedScheme: null,
      reason: '目标在当前管控区域无通行授权（存在越界风险）',
    };
  }

  const dateValidMatches = zoneMatches.filter(
    (s) => dateYYYYMMDD >= s.validFrom && dateYYYYMMDD <= s.validTo
  );
  if (dateValidMatches.length === 0) {
    return {
      authorized: false,
      matchedScheme: null,
      reason: '授权方案已过有效期或尚未生效',
    };
  }

  for (const scheme of dateValidMatches) {
    const [start, end] = scheme.dailyTimeWindow.split('-').map((v) => v.trim());
    if (start && end && timeHHMM >= start && timeHHMM <= end) {
      return {
        authorized: true,
        matchedScheme: scheme,
        reason: `符合授权方案「${scheme.name}」(${scheme.dailyTimeWindow})`,
      };
    }
  }

  return {
    authorized: false,
    matchedScheme: null,
    reason: '当前时段不在方案允许通行时间窗内',
  };
}

export interface AlertActionParams {
  alert: AlertEvent;
  action: AlertActionKey;
  operator: string;
  note: string;
  timestamp: string;
  assigneeId?: string | null;
  assigneeName?: string;
  dueAt?: string | null;
  riskLevel?: RiskLevel;
  riskReason?: string;
  measures?: string[];
  attachments?: Array<{ name: string; size: number }>;
}

/**
 * 执行一次告警动作：校验状态机 → 更新状态/责任人/处置任务/风险等级 → 追加不可改写的时间线。
 * 业务前置条件不满足时抛出带中文原因的 Error，由调用方反馈给用户。
 */
export function applyAlertAction(params: AlertActionParams): AlertEvent {
  const { alert, action, operator, note, timestamp, assigneeId, assigneeName, dueAt, riskLevel, riskReason, measures, attachments } = params;
  const def = ALERT_ACTIONS[action];
  if (alert.status !== def.from) throw new Error(`当前状态「${alert.status}」不支持「${def.label}」`);
  if (def.to !== def.from && !canTransitionAlertStatus(alert.status, def.to)) {
    throw new Error(`不允许从「${alert.status}」流转到「${def.to}」`);
  }
  if (def.noteRequired && !note.trim()) throw new Error(`请填写${def.noteLabel}`);
  if (def.needsAssignee && !assigneeId) throw new Error('请选择责任人');
  if (action === 'transfer' && assigneeId === alert.assigneeId) throw new Error('转交对象不能与当前责任人相同');
  if (def.needsMeasures && (!measures || measures.length === 0)) throw new Error('请至少选择一项已采取的处置措施');

  let risk = alert.risk;
  if (action === 'confirm' && riskLevel && riskLevel !== alert.risk.level) {
    if (!riskReason?.trim()) throw new Error('调整风险等级必须填写调整原因');
    risk = { ...alert.risk, level: riskLevel, overrideReason: riskReason.trim(), overriddenBy: operator };
  }

  let tasks = alert.tasks;
  let nextAssignee = alert.assigneeId;
  const newTask = (resultNote?: string): AlertTask => ({
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    assigneeId: assigneeId as string,
    requirement: note.trim(),
    dueAt: dueAt || null,
    status: '进行中',
    createdAt: timestamp,
    resultNote,
  });
  const closeOpen = (status: AlertTask['status'], extra: Partial<AlertTask> = {}) =>
    tasks.map((t) => (t.status === '进行中' ? { ...t, status, ...extra } : t));

  switch (action) {
    case 'dispatch':
      nextAssignee = assigneeId as string;
      tasks = [...tasks, newTask()];
      break;
    case 'transfer':
      nextAssignee = assigneeId as string;
      tasks = [...closeOpen('已转交', { resultNote: `已转交：${note.trim()}` }), newTask()];
      break;
    case 'submit-disposal':
      tasks = closeOpen('已提交', { resultNote: note.trim(), measures, attachments });
      break;
    case 'review-pass':
      tasks = tasks.map((t) => (t.status === '已提交' ? { ...t, status: '已完成' as const } : t));
      break;
    case 'review-return': {
      const last = [...tasks].reverse().find((t) => t.status === '已提交');
      tasks = tasks.map((t) => (t === last ? { ...t, status: '已退回' as const } : t));
      if (last) tasks = [...tasks, { ...last, id: `task-${Date.now()}-r`, requirement: `退回重新处置：${note.trim()}`, status: '进行中', createdAt: timestamp, resultNote: undefined, measures: undefined, attachments: undefined }];
      break;
    }
    default:
      break;
  }

  const extra =
    action === 'dispatch' || action === 'transfer'
      ? `（责任人：${assigneeName || assigneeId}${dueAt ? `，要求完成：${dueAt}` : ''}）`
      : '';
  const riskExtra = risk !== alert.risk ? `；风险等级由「${alert.risk.level}」调整为「${risk.level}」，原因：${risk.overrideReason}` : '';

  return {
    ...alert,
    status: def.to,
    assigneeId: nextAssignee,
    risk,
    tasks,
    // 时间线按发生先后「追加」存储（服务端守卫要求只增不改）；界面按需倒序展示
    timeline: [
      ...alert.timeline,
      {
        id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        time: timestamp,
        operator,
        action: def.label,
        actionKey: action,
        fromStatus: alert.status,
        toStatus: def.to,
        note: `${note.trim()}${extra}${riskExtra}`,
      },
    ],
  };
}

export function transitionAuthorizationScheme(params: {
  scheme: AuthorizationScheme;
  toStatus: AuthStatus;
  operator: string;
  remark: string;
  timestamp: string;
}): AuthorizationScheme {
  const { scheme, toStatus, operator, remark, timestamp } = params;
  if (!canTransitionAuthStatus(scheme.status, toStatus)) {
    throw new Error(`授权方案无法从「${scheme.status}」变更为「${toStatus}」`);
  }

  const actionLabels: Record<AuthStatus, string> = {
    草稿: '保存草稿',
    待审批: '提交审批',
    已授权: '审批通过并生效',
    已驳回: '审批驳回',
    已撤销: '撤销授权',
    已过期: '到期自动失效',
  };

  return {
    ...scheme,
    status: toStatus,
    approverName: toStatus === '已授权' || toStatus === '已驳回' ? operator : scheme.approverName,
    auditTrail: [
      {
        id: `auth-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        time: timestamp,
        operator,
        action: actionLabels[toStatus],
        remark: remark.trim() || actionLabels[toStatus],
      },
      ...scheme.auditTrail,
    ],
  };
}

export function transitionInspectionTask(params: {
  task: InspectionTask;
  toStatus: InspectionStatus;
  timestamp: string;
  reportedIssue?: string | null;
  rectificationNote?: string | null;
  reviewerName?: string | null;
}): InspectionTask {
  const { task, toStatus, timestamp, reportedIssue, rectificationNote, reviewerName } = params;
  if (!canTransitionInspectionStatus(task.status, toStatus)) {
    throw new Error(`巡检任务无法从「${task.status}」流转到「${toStatus}」`);
  }

  const progressMap: Record<InspectionStatus, number> = {
    待执行: 0,
    执行中: 50,
    待整改: 70,
    待复核: 90,
    已完成: 100,
  };

  return {
    ...task,
    status: toStatus,
    progress: progressMap[toStatus],
    reportedIssue: reportedIssue !== undefined ? reportedIssue : task.reportedIssue,
    rectificationNote: rectificationNote !== undefined ? rectificationNote : task.rectificationNote,
    reviewerName: reviewerName !== undefined ? reviewerName : task.reviewerName,
    updatedAt: timestamp,
  };
}

export function bindBadgeToPersonnel(params: {
  badges: BadgeDevice[];
  personnel: Personnel[];
  badgeId: string;
  personnelId: string | null;
}): { badges: BadgeDevice[]; personnel: Personnel[] } {
  const { badges, personnel, badgeId, personnelId } = params;

  const targetBadge = badges.find((b) => b.id === badgeId);
  if (!targetBadge) {
    throw new Error('未找到指定工牌');
  }

  const nextPersonnel = personnel.map((p) => {
    if (p.badgeId === badgeId && p.id !== personnelId) {
      return { ...p, badgeId: null };
    }
    if (personnelId && p.id === personnelId) {
      return { ...p, badgeId };
    }
    return p;
  });

  const nextBadges = badges.map((b) => {
    if (b.id === badgeId) {
      return {
        ...b,
        holderId: personnelId,
        issueStatus: personnelId ? ('已发放' as const) : ('库存待发' as const),
      };
    }
    if (personnelId && b.holderId === personnelId) {
      return { ...b, holderId: null, issueStatus: '库存待发' as const };
    }
    return b;
  });

  return { badges: nextBadges, personnel: nextPersonnel };
}

export function bindTerminalToVehicle(params: {
  terminals: VehicleTerminal[];
  vehicles: Vehicle[];
  terminalId: string;
  vehicleId: string | null;
}): { terminals: VehicleTerminal[]; vehicles: Vehicle[] } {
  const { terminals, vehicles, terminalId, vehicleId } = params;

  const targetTerminal = terminals.find((t) => t.id === terminalId);
  if (!targetTerminal) {
    throw new Error('未找到指定车载终端');
  }

  const nextVehicles = vehicles.map((v) => {
    if (v.terminalId === terminalId && v.id !== vehicleId) {
      return { ...v, terminalId: null };
    }
    if (vehicleId && v.id === vehicleId) {
      return { ...v, terminalId };
    }
    return v;
  });

  const nextTerminals = terminals.map((t) => {
    if (t.id === terminalId) {
      return { ...t, vehicleId };
    }
    if (vehicleId && t.vehicleId === vehicleId) {
      return { ...t, vehicleId: null };
    }
    return t;
  });

  return { terminals: nextTerminals, vehicles: nextVehicles };
}

export function getUserEffectivePermissions(
  user: SystemUser | undefined,
  state: Pick<AirportPlatformState, 'roles'>
): Set<string> {
  const perms = new Set<string>();
  if (!user || user.status !== '启用') return perms;
  for (const roleId of user.roleIds) {
    const role = state.roles.find((r) => r.id === roleId);
    if (role) {
      role.permissionCodes.forEach((code) => perms.add(code));
    }
  }
  return perms;
}

export interface DashboardMetrics {
  safetyPosture: '正常运行' | '重点关注' | '一级预警';
  /** 登记日期等于当前本地日期的进出记录（实时口径） */
  todayAccessCount: number;
  /** 全部进出登记（含历史，累计口径） */
  totalAccessCount: number;
  activePersonnelCount: number;
  activeVehicleCount: number;
  activeAlertsCount: number;
  criticalAlertsCount: number;
  warningAlertsCount: number;
  infoAlertsCount: number;
  deviceOnlineRate: number;
  onlineDeviceCount: number;
  totalDeviceCount: number;
  inspectionCompletionRate: number;
  completedInspectionCount: number;
  totalInspectionCount: number;
  pendingRectificationCount: number;
  riskByZone: Array<{ zoneId: string; zoneName: string; count: number; percentage: number }>;
}

export function computeDashboardMetrics(state: AirportPlatformState): DashboardMetrics {
  // 「未闭环」= 尚未 已完成 / 误报 / 已排除；critical/warning/info 分别对应 高/中/低 风险
  const activeAlerts = state.alerts.filter((a) => !isAlertClosed(a.status));
  const criticalAlertsCount = activeAlerts.filter((a) => a.risk.level === '高').length;
  const warningAlertsCount = activeAlerts.filter((a) => a.risk.level === '中').length;
  const infoAlertsCount = activeAlerts.filter((a) => a.risk.level === '低').length;

  const activeRecords = state.runwayAccessRecords.filter(
    (r) => r.status === '在场' || r.status === '异常告警'
  );
  const activePersonnelCount = activeRecords.filter((r) => r.targetType === 'personnel').length;
  const activeVehicleCount = activeRecords.filter((r) => r.targetType === 'vehicle').length;

  const onlineBadges = state.badges.filter((b) => b.onlineStatus === '在线').length;
  const onlineTerminals = state.terminals.filter((t) => t.onlineStatus === '在线').length;
  const onlineStations = state.baseStations.filter((s) => s.online).length;
  const onlineDeviceCount = onlineBadges + onlineTerminals + onlineStations;
  const totalDeviceCount = state.badges.length + state.terminals.length + state.baseStations.length;
  const deviceOnlineRate =
    totalDeviceCount === 0 ? 100 : Math.round((onlineDeviceCount / totalDeviceCount) * 1000) / 10;

  const totalInspectionCount = state.inspections.length;
  const completedInspectionCount = state.inspections.filter((i) => i.status === '已完成').length;
  const pendingRectificationCount = state.inspections.filter(
    (i) => i.status === '待整改' || i.status === '待复核'
  ).length;
  const inspectionCompletionRate =
    totalInspectionCount === 0
      ? 100
      : Math.round((completedInspectionCount / totalInspectionCount) * 100);

  let safetyPosture: DashboardMetrics['safetyPosture'] = '正常运行';
  if (criticalAlertsCount > 0) {
    safetyPosture = '重点关注';
  }
  if (criticalAlertsCount >= 2) {
    safetyPosture = '一级预警';
  }

  // Risk distribution across zones based on active/recent alerts
  const zoneCounts = new Map<string, number>();
  for (const alert of state.alerts) {
    if (!isAlertClosed(alert.status)) {
      zoneCounts.set(alert.zoneId, (zoneCounts.get(alert.zoneId) || 0) + 1);
    }
  }
  const totalZoneAlerts = Array.from(zoneCounts.values()).reduce((sum, n) => sum + n, 0);
  const riskByZone = state.zones
    .map((z) => {
      const count = zoneCounts.get(z.id) || 0;
      return {
        zoneId: z.id,
        zoneName: z.name,
        count,
        percentage: totalZoneAlerts === 0 ? 0 : Math.round((count / totalZoneAlerts) * 100),
      };
    })
    .filter((item) => item.count > 0);

  return {
    safetyPosture,
    todayAccessCount: computeMetrics(state, resolveRange('today', Date.now()), Date.now()).metrics.access.value ?? 0,
    totalAccessCount: state.runwayAccessRecords.length,
    activePersonnelCount,
    activeVehicleCount,
    activeAlertsCount: activeAlerts.length,
    criticalAlertsCount,
    warningAlertsCount,
    infoAlertsCount,
    deviceOnlineRate,
    onlineDeviceCount,
    totalDeviceCount,
    inspectionCompletionRate,
    completedInspectionCount,
    totalInspectionCount,
    pendingRectificationCount,
    riskByZone,
  };
}

export function formatLocalDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export type CredentialValidity = 'valid' | 'expired';

/**
 * 证照有效期判定（人员飞行区安全培训、车辆年检）。
 * 仅依据档案中的「有效期截止日」判断是否已过期；「即将到期」提醒阈值没有制度依据，故不设置。
 */
export function getCredentialValidity(validUntil: string | null | undefined, today: string = formatLocalDate(new Date())): CredentialValidity {
  if (!validUntil) return 'valid';
  return validUntil < today ? 'expired' : 'valid';
}

export interface EventHistogram {
  /** 统计窗口截止时间（取数据中最近一条事件所在整点），无事件时为 null */
  anchorLabel: string | null;
  labels: string[];
  access: number[];
  alerts: number[];
  accessTotal: number;
  alertTotal: number;
}

function hourIndex(ts: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2})/.exec(ts);
  if (!m) return null;
  return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]) / 3_600_000);
}

/**
 * 历史统计：按小时汇总真实的进出登记与告警触发记录。
 * 窗口以数据中最近一条事件所在整点为终点，不使用任何模拟数据；与「实时监测」口径分离。
 */
export function computeEventHistogram(state: AirportPlatformState, windowHours: number): EventHistogram {
  const accessHours = state.runwayAccessRecords.map((r) => hourIndex(r.enterTime)).filter((v): v is number => v !== null);
  const alertHours = state.alerts.map((a) => hourIndex(a.triggeredAt)).filter((v): v is number => v !== null);
  const all = [...accessHours, ...alertHours];
  if (all.length === 0) {
    return { anchorLabel: null, labels: [], access: [], alerts: [], accessTotal: 0, alertTotal: 0 };
  }
  const end = Math.max(...all);
  const start = end - windowHours + 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  const labels: string[] = [];
  const access = new Array<number>(windowHours).fill(0);
  const alerts = new Array<number>(windowHours).fill(0);
  for (let i = 0; i < windowHours; i += 1) {
    const d = new Date((start + i) * 3_600_000);
    labels.push(`${pad(d.getUTCHours())}:00`);
  }
  accessHours.forEach((h) => { if (h >= start && h <= end) access[h - start] += 1; });
  alertHours.forEach((h) => { if (h >= start && h <= end) alerts[h - start] += 1; });
  const endDate = new Date(end * 3_600_000);
  return {
    anchorLabel: `${endDate.getUTCFullYear()}-${pad(endDate.getUTCMonth() + 1)}-${pad(endDate.getUTCDate())} ${pad(endDate.getUTCHours())}:59`,
    labels,
    access,
    alerts,
    accessTotal: access.reduce((a, b) => a + b, 0),
    alertTotal: alerts.reduce((a, b) => a + b, 0),
  };
}
