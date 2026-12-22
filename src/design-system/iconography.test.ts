import test from 'node:test';
import assert from 'node:assert/strict';
import { AppIcons } from './icons';
import {
  getAccessDirectionMeta,
  getAccessStatusMeta,
  getAccessValidationMeta,
  getAuthTargetTypeMeta,
  getBusinessModuleIcon,
  getCommSignalMeta,
  getEntityKindMeta,
  getLogCategoryMeta,
  getOperationalStatusMeta,
  getPersonTypeMeta,
  getVehicleTypeMeta,
} from './iconography';

test('all personnel types map to valid unified icons with semantic labels', () => {
  const types = ['机场正式员工', '外包保障人员', '监管检查人员', '航司协作人员'] as const;
  for (const t of types) {
    const meta = getPersonTypeMeta(t);
    assert.ok(AppIcons[meta.icon], `Missing icon ${meta.icon} for ${t}`);
    assert.equal(meta.label, t);
  }
});

test('all vehicle types map to distinct valid icons', () => {
  const types = [
    '场务巡道车',
    '消防救援车',
    '驱鸟作业车',
    '灯光维护车',
    '旅客摆渡车',
    '机务保障车',
  ] as const;
  const seen = new Set<string>();
  for (const t of types) {
    const meta = getVehicleTypeMeta(t);
    assert.ok(AppIcons[meta.icon], `Missing icon ${meta.icon} for ${t}`);
    seen.add(meta.icon);
  }
  assert.equal(seen.size, types.length);
});

test('entity kinds, access directions, auth targets, comm signals, and log categories resolve cleanly', () => {
  for (const k of ['personnel', 'vehicle', 'device'] as const) {
    assert.ok(AppIcons[getEntityKindMeta(k).icon]);
  }
  for (const s of ['在场', '已离场', '待审批', '异常告警', '已驳回'] as const) {
    assert.ok(AppIcons[getAccessDirectionMeta(s).icon]);
  }
  for (const t of ['人员', '车辆', '混合'] as const) {
    assert.ok(AppIcons[getAuthTargetTypeMeta(t).icon]);
  }
  for (const c of ['在线', '离线', '异常', '优', '良', '弱'] as const) {
    assert.ok(AppIcons[getCommSignalMeta(c).icon]);
  }
  for (const cat of ['用户操作', '登录日志', '权限变更', '设备操作', '异常日志'] as const) {
    assert.ok(AppIcons[getLogCategoryMeta(cat).icon]);
  }
  assert.equal(getBusinessModuleIcon('跑道进出管理'), 'runwayPlane');
  assert.equal(getBusinessModuleIcon('告警管理'), 'alerts');
  assert.equal(getBusinessModuleIcon('车载终端管理'), 'terminalTower');
});

test('access validation and current status remain distinct and emphasize critical risks', () => {
  const compliant = getAccessValidationMeta('已授权合规');
  assert.equal(compliant.emphasis, 'calm');
  assert.equal(compliant.icon, 'authShield');

  const unauth = getAccessValidationMeta('未授权闯入');
  assert.equal(unauth.emphasis, 'critical');
  assert.equal(unauth.icon, 'shieldAlert');

  const breach = getAccessValidationMeta('越界告警');
  assert.equal(breach.emphasis, 'critical');
  assert.equal(breach.icon, 'alertTriangle');

  const entered = getAccessStatusMeta('在场');
  assert.equal(entered.emphasis, 'calm');
  assert.equal(entered.icon, 'logIn');

  const exited = getAccessStatusMeta('已离场');
  assert.equal(exited.emphasis, 'calm');
  assert.equal(exited.icon, 'logOut');

  const alertState = getAccessStatusMeta('异常告警');
  assert.equal(alertState.emphasis, 'critical');
  assert.equal(getOperationalStatusMeta('在线').emphasis, 'calm');
  assert.equal(getOperationalStatusMeta('严重').emphasis, 'critical');
});

test('canonical semantic registry maps 10 core airport entities cleanly', () => {
  assert.ok(AppIcons.personnel);
  assert.ok(AppIcons.vehicle);
  assert.ok(AppIcons.badgeContact);
  assert.ok(AppIcons.location);
  assert.ok(AppIcons.device);
  assert.ok(AppIcons.authShield);
  assert.ok(AppIcons.alerts);
  assert.ok(AppIcons.inspection);
  assert.ok(AppIcons.logIn);
  assert.ok(AppIcons.logOut);
  assert.equal(AppIcons.alerts, AppIcons.alertTriangle);
  assert.equal(AppIcons.location, AppIcons.runwayRadar);
  assert.equal(AppIcons.device, AppIcons.terminalTower);
});
