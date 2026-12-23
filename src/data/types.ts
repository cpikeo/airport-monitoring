export type RouteKey =
  | 'dashboard' | 'runway-access' | 'inspections' | 'alerts'
  | 'personnel' | 'badges' | 'vehicles' | 'terminals'
  | 'authorizations'
  | 'sys-users' | 'sys-departments' | 'sys-roles' | 'sys-permissions' | 'sys-logs';

export type RiskLevel = '高' | '中' | '低';
export type OnlineStatus = '在线' | '离线' | '异常';
export type AlertDomain = 'ground' | 'airspace';
export type AlertStatus = '待核实' | '已确认' | '处置中' | '待复核' | '已完成' | '误报' | '已排除';
export type AlertCategory =
  | '异物侵入' | '人员入侵' | '车辆入侵' | '跑道滑行道异常' | '其他地面事件'
  | '无人机入侵' | '鸟类活动' | '不明空中目标' | '其他低空异常';
export type AlertActionKey =
  | 'confirm' | 'mark-false' | 'exclude' | 'dispatch' | 'transfer'
  | 'submit-disposal' | 'review-pass' | 'review-return';

export interface Zone {
  id: string; code: string; name: string;
  level: '一级禁区' | '二级管控区' | '三级工作区';
  description: string;
  rect: { x: number; y: number; w: number; h: number };
}
export interface Station {
  id: string; code: string; name: string; zoneId: string;
  online: boolean; coverage: number; latencyMs: number; connected: number;
  pos: { x: number; y: number };
}
export interface Department {
  id: string; name: string; code: string; parentId: string | null;
  leader: string; phone: string; description: string; status: '启用' | '停用';
}
export interface Person {
  id: string; empNo: string; name: string; deptId: string; post: string;
  type: '机场正式员工' | '外包保障人员' | '监管检查人员' | '航司协作人员';
  phone: string; badgeId: string | null; status: '在岗' | '休假' | '停用';
  trainingUntil: string;
}
export interface Badge {
  id: string; code: string; model: string; holderId: string | null;
  online: OnlineStatus; battery: number; signal: number; stationId: string;
  zoneId: string | null; lastReport: string;
  issue: '已发放' | '库存待发' | '维修停用';
  pos?: { x: number; y: number };
}
export interface Vehicle {
  id: string; plate: string; code: string;
  type: '场务巡道车' | '消防救援车' | '驱鸟作业车' | '灯光维护车' | '旅客摆渡车' | '机务保障车';
  deptId: string; driver: string; terminalId: string | null;
  run: '运行中' | '待命' | '维保中'; inspectionUntil: string;
}
export interface Terminal {
  id: string; code: string; model: string; vehicleId: string | null;
  online: OnlineStatus; quality: '优' | '良' | '弱' | '离线'; rssi: number;
  power: string; stationId: string; zoneId: string | null; heartbeat: string;
  pos?: { x: number; y: number };
}
export type AuthStatus = '草稿' | '待审批' | '已授权' | '已驳回' | '已撤销' | '已过期';
export interface AuthScheme {
  id: string; code: string; name: string; zoneIds: string[];
  targetType: '人员' | '车辆' | '混合'; personIds: string[]; vehicleIds: string[];
  window: string; from: string; to: string; status: AuthStatus;
  applicant: string; approver: string | null; reason: string;
  trail: { time: string; operator: string; action: string; remark: string }[];
}
export type AccessStatus = '在场' | '已离场' | '待审批' | '已驳回' | '异常告警';
export type Validation = '已授权合规' | '越界告警' | '超时滞留' | '未授权闯入' | '待校验';
export interface AccessRecord {
  id: string; no: string; targetType: 'person' | 'vehicle'; targetId: string;
  deviceCode: string; zoneId: string; authId: string | null; purpose: string;
  enter: string; exit: string | null; expectedMin: number;
  validation: Validation; status: AccessStatus; applicant: string; approver: string | null;
}
export type InspectionStatus = '待执行' | '执行中' | '待整改' | '待复核' | '已完成';
export interface Inspection {
  id: string; no: string; title: string; route: string; mode: '雷达扫描' | '车载巡检' | '徒步巡检' | '专项检修' | '驱鸟巡视';
  zoneIds: string[]; date: string; slot: string; assigneeId: string; vehicleId: string | null;
  status: InspectionStatus; progress: number;
  checklist: { id: string; label: string; result: '正常' | '异常' | '待检查'; note?: string }[];
  issue: string | null; rectification: string | null; reviewer: string | null; updatedAt: string;
}
export interface TimelineItem {
  id: string; time: string; operator: string; action: string;
  from: AlertStatus | null; to: AlertStatus; note: string;
}
export interface RiskFactor { label: string; value: string; level: RiskLevel | null; basis: string }
export interface Evidence { id: string; kind: string; title: string; at: string; source: string; available: boolean; note?: string }
export interface AlertEvent {
  id: string; no: string; category: AlertCategory; domain: AlertDomain;
  title: string; desc: string; risk: RiskLevel; status: AlertStatus;
  target: string; targetSub: string; zoneId: string; surface: string;
  source: string; sourceCode: string; at: string; altitude?: number; dwell?: number;
  assigneeId?: string; requirement?: string; dueAt?: string;
  timeline: TimelineItem[]; evidence: Evidence[]; factors: RiskFactor[];
  measures?: string[]; resultNote?: string;
}
export interface SysUser {
  id: string; username: string; name: string; deptId: string; roleIds: string[];
  phone: string; email: string; status: '启用' | '禁用'; lastLogin: string; lastIp: string;
}
export interface Role {
  id: string; name: string; code: string; description: string;
  scope: '全机场' | '本部门及下级' | '仅本人'; perms: string[]; builtin: boolean; updatedAt: string;
}
export interface Permission {
  id: string; code: string; name: string; module: string;
  type: '菜单权限' | '页面权限' | '操作权限' | '数据权限'; description: string;
}
export interface LogEntry {
  id: string; time: string; operator: string; module: string;
  action: string; target: string; result: '成功' | '失败'; ip: string; level: '信息' | '警示' | '审计';
}
export interface AppData {
  zones: Zone[]; stations: Station[]; departments: Department[];
  people: Person[]; badges: Badge[]; vehicles: Vehicle[]; terminals: Terminal[];
  auths: AuthScheme[]; access: AccessRecord[]; inspections: Inspection[]; alerts: AlertEvent[];
  users: SysUser[]; roles: Role[]; permissions: Permission[]; logs: LogEntry[];
}
