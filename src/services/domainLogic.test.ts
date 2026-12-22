import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bindBadgeToPersonnel,
  bindTerminalToVehicle,
  canTransitionAlertStatus,
  canTransitionAuthStatus,
  canTransitionInspectionStatus,
  computeDashboardMetrics,
  getUserEffectivePermissions,
  transitionAlertEvent,
  transitionAuthorizationScheme,
  transitionInspectionTask,
  validateAccessAuthorization,
} from './domainLogic';
import { INITIAL_AIRPORT_STATE } from './mockData';

test('validateAccessAuthorization accepts authorized personnel in valid zone and time window', () => {
  const res = validateAccessAuthorization({
    targetType: 'personnel',
    targetId: 'per-01',
    zoneId: 'zone-rwy01',
    timeHHMM: '14:20',
    dateYYYYMMDD: '2026-12-18',
    schemes: INITIAL_AIRPORT_STATE.authorizations,
  });
  assert.equal(res.authorized, true);
  assert.equal(res.matchedScheme?.id, 'auth-01');
});

test('validateAccessAuthorization rejects personnel without zone authorization', () => {
  const res = validateAccessAuthorization({
    targetType: 'personnel',
    targetId: 'per-05',
    zoneId: 'zone-rwy01',
    timeHHMM: '14:28',
    dateYYYYMMDD: '2026-12-18',
    schemes: INITIAL_AIRPORT_STATE.authorizations,
  });
  assert.equal(res.authorized, false);
  assert.equal(res.matchedScheme, null);
});

test('alert status transition enforces 待确认 -> 处理中 -> 已处置 -> 已关闭', () => {
  assert.equal(canTransitionAlertStatus('待确认', '处理中'), true);
  assert.equal(canTransitionAlertStatus('待确认', '已关闭'), false);

  const initial = INITIAL_AIRPORT_STATE.alerts[0];
  const step1 = transitionAlertEvent({
    alert: initial,
    toStatus: '处理中',
    operator: '李娜',
    note: '已派保安前往核查',
    timestamp: '2026-12-18 14:33:00',
    assigneeId: 'per-04',
  });
  assert.equal(step1.status, '处理中');
  assert.equal(step1.assigneeId, 'per-04');
  assert.equal(step1.timeline.length, initial.timeline.length + 1);

  assert.throws(() => {
    transitionAlertEvent({
      alert: initial,
      toStatus: '已关闭',
      operator: '李娜',
      note: '跳过处置',
      timestamp: '2026-12-18 14:34:00',
    });
  });
});

test('authorization and inspection status transitions enforce valid workflow', () => {
  assert.equal(canTransitionAuthStatus('待审批', '已授权'), true);
  assert.equal(canTransitionAuthStatus('已撤销', '已授权'), false);

  const pendingScheme = INITIAL_AIRPORT_STATE.authorizations[2];
  const approved = transitionAuthorizationScheme({
    scheme: pendingScheme,
    toStatus: '已授权',
    operator: '陈维',
    remark: '同意夜间窗口作业',
    timestamp: '2026-12-18 15:00',
  });
  assert.equal(approved.status, '已授权');
  assert.equal(approved.approverName, '陈维');

  assert.equal(canTransitionInspectionStatus('待整改', '待复核'), true);
  assert.equal(canTransitionInspectionStatus('待整改', '已完成'), false);

  const rectTask = INITIAL_AIRPORT_STATE.inspections[2];
  const reviewTask = transitionInspectionTask({
    task: rectTask,
    toStatus: '待复核',
    timestamp: '2026-12-18 16:00',
    rectificationNote: '已更换密封胶圈',
  });
  assert.equal(reviewTask.status, '待复核');
  assert.equal(reviewTask.progress, 90);
});

test('bindBadgeToPersonnel and bindTerminalToVehicle keep bidirectional links consistent', () => {
  const badgeRes = bindBadgeToPersonnel({
    badges: INITIAL_AIRPORT_STATE.badges,
    personnel: INITIAL_AIRPORT_STATE.personnel,
    badgeId: 'bdg-07',
    personnelId: 'per-07',
  });
  const boundBadge = badgeRes.badges.find((b) => b.id === 'bdg-07');
  const boundPerson = badgeRes.personnel.find((p) => p.id === 'per-07');
  assert.equal(boundBadge?.holderId, 'per-07');
  assert.equal(boundBadge?.issueStatus, '已发放');
  assert.equal(boundPerson?.badgeId, 'bdg-07');

  const trmRes = bindTerminalToVehicle({
    terminals: INITIAL_AIRPORT_STATE.terminals,
    vehicles: INITIAL_AIRPORT_STATE.vehicles,
    terminalId: 'trm-05',
    vehicleId: 'veh-05',
  });
  const boundTrm = trmRes.terminals.find((t) => t.id === 'trm-05');
  const boundVeh = trmRes.vehicles.find((v) => v.id === 'veh-05');
  assert.equal(boundTrm?.vehicleId, 'veh-05');
  assert.equal(boundVeh?.terminalId, 'trm-05');
});

test('computeDashboardMetrics aggregates active alerts, devices, and inspections consistently', () => {
  const metrics = computeDashboardMetrics(INITIAL_AIRPORT_STATE);
  assert.equal(metrics.activeAlertsCount, 3);
  assert.equal(metrics.criticalAlertsCount, 1);
  assert.equal(metrics.warningAlertsCount, 1);
  assert.equal(metrics.infoAlertsCount, 1);
  assert.equal(metrics.totalInspectionCount, 4);
  assert.equal(metrics.completedInspectionCount, 1);
  assert.equal(metrics.inspectionCompletionRate, 25);
});

test('getUserEffectivePermissions resolves role permissions and denies disabled users', () => {
  const admin = INITIAL_AIRPORT_STATE.users[0];
  const adminPerms = getUserEffectivePermissions(admin, INITIAL_AIRPORT_STATE);
  assert.equal(adminPerms.has('menu:sys-users'), true);
  assert.equal(adminPerms.has('action:alert-handle'), true);

  const disabledAdmin = { ...admin, status: '禁用' as const };
  const disabledPerms = getUserEffectivePermissions(disabledAdmin, INITIAL_AIRPORT_STATE);
  assert.equal(disabledPerms.size, 0);
});
