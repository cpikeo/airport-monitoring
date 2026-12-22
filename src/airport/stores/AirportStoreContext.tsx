import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AirportPlatformState,
  AlertActionKey,
  AlertEvent,
  RiskLevel,
  AuthStatus,
  AuthorizationScheme,
  BadgeDevice,
  DataScopeType,
  Department,
  InspectionStatus,
  InspectionTask,
  PageRouteKey,
  Personnel,
  Role,
  RunwayAccessRecord,
  SystemLogEntry,
  SystemUser,
  Vehicle,
  VehicleTerminal,
} from '../types/domain';
import { ALL_NAV_ITEMS } from '../routes/navigation';
import { ALERT_ACTIONS } from '../services/alertRules';
import { useToast } from '../components/common/ToastProvider';
import { BootSplash } from '../components/common/StateViews';
import {
  bindBadgeToPersonnel,
  bindTerminalToVehicle,
  computeDashboardMetrics,
  DashboardMetrics,
  getUserEffectivePermissions,
  applyAlertAction,
  transitionAuthorizationScheme,
  transitionInspectionTask,
  validateAccessAuthorization,
} from '../services/domainLogic';

type SyncStatus = 'idle' | 'saving' | 'offline' | 'error';

const COLLECTION_KEYS = [
  'zones', 'baseStations', 'departments', 'permissions', 'roles', 'users', 'personnel', 'badges',
  'vehicles', 'terminals', 'authorizations', 'runwayAccessRecords', 'inspections', 'alerts', 'logs',
] as const;

interface ClientChangeSet {
  upserts: Record<string, unknown[]>;
  deletes: Record<string, string[]>;
}

/** 与上次服务端确认的快照对比，仅提交发生变化的实体（避免覆盖他人并发修改的其他实体） */
function computeChanges(base: AirportPlatformState, next: AirportPlatformState): ClientChangeSet | null {
  const upserts: Record<string, unknown[]> = {};
  const deletes: Record<string, string[]> = {};
  let dirty = false;
  for (const key of COLLECTION_KEYS) {
    const b = base[key] as unknown as Array<{ id: string }>;
    const n = next[key] as unknown as Array<{ id: string }>;
    if (b === n) continue;
    const baseMap = new Map(b.map((item) => [item.id, item]));
    const nextIds = new Set(n.map((item) => item.id));
    const up = n.filter((item) => {
      const old = baseMap.get(item.id);
      return !old || (old !== item && JSON.stringify(old) !== JSON.stringify(item));
    });
    const del = b.filter((item) => !nextIds.has(item.id)).map((item) => item.id);
    if (up.length) ((upserts[key] = up), (dirty = true));
    if (del.length) ((deletes[key] = del), (dirty = true));
  }
  return dirty ? { upserts, deletes } : null;
}

function nowTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function nowHHMM(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function todayYYYYMMDD(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export interface EntityJumpTarget {
  route: PageRouteKey;
  entityId: string;
  nonce: number;
}

interface AirportStoreContextValue {
  state: AirportPlatformState;
  metrics: DashboardMetrics;
  currentUser: SystemUser;
  effectivePermissions: Set<string>;
  hasPermission: (code: string) => boolean;
  activeRoute: PageRouteKey;
  setActiveRoute: (route: PageRouteKey) => void;
  selectedAlertIdForJump: string | null;
  jumpToAlert: (alertId: string) => void;
  clearAlertJump: () => void;
  entityJump: EntityJumpTarget | null;
  jumpToEntity: (route: PageRouteKey, entityId: string) => void;
  clearEntityJump: () => void;
  switchDemoUser: (userId: string) => Promise<boolean>;
  resetDemoState: () => Promise<boolean>;
  /** 与服务端数据同步状态（保存中 / 离线待同步 / 被拒绝） */
  syncStatus: SyncStatus;
  lastSyncedAt: string;
  reload: () => Promise<void>;

  // Helpers
  getZoneName: (zoneId: string | null) => string;
  getDepartmentName: (deptId: string) => string;
  getPersonnelName: (personId: string | null) => string;
  getVehicleLabel: (vehicleId: string | null) => string;
  getBadgeCode: (badgeId: string | null) => string;
  getTerminalCode: (terminalId: string | null) => string;

  // Mutations
  /** 执行告警动作；失败（前置条件不满足/状态不允许）返回 { ok:false, error } 供界面提示 */
  handleAlertAction: (params: {
    alertId: string;
    action: AlertActionKey;
    note: string;
    assigneeId?: string | null;
    dueAt?: string | null;
    riskLevel?: RiskLevel;
    riskReason?: string;
    measures?: string[];
    attachments?: Array<{ name: string; size: number }>;
  }) => { ok: true } | { ok: false; error: string };
  createRunwayAccessRequest: (params: {
    targetType: 'personnel' | 'vehicle';
    targetId: string;
    zoneId: string;
    purpose: string;
    expectedDurationMin: number;
  }) => RunwayAccessRecord;
  approveOrRejectAccess: (recordId: string, decision: 'approve' | 'reject') => void;
  markAccessExited: (recordId: string) => void;

  createInspectionTask: (params: {
    title: string;
    routeName: string;
    zoneIds: string[];
    planDate: string;
    timeSlot: string;
    assigneeId: string;
    vehicleId: string | null;
    checklistLabels: string[];
  }) => void;
  toggleInspectionChecklistItem: (taskId: string, itemId: string, result: '正常' | '异常' | '待检查', note?: string) => void;
  handleInspectionTransition: (params: {
    taskId: string;
    toStatus: InspectionStatus;
    reportedIssue?: string | null;
    rectificationNote?: string | null;
  }) => void;

  bindBadge: (badgeId: string, personnelId: string | null) => void;
  createBadge: (params: { code: string; model: string; baseStationId: string }) => void;
  updateBadgeStatus: (badgeId: string, status: BadgeDevice['onlineStatus'], issueStatus: BadgeDevice['issueStatus']) => void;

  bindTerminal: (terminalId: string, vehicleId: string | null) => void;
  createTerminal: (params: { code: string; model: string; baseStationId: string }) => void;
  updateTerminalStatus: (terminalId: string, onlineStatus: VehicleTerminal['onlineStatus']) => void;

  saveVehicle: (vehicle: Omit<Vehicle, 'id'> & { id?: string }) => void;
  deleteVehicle: (vehicleId: string) => void;

  savePersonnel: (person: Omit<Personnel, 'id'> & { id?: string }) => void;
  togglePersonnelStatus: (personId: string) => void;

  createAuthorizationScheme: (params: {
    name: string;
    zoneIds: string[];
    targetType: '人员' | '车辆' | '混合';
    personnelIds: string[];
    vehicleIds: string[];
    dailyTimeWindow: string;
    validFrom: string;
    validTo: string;
    reason: string;
    submitForApproval: boolean;
  }) => void;
  handleAuthTransition: (schemeId: string, toStatus: AuthStatus, remark: string) => void;

  saveUser: (user: Omit<SystemUser, 'id' | 'lastLoginAt' | 'lastLoginIp'> & { id?: string }) => void;
  toggleUserStatus: (userId: string) => void;

  saveDepartment: (dept: Omit<Department, 'id'> & { id?: string }) => void;
  deleteDepartment: (deptId: string) => void;

  saveRole: (params: {
    id?: string;
    name: string;
    code: string;
    description: string;
    dataScope: DataScopeType;
    permissionCodes: string[];
  }) => void;
  deleteRole: (roleId: string) => void;
}

const AirportStoreContext = createContext<AirportStoreContextValue | null>(null);

function appendLog(
  logs: SystemLogEntry[],
  entry: Omit<SystemLogEntry, 'id' | 'timestamp' | 'ip'>
): SystemLogEntry[] {
  const newLog: SystemLogEntry = {
    ...entry,
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowTimestamp(),
    ip: '10.68.12.24',
  };
  return [newLog, ...logs];
}

const AirportStoreInner: React.FC<{
  children: React.ReactNode;
  initialState: AirportPlatformState;
  initialVersion: number;
}> = ({ children, initialState, initialVersion }) => {
  const { notify } = useToast();
  const [state, setState] = useState<AirportPlatformState>(initialState);
  const stateRef = useRef(state);
  const baselineRef = useRef(initialState);
  const versionRef = useRef(initialVersion);
  const syncingRef = useRef(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => nowTimestamp());

  const applyServerState = useCallback((next: AirportPlatformState, version: number) => {
    baselineRef.current = next;
    stateRef.current = next;
    versionRef.current = version;
    setState(next);
  }, []);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || '加载失败');
      applyServerState(json.state as AirportPlatformState, json.version as number);
      setLastSyncedAt(nowTimestamp());
      setSyncStatus('idle');
    } catch {
      setSyncStatus('offline');
    }
  }, [applyServerState]);

  /** 串行提交本地变更；服务端拒绝（权限/状态机/审计链校验失败）时回滚到服务端权威数据 */
  const flush = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    let finalStatus: SyncStatus = 'idle';
    try {
      for (;;) {
        const target = stateRef.current;
        const changes = computeChanges(baselineRef.current, target);
        if (!changes) {
          baselineRef.current = target;
          break;
        }
        setSyncStatus('saving');
        let res: Response;
        try {
          res = await fetch('/api/state', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(changes),
          });
        } catch {
          finalStatus = 'offline';
          break;
        }
        const json = await res.json().catch(() => null);
        if (res.ok && json?.ok) {
          baselineRef.current = target;
          versionRef.current = json.version as number;
          setLastSyncedAt(nowTimestamp());
          continue;
        }
        notify({
          title: res.status === 403 ? '操作被服务端拒绝：权限不足' : '操作未能保存，已回滚',
          description: json?.error || '服务端校验未通过',
          variant: 'error',
        });
        if (json?.state) applyServerState(json.state as AirportPlatformState, json.version as number);
        finalStatus = 'error';
        break;
      }
    } finally {
      syncingRef.current = false;
      setSyncStatus(finalStatus);
    }
  }, [applyServerState, notify]);

  useEffect(() => {
    stateRef.current = state;
    if (state !== baselineRef.current) void flush();
  }, [state, flush]);

  // 断网恢复后自动补发；并以 15 秒心跳拉取他人产生的变更
  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener('online', onOnline);
    const timer = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      if (syncingRef.current || stateRef.current !== baselineRef.current) {
        if (!syncingRef.current) void flush();
        return;
      }
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || !json.ok) return;
        if (
          json.version !== versionRef.current &&
          !syncingRef.current &&
          stateRef.current === baselineRef.current
        ) {
          applyServerState(json.state as AirportPlatformState, json.version as number);
        }
        setLastSyncedAt(nowTimestamp());
        setSyncStatus((prev) => (prev === 'offline' ? 'idle' : prev));
      } catch {
        setSyncStatus('offline');
      }
    }, 15000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.clearInterval(timer);
    };
  }, [applyServerState, flush]);

  // 当前模块同步到 URL hash（#/alerts）：刷新、前进/后退、收藏与分享链接都能回到同一模块。
  const [activeRoute, setActiveRoute] = useState<PageRouteKey>(readRouteFromHash);

  useEffect(() => {
    const target = `#/${activeRoute}`;
    if (window.location.hash !== target) window.location.hash = target;
  }, [activeRoute]);

  useEffect(() => {
    const onHashChange = () => setActiveRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const [selectedAlertIdForJump, setSelectedAlertIdForJump] = useState<string | null>(() => {
    const j = readJumpFromHash();
    return j?.route === 'alerts' ? j.entityId : null;
  });
  const [entityJump, setEntityJump] = useState<EntityJumpTarget | null>(() => {
    const j = readJumpFromHash();
    return j ? { route: j.route, entityId: j.entityId, nonce: Date.now() + Math.random() } : null;
  });

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) || state.users[0],
    [state.users, state.currentUserId]
  );

  const effectivePermissions = useMemo(
    () => getUserEffectivePermissions(currentUser, state),
    [currentUser, state]
  );

  const hasPermission = useCallback(
    (code: string) => effectivePermissions.has(code),
    [effectivePermissions]
  );

  const metrics = useMemo(() => computeDashboardMetrics(state), [state]);

  const jumpToAlert = useCallback((alertId: string) => {
    setSelectedAlertIdForJump(alertId);
    setEntityJump({ route: 'alerts', entityId: alertId, nonce: Date.now() + Math.random() });
    setActiveRoute('alerts');
  }, []);

  const clearAlertJump = useCallback(() => {
    setSelectedAlertIdForJump(null);
  }, []);

  const jumpToEntity = useCallback((route: PageRouteKey, entityId: string) => {
    setEntityJump({ route, entityId, nonce: Date.now() + Math.random() });
    if (route === 'alerts') {
      setSelectedAlertIdForJump(entityId);
    }
    setActiveRoute(route);
  }, []);

  const clearEntityJump = useCallback(() => {
    setEntityJump(null);
  }, []);

  const switchDemoUser = useCallback(
    async (userId: string) => {
      try {
        const res = await fetch('/api/session', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ userId }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) {
          notify({ title: '切换账号失败', description: json?.error, variant: 'error' });
          return false;
        }
        await reload();
        return true;
      } catch {
        notify({ title: '切换账号失败', description: '网络不可用，请稍后重试', variant: 'error' });
        return false;
      }
    },
    [notify, reload]
  );

  const resetDemoState = useCallback(async () => {
    try {
      const res = await fetch('/api/state/reset', { method: 'POST' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        notify({ title: '重置失败', description: json?.error, variant: 'error' });
        return false;
      }
      await reload();
      setActiveRoute('dashboard');
      return true;
    } catch {
      notify({ title: '重置失败', description: '网络不可用，请稍后重试', variant: 'error' });
      return false;
    }
  }, [notify, reload]);

  const getZoneName = useCallback(
    (zoneId: string | null) => state.zones.find((z) => z.id === zoneId)?.name || '未定位/区域外',
    [state.zones]
  );

  const getDepartmentName = useCallback(
    (deptId: string) => state.departments.find((d) => d.id === deptId)?.name || '未分配部门',
    [state.departments]
  );

  const getPersonnelName = useCallback(
    (personId: string | null) => state.personnel.find((p) => p.id === personId)?.name || '未绑定',
    [state.personnel]
  );

  const getVehicleLabel = useCallback(
    (vehicleId: string | null) => {
      const v = state.vehicles.find((item) => item.id === vehicleId);
      return v ? `${v.plateNumber} (${v.vehicleType})` : '未绑定';
    },
    [state.vehicles]
  );

  const getBadgeCode = useCallback(
    (badgeId: string | null) => state.badges.find((b) => b.id === badgeId)?.code || '未发放',
    [state.badges]
  );

  const getTerminalCode = useCallback(
    (terminalId: string | null) => state.terminals.find((t) => t.id === terminalId)?.code || '未安装',
    [state.terminals]
  );

  const handleAlertAction = useCallback<AirportStoreContextValue['handleAlertAction']>(
    (params) => {
      const prev = stateRef.current;
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const target = prev.alerts.find((a) => a.id === params.alertId);
      if (!target) return { ok: false, error: '告警不存在或已被删除' };
      const def = ALERT_ACTIONS[params.action];
      const perms = new Set(
        prev.roles.filter((r) => prev.users.find((u) => u.id === prev.currentUserId)?.roleIds.includes(r.id)).flatMap((r) => r.permissionCodes),
      );
      if (!perms.has(def.permission)) return { ok: false, error: `当前账号无「${def.label}」权限（需要 ${def.permission}）` };
      let updated: AlertEvent;
      try {
        updated = applyAlertAction({
          alert: target,
          ...params,
          assigneeName: params.assigneeId ? prev.personnel.find((p) => p.id === params.assigneeId)?.name : undefined,
          operator: actor,
          timestamp: nowTimestamp(),
        });
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : '操作失败' };
      }
      setState((cur) => ({
        ...cur,
        alerts: cur.alerts.map((a) => (a.id === params.alertId ? updated : a)),
        logs: appendLog(cur.logs, {
          category: '异常日志',
          actor,
          module: '告警管理',
          action: `告警「${def.label}」`,
          target: target.alertNo,
          result: '成功',
          detail: `${target.title}：${params.note.trim() || '无附加说明'}（${target.status} → ${updated.status}）`,
        }),
      }));
      return { ok: true };
    },
    [setState],
  );

  const createRunwayAccessRequest = useCallback(
    ({
      targetType,
      targetId,
      zoneId,
      purpose,
      expectedDurationMin,
    }: {
      targetType: 'personnel' | 'vehicle';
      targetId: string;
      zoneId: string;
      purpose: string;
      expectedDurationMin: number;
    }) => {
      const actor = currentUser.displayName;
      const validation = validateAccessAuthorization({
        targetType,
        targetId,
        zoneId,
        timeHHMM: nowHHMM(),
        dateYYYYMMDD: todayYYYYMMDD(),
        schemes: state.authorizations,
      });

      const deviceId =
        targetType === 'personnel'
          ? state.personnel.find((p) => p.id === targetId)?.badgeId || null
          : state.vehicles.find((v) => v.id === targetId)?.terminalId || null;

      const record: RunwayAccessRecord = {
        id: `acc-${Date.now()}`,
        recordNo: `ACC-${todayYYYYMMDD().replace(/-/g, '')}-${String(state.runwayAccessRecords.length + 43).padStart(3, '0')}`,
        targetType,
        targetId,
        deviceId,
        zoneId,
        authorizationId: validation.matchedScheme?.id || null,
        purpose,
        enterTime: nowTimestamp(),
        exitTime: null,
        expectedDurationMin,
        validationResult: validation.authorized ? '已授权合规' : '待校验',
        status: '待审批',
        applicantName: actor,
        approverName: null,
      };

      setState((prev) => ({
        ...prev,
        runwayAccessRecords: [record, ...prev.runwayAccessRecords],
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '跑道进出管理',
          action: '提交跑道进出申请',
          target: record.recordNo,
          result: '成功',
          detail: `申请区域：${getZoneName(zoneId)}；校验结论：${validation.reason}`,
        }),
      }));

      return record;
    },
    [currentUser.displayName, state.authorizations, state.personnel, state.runwayAccessRecords.length, state.vehicles, getZoneName]
  );

  const approveOrRejectAccess = useCallback((recordId: string, decision: 'approve' | 'reject') => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const target = prev.runwayAccessRecords.find((r) => r.id === recordId);
      if (!target) return prev;

      const validation = validateAccessAuthorization({
        targetType: target.targetType,
        targetId: target.targetId,
        zoneId: target.zoneId,
        timeHHMM: nowHHMM(),
        dateYYYYMMDD: todayYYYYMMDD(),
        schemes: prev.authorizations,
      });

      const updated: RunwayAccessRecord = {
        ...target,
        status: decision === 'approve' ? '在场' : '已驳回',
        approverName: actor,
        authorizationId: validation.matchedScheme?.id || target.authorizationId,
        validationResult:
          decision === 'approve'
            ? validation.authorized
              ? '已授权合规'
              : '未授权闯入'
            : target.validationResult,
        enterTime: decision === 'approve' ? nowTimestamp() : target.enterTime,
      };

      return {
        ...prev,
        runwayAccessRecords: prev.runwayAccessRecords.map((r) => (r.id === recordId ? updated : r)),
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '跑道进出管理',
          action: decision === 'approve' ? '审批通过跑道进出申请' : '驳回跑道进出申请',
          target: target.recordNo,
          result: '成功',
          detail: `${decision === 'approve' ? '已准入在场' : '已驳回申请'}（${target.purpose}）`,
        }),
      };
    });
  }, []);

  const markAccessExited = useCallback((recordId: string) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const target = prev.runwayAccessRecords.find((r) => r.id === recordId);
      if (!target) return prev;
      return {
        ...prev,
        runwayAccessRecords: prev.runwayAccessRecords.map((r) =>
          r.id === recordId ? { ...r, status: '已离场', exitTime: nowTimestamp() } : r
        ),
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '跑道进出管理',
          action: '登记离场清空',
          target: target.recordNo,
          result: '成功',
          detail: '目标已安全退出管控区域并完成出清确认。',
        }),
      };
    });
  }, []);

  const createInspectionTask = useCallback(
    (params: {
      title: string;
      routeName: string;
      zoneIds: string[];
      planDate: string;
      timeSlot: string;
      assigneeId: string;
      vehicleId: string | null;
      checklistLabels: string[];
    }) => {
      setState((prev) => {
        const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
        const task: InspectionTask = {
          id: `ins-${Date.now()}`,
          taskNo: `INS-${params.planDate.replace(/-/g, '')}-${String(prev.inspections.length + 1).padStart(2, '0')}`,
          title: params.title,
          routeName: params.routeName,
          zoneIds: params.zoneIds,
          planDate: params.planDate,
          timeSlot: params.timeSlot,
          assigneeId: params.assigneeId,
          vehicleId: params.vehicleId,
          status: '待执行',
          progress: 0,
          checklist: params.checklistLabels.map((label, idx) => ({
            id: `chk-${Date.now()}-${idx}`,
            label,
            checked: false,
            result: '待检查',
          })),
          reportedIssue: null,
          rectificationNote: null,
          reviewerName: null,
          updatedAt: nowTimestamp(),
        };
        return {
          ...prev,
          inspections: [task, ...prev.inspections],
          logs: appendLog(prev.logs, {
            category: '用户操作',
            actor,
            module: '场务巡检管理',
            action: '下发巡检任务',
            target: task.taskNo,
            result: '成功',
            detail: `新建巡检任务「${task.title}」，路线：${task.routeName}`,
          }),
        };
      });
    },
    []
  );

  const toggleInspectionChecklistItem = useCallback(
    (taskId: string, itemId: string, result: '正常' | '异常' | '待检查', note?: string) => {
      setState((prev) => ({
        ...prev,
        inspections: prev.inspections.map((t) => {
          if (t.id !== taskId) return t;
          const nextChecklist = t.checklist.map((item) =>
            item.id === itemId
              ? { ...item, checked: result !== '待检查', result, note: note ?? item.note }
              : item
          );
          const doneCount = nextChecklist.filter((c) => c.checked).length;
          const pct = nextChecklist.length === 0 ? t.progress : Math.round((doneCount / nextChecklist.length) * 80);
          return {
            ...t,
            checklist: nextChecklist,
            progress: t.status === '已完成' ? 100 : Math.max(t.progress, pct),
            updatedAt: nowTimestamp(),
          };
        }),
      }));
    },
    []
  );

  const handleInspectionTransition = useCallback(
    ({
      taskId,
      toStatus,
      reportedIssue,
      rectificationNote,
    }: {
      taskId: string;
      toStatus: InspectionStatus;
      reportedIssue?: string | null;
      rectificationNote?: string | null;
    }) => {
      setState((prev) => {
        const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
        const target = prev.inspections.find((t) => t.id === taskId);
        if (!target) return prev;
        const updated = transitionInspectionTask({
          task: target,
          toStatus,
          timestamp: nowTimestamp(),
          reportedIssue,
          rectificationNote,
          reviewerName: toStatus === '已完成' ? actor : target.reviewerName,
        });
        return {
          ...prev,
          inspections: prev.inspections.map((t) => (t.id === taskId ? updated : t)),
          logs: appendLog(prev.logs, {
            category: '用户操作',
            actor,
            module: '场务巡检管理',
            action: `巡检任务变更为「${toStatus}」`,
            target: target.taskNo,
            result: '成功',
            detail: `${target.title}（${reportedIssue || rectificationNote || '进度推进'}）`,
          }),
        };
      });
    },
    []
  );

  const bindBadge = useCallback((badgeId: string, personnelId: string | null) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const badge = prev.badges.find((b) => b.id === badgeId);
      const person = prev.personnel.find((p) => p.id === personnelId);
      const synced = bindBadgeToPersonnel({
        badges: prev.badges,
        personnel: prev.personnel,
        badgeId,
        personnelId,
      });
      return {
        ...prev,
        badges: synced.badges,
        personnel: synced.personnel,
        logs: appendLog(prev.logs, {
          category: '设备操作',
          actor,
          module: '工牌管理',
          action: personnelId ? '工牌发放绑定' : '工牌回收解绑',
          target: badge?.code || badgeId,
          result: '成功',
          detail: personnelId ? `已绑定持有人：${person?.name || personnelId}` : '已解除持有人绑定并入库待发',
        }),
      };
    });
  }, []);

  const createBadge = useCallback((params: { code: string; model: string; baseStationId: string }) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const newBadge: BadgeDevice = {
        id: `bdg-${Date.now()}`,
        code: params.code,
        model: params.model,
        holderId: null,
        onlineStatus: '离线',
        battery: 100,
        signalDbm: 0,
        baseStationId: params.baseStationId,
        zoneId: null,
        lastReportAt: nowTimestamp(),
        issueStatus: '库存待发',
        dataSource: '模拟适配器',
        anomalies: [],
      };
      return {
        ...prev,
        badges: [newBadge, ...prev.badges],
        logs: appendLog(prev.logs, {
          category: '设备操作',
          actor,
          module: '工牌管理',
          action: '新增工牌建档',
          target: params.code,
          result: '成功',
          detail: `型号 ${params.model} 入库完成。`,
        }),
      };
    });
  }, []);

  const updateBadgeStatus = useCallback(
    (badgeId: string, status: BadgeDevice['onlineStatus'], issueStatus: BadgeDevice['issueStatus']) => {
      setState((prev) => {
        const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
        const badge = prev.badges.find((b) => b.id === badgeId);
        return {
          ...prev,
          badges: prev.badges.map((b) =>
            b.id === badgeId ? { ...b, onlineStatus: status, issueStatus, lastReportAt: nowTimestamp() } : b
          ),
          logs: appendLog(prev.logs, {
            category: '设备操作',
            actor,
            module: '工牌管理',
            action: '更新工牌状态',
            target: badge?.code || badgeId,
            result: '成功',
            detail: `在线状态设为「${status}」，资产状态「${issueStatus}」。`,
          }),
        };
      });
    },
    []
  );

  const bindTerminal = useCallback((terminalId: string, vehicleId: string | null) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const terminal = prev.terminals.find((t) => t.id === terminalId);
      const vehicle = prev.vehicles.find((v) => v.id === vehicleId);
      const synced = bindTerminalToVehicle({
        terminals: prev.terminals,
        vehicles: prev.vehicles,
        terminalId,
        vehicleId,
      });
      return {
        ...prev,
        terminals: synced.terminals,
        vehicles: synced.vehicles,
        logs: appendLog(prev.logs, {
          category: '设备操作',
          actor,
          module: '车载终端管理',
          action: vehicleId ? '车载终端绑定车辆' : '车载终端解绑',
          target: terminal?.code || terminalId,
          result: '成功',
          detail: vehicleId ? `已绑定车辆：${vehicle?.plateNumber || vehicleId}` : '已解除车辆绑定',
        }),
      };
    });
  }, []);

  const createTerminal = useCallback((params: { code: string; model: string; baseStationId: string }) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const newTerminal: VehicleTerminal = {
        id: `trm-${Date.now()}`,
        code: params.code,
        model: params.model,
        vehicleId: null,
        onlineStatus: '离线',
        signalQuality: '离线',
        rssiDbm: 0,
        batteryOrVoltage: '未通电',
        positioningConfidence: '离线',
        baseStationId: params.baseStationId,
        zoneId: null,
        lastHeartbeatAt: nowTimestamp(),
        dataSource: '模拟适配器',
        faultLogs: [],
      };
      return {
        ...prev,
        terminals: [newTerminal, ...prev.terminals],
        logs: appendLog(prev.logs, {
          category: '设备操作',
          actor,
          module: '车载终端管理',
          action: '新增车载终端档案',
          target: params.code,
          result: '成功',
          detail: `型号 ${params.model} 已入库登记。`,
        }),
      };
    });
  }, []);

  const updateTerminalStatus = useCallback((terminalId: string, onlineStatus: VehicleTerminal['onlineStatus']) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const terminal = prev.terminals.find((t) => t.id === terminalId);
      return {
        ...prev,
        terminals: prev.terminals.map((t) =>
          t.id === terminalId
            ? {
                ...t,
                onlineStatus,
                signalQuality: onlineStatus === '在线' ? '优' : onlineStatus === '异常' ? '弱' : '离线',
                positioningConfidence: onlineStatus === '在线' ? '高 (演示)' : onlineStatus === '异常' ? '中 (演示)' : '离线',
                lastHeartbeatAt: nowTimestamp(),
              }
            : t
        ),
        logs: appendLog(prev.logs, {
          category: '设备操作',
          actor,
          module: '车载终端管理',
          action: '调整终端运行状态',
          target: terminal?.code || terminalId,
          result: '成功',
          detail: `终端状态已变更为「${onlineStatus}」。`,
        }),
      };
    });
  }, []);

  const saveVehicle = useCallback((vehicle: Omit<Vehicle, 'id'> & { id?: string }) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const isEdit = Boolean(vehicle.id);
      const id = vehicle.id || `veh-${Date.now()}`;
      const nextVehicles = isEdit
        ? prev.vehicles.map((v) => (v.id === id ? { ...v, ...vehicle, id } : v))
        : [{ ...vehicle, id }, ...prev.vehicles];
      return {
        ...prev,
        vehicles: nextVehicles,
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '车辆管理',
          action: isEdit ? '更新车辆档案' : '新增车辆档案',
          target: vehicle.plateNumber,
          result: '成功',
          detail: `${vehicle.vehicleType}（编号 ${vehicle.vehicleCode}）`,
        }),
      };
    });
  }, []);

  const deleteVehicle = useCallback((vehicleId: string) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const v = prev.vehicles.find((item) => item.id === vehicleId);
      return {
        ...prev,
        vehicles: prev.vehicles.filter((item) => item.id !== vehicleId),
        terminals: prev.terminals.map((t) => (t.vehicleId === vehicleId ? { ...t, vehicleId: null } : t)),
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '车辆管理',
          action: '删除车辆档案',
          target: v?.plateNumber || vehicleId,
          result: '成功',
          detail: '已移除车辆档案并释放关联车载终端。',
        }),
      };
    });
  }, []);

  const savePersonnel = useCallback((person: Omit<Personnel, 'id'> & { id?: string }) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const isEdit = Boolean(person.id);
      const id = person.id || `per-${Date.now()}`;
      const nextPersonnel = isEdit
        ? prev.personnel.map((p) => (p.id === id ? { ...p, ...person, id } : p))
        : [{ ...person, id }, ...prev.personnel];
      return {
        ...prev,
        personnel: nextPersonnel,
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '人员管理',
          action: isEdit ? '编辑人员档案' : '新增人员档案',
          target: `${person.name} (${person.empNo})`,
          result: '成功',
          detail: `岗位：${person.post}，人员类型：${person.personType}`,
        }),
      };
    });
  }, []);

  const togglePersonnelStatus = useCallback((personId: string) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const target = prev.personnel.find((p) => p.id === personId);
      if (!target) return prev;
      const nextStatus: Personnel['status'] = target.status === '停用' ? '在岗' : '停用';
      return {
        ...prev,
        personnel: prev.personnel.map((p) => (p.id === personId ? { ...p, status: nextStatus } : p)),
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '人员管理',
          action: `人员状态切换为「${nextStatus}」`,
          target: target.name,
          result: '成功',
          detail: `工号 ${target.empNo} 状态更新。`,
        }),
      };
    });
  }, []);

  const createAuthorizationScheme = useCallback(
    (params: {
      name: string;
      zoneIds: string[];
      targetType: '人员' | '车辆' | '混合';
      personnelIds: string[];
      vehicleIds: string[];
      dailyTimeWindow: string;
      validFrom: string;
      validTo: string;
      reason: string;
      submitForApproval: boolean;
    }) => {
      setState((prev) => {
        const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
        const status: AuthStatus = params.submitForApproval ? '待审批' : '草稿';
        const scheme: AuthorizationScheme = {
          id: `auth-${Date.now()}`,
          code: `AUTH-2026-${String(prev.authorizations.length + 25).padStart(3, '0')}`,
          name: params.name,
          zoneIds: params.zoneIds,
          targetType: params.targetType,
          personnelIds: params.personnelIds,
          vehicleIds: params.vehicleIds,
          dailyTimeWindow: params.dailyTimeWindow,
          validFrom: params.validFrom,
          validTo: params.validTo,
          status,
          applicantName: actor,
          approverName: null,
          reason: params.reason,
          auditTrail: [
            {
              id: `al-${Date.now()}`,
              time: nowTimestamp(),
              operator: actor,
              action: params.submitForApproval ? '创建并提交审批' : '创建方案草稿',
              remark: params.reason,
            },
          ],
        };
        return {
          ...prev,
          authorizations: [scheme, ...prev.authorizations],
          logs: appendLog(prev.logs, {
            category: '权限变更',
            actor,
            module: '授权方案管理',
            action: params.submitForApproval ? '提交新授权方案审批' : '保存授权方案草稿',
            target: scheme.code,
            result: '成功',
            detail: `${scheme.name}（区域数：${scheme.zoneIds.length}）`,
          }),
        };
      });
    },
    []
  );

  const handleAuthTransition = useCallback((schemeId: string, toStatus: AuthStatus, remark: string) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const target = prev.authorizations.find((s) => s.id === schemeId);
      if (!target) return prev;
      const updated = transitionAuthorizationScheme({
        scheme: target,
        toStatus,
        operator: actor,
        remark,
        timestamp: nowTimestamp(),
      });
      return {
        ...prev,
        authorizations: prev.authorizations.map((s) => (s.id === schemeId ? updated : s)),
        logs: appendLog(prev.logs, {
          category: '权限变更',
          actor,
          module: '授权方案管理',
          action: `授权方案变更至「${toStatus}」`,
          target: target.code,
          result: '成功',
          detail: `${target.name}：${remark || '审批流转'}`,
        }),
      };
    });
  }, []);

  const saveUser = useCallback(
    (user: Omit<SystemUser, 'id' | 'lastLoginAt' | 'lastLoginIp'> & { id?: string }) => {
      setState((prev) => {
        const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
        const isEdit = Boolean(user.id);
        const id = user.id || `usr-${Date.now()}`;
        const nextUsers = isEdit
          ? prev.users.map((u) => (u.id === id ? { ...u, ...user, id } : u))
          : [
              {
                ...user,
                id,
                lastLoginAt: '尚未登录',
                lastLoginIp: '-',
              },
              ...prev.users,
            ];
        return {
          ...prev,
          users: nextUsers,
          logs: appendLog(prev.logs, {
            category: '用户操作',
            actor,
            module: '用户管理',
            action: isEdit ? '更新账号与角色' : '创建平台用户',
            target: `${user.displayName} (${user.username})`,
            result: '成功',
            detail: `分配角色数：${user.roleIds.length}`,
          }),
        };
      });
    },
    []
  );

  const toggleUserStatus = useCallback((userId: string) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const target = prev.users.find((u) => u.id === userId);
      if (!target) return prev;
      const nextStatus: SystemUser['status'] = target.status === '启用' ? '禁用' : '启用';
      return {
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, status: nextStatus } : u)),
        logs: appendLog(prev.logs, {
          category: '权限变更',
          actor,
          module: '用户管理',
          action: `${nextStatus}用户账号`,
          target: target.username,
          result: '成功',
          detail: `账号「${target.displayName}」状态已更新为${nextStatus}。`,
        }),
      };
    });
  }, []);

  const saveDepartment = useCallback((dept: Omit<Department, 'id'> & { id?: string }) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const isEdit = Boolean(dept.id);
      const id = dept.id || `dept-${Date.now()}`;
      const nextDepts = isEdit
        ? prev.departments.map((d) => (d.id === id ? { ...d, ...dept, id } : d))
        : [...prev.departments, { ...dept, id }];
      return {
        ...prev,
        departments: nextDepts,
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '部门管理',
          action: isEdit ? '修改部门信息' : '新增下级部门',
          target: dept.name,
          result: '成功',
          detail: `负责人：${dept.leaderName} (${dept.code})`,
        }),
      };
    });
  }, []);

  const deleteDepartment = useCallback((deptId: string) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const target = prev.departments.find((d) => d.id === deptId);
      return {
        ...prev,
        departments: prev.departments.filter((d) => d.id !== deptId),
        logs: appendLog(prev.logs, {
          category: '用户操作',
          actor,
          module: '部门管理',
          action: '删除部门节点',
          target: target?.name || deptId,
          result: '成功',
          detail: '已移除空置部门节点。',
        }),
      };
    });
  }, []);

  const saveRole = useCallback(
    (params: {
      id?: string;
      name: string;
      code: string;
      description: string;
      dataScope: DataScopeType;
      permissionCodes: string[];
    }) => {
      setState((prev) => {
        const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
        const isEdit = Boolean(params.id);
        const id = params.id || `role-${Date.now()}`;
        const nextRoles: Role[] = isEdit
          ? prev.roles.map((r) =>
              r.id === id
                ? {
                    ...r,
                    name: params.name,
                    code: params.code,
                    description: params.description,
                    dataScope: params.dataScope,
                    permissionCodes: params.permissionCodes,
                    updatedAt: nowTimestamp().slice(0, 16),
                  }
                : r
            )
          : [
              ...prev.roles,
              {
                id,
                name: params.name,
                code: params.code,
                description: params.description,
                dataScope: params.dataScope,
                permissionCodes: params.permissionCodes,
                builtin: false,
                updatedAt: nowTimestamp().slice(0, 16),
              },
            ];
        return {
          ...prev,
          roles: nextRoles,
          logs: appendLog(prev.logs, {
            category: '权限变更',
            actor,
            module: '角色管理',
            action: isEdit ? '更新角色权限配置' : '新增业务角色',
            target: `${params.name} (${params.code})`,
            result: '成功',
            detail: `数据范围：${params.dataScope}，已配置权限项 ${params.permissionCodes.length} 个。`,
          }),
        };
      });
    },
    []
  );

  const deleteRole = useCallback((roleId: string) => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId)?.displayName || '管理员';
      const role = prev.roles.find((r) => r.id === roleId);
      return {
        ...prev,
        roles: prev.roles.filter((r) => r.id !== roleId),
        users: prev.users.map((u) => ({
          ...u,
          roleIds: u.roleIds.filter((rid) => rid !== roleId),
        })),
        logs: appendLog(prev.logs, {
          category: '权限变更',
          actor,
          module: '角色管理',
          action: '删除自定义角色',
          target: role?.name || roleId,
          result: '成功',
          detail: '已移除角色并同步清理用户绑定关系。',
        }),
      };
    });
  }, []);

  return (
    <AirportStoreContext.Provider
      value={{
        state,
        metrics,
        currentUser,
        effectivePermissions,
        hasPermission,
        activeRoute,
        setActiveRoute,
        selectedAlertIdForJump,
        jumpToAlert,
        clearAlertJump,
        entityJump,
        jumpToEntity,
        clearEntityJump,
        switchDemoUser,
        resetDemoState,
        syncStatus,
        lastSyncedAt,
        reload,
        getZoneName,
        getDepartmentName,
        getPersonnelName,
        getVehicleLabel,
        getBadgeCode,
        getTerminalCode,
        handleAlertAction,
        createRunwayAccessRequest,
        approveOrRejectAccess,
        markAccessExited,
        createInspectionTask,
        toggleInspectionChecklistItem,
        handleInspectionTransition,
        bindBadge,
        createBadge,
        updateBadgeStatus,
        bindTerminal,
        createTerminal,
        updateTerminalStatus,
        saveVehicle,
        deleteVehicle,
        savePersonnel,
        togglePersonnelStatus,
        createAuthorizationScheme,
        handleAuthTransition,
        saveUser,
        toggleUserStatus,
        saveDepartment,
        deleteDepartment,
        saveRole,
        deleteRole,
      }}
    >
      {children}
    </AirportStoreContext.Provider>
  );
};

const VALID_ROUTES = new Set<string>(ALL_NAV_ITEMS.map((item) => item.key));

function readRouteFromHash(): PageRouteKey {
  if (typeof window === 'undefined') return 'dashboard';
  const key = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return VALID_ROUTES.has(key) ? (key as PageRouteKey) : 'dashboard';
}

/** 深层链接：/admin#/alerts?id=alert-xx 直接定位到业务记录（指挥中心 → 后台闭环） */
function readJumpFromHash(): { route: PageRouteKey; entityId: string } | null {
  if (typeof window === 'undefined') return null;
  const [, query = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  const id = new URLSearchParams(query).get('id');
  const route = readRouteFromHash();
  return id ? { route, entityId: id } : null;
}

export const AirportStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [boot, setBoot] = useState<{ state: AirportPlatformState; version: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || '数据服务暂不可用');
      setBoot({ state: json.state as AirportPlatformState, version: json.version as number });
    } catch (e) {
      setError(e instanceof Error ? e.message : '数据服务暂不可用');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F3F2EE] p-6">
        <div className="max-w-sm text-center">
          <div className="text-[15px] font-semibold text-[#141F33]">无法连接平台数据服务</div>
          <p className="mt-1.5 text-[13px] text-[#5A6578]">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 h-8 rounded-[5px] bg-[#2457B8] px-4 text-[13px] font-medium text-white hover:bg-[#1B4698]"
          >
            重新加载
          </button>
        </div>
      </div>
    );
  }
  if (!boot) return <BootSplash />;
  return (
    <AirportStoreInner initialState={boot.state} initialVersion={boot.version}>
      {children}
    </AirportStoreInner>
  );
};

export function useAirportStore() {
  const ctx = useContext(AirportStoreContext);
  if (!ctx) {
    throw new Error('useAirportStore must be used within AirportStoreProvider');
  }
  return ctx;
}
