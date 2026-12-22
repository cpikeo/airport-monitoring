export type PageRouteKey =
  | 'dashboard'
  | 'runway-access'
  | 'inspections'
  | 'alerts'
  | 'badges'
  | 'terminals'
  | 'vehicles'
  | 'personnel'
  | 'authorizations'
  | 'sys-users'
  | 'sys-departments'
  | 'sys-roles'
  | 'sys-permissions'
  | 'sys-logs';

export type DataScopeType = '全机场' | '本部门及下级' | '仅本人';
export type OnlineStatus = '在线' | '离线' | '异常';
export type AlertSeverity = '严重' | '预警' | '提示';
export type AlertStatus = '待确认' | '处理中' | '已处置' | '已关闭';
export type AlertCategory = '人员越界' | '车辆闯入' | '未授权进入' | '停留超时' | '终端离线' | '低电量异常';
export type AuthStatus = '草稿' | '待审批' | '已授权' | '已驳回' | '已撤销' | '已过期';
export type InspectionStatus = '待执行' | '执行中' | '待整改' | '待复核' | '已完成';
export type AccessStatus = '在场' | '已离场' | '待审批' | '已驳回' | '异常告警';
export type AccessValidationResult = '已授权合规' | '越界告警' | '超时滞留' | '未授权闯入' | '待校验';

export interface ControlledZone {
  id: string;
  code: string;
  name: string;
  level: '一级禁区' | '二级管控区' | '三级工作区';
  description: string;
  // Schematic relative coordinates (0..1000 x 0..520) for non-GIS schematic diagram
  schematicRect: { x: number; y: number; w: number; h: number };
}

export interface FiveGABaseStation {
  id: string;
  code: string;
  name: string;
  zoneId: string;
  online: boolean;
  signalCoverage: number; // %
  latencyMs: number; // simulated adapter metric
  connectedCount: number;
  schematicPos: { x: number; y: number };
}

export interface Department {
  id: string;
  name: string;
  code: string;
  parentId: string | null;
  leaderName: string;
  leaderPhone: string;
  description: string;
  status: '启用' | '停用';
}

export interface PermissionItem {
  id: string;
  code: string;
  name: string;
  moduleKey: PageRouteKey;
  moduleName: string;
  type: '菜单权限' | '页面权限' | '操作权限' | '数据权限';
  description: string;
}

export interface Role {
  id: string;
  name: string;
  code: string;
  description: string;
  dataScope: DataScopeType;
  permissionCodes: string[];
  builtin: boolean;
  updatedAt: string;
}

export interface SystemUser {
  id: string;
  username: string;
  displayName: string;
  departmentId: string;
  roleIds: string[];
  phone: string;
  email: string;
  status: '启用' | '禁用';
  lastLoginAt: string;
  lastLoginIp: string;
}

export interface Personnel {
  id: string;
  empNo: string;
  name: string;
  departmentId: string;
  post: string;
  personType: '机场正式员工' | '外包保障人员' | '监管检查人员' | '航司协作人员';
  phone: string;
  badgeId: string | null;
  status: '在岗' | '休假' | '停用';
  safetyTrainingValidUntil: string;
}

export interface BadgeDevice {
  id: string;
  code: string;
  model: string;
  holderId: string | null;
  onlineStatus: OnlineStatus;
  battery: number; // 0-100
  signalDbm: number;
  baseStationId: string;
  zoneId: string | null;
  lastReportAt: string;
  issueStatus: '已发放' | '库存待发' | '维修停用';
  dataSource: '模拟适配器';
  schematicPos?: { x: number; y: number };
  anomalies: Array<{ id: string; time: string; type: string; detail: string }>;
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  vehicleCode: string;
  vehicleType: '场务巡道车' | '消防救援车' | '驱鸟作业车' | '灯光维护车' | '旅客摆渡车' | '机务保障车';
  departmentId: string;
  driverName: string;
  terminalId: string | null;
  runStatus: '运行中' | '待命' | '维保中';
  inspectionValidUntil: string;
}

export interface VehicleTerminal {
  id: string;
  code: string;
  model: string;
  vehicleId: string | null;
  onlineStatus: OnlineStatus;
  signalQuality: '优' | '良' | '弱' | '离线';
  rssiDbm: number;
  batteryOrVoltage: string;
  positioningConfidence: '高 (演示)' | '中 (演示)' | '离线';
  baseStationId: string;
  zoneId: string | null;
  lastHeartbeatAt: string;
  dataSource: '模拟适配器';
  schematicPos?: { x: number; y: number };
  faultLogs: Array<{ id: string; time: string; level: '故障' | '告警'; detail: string }>;
}

export interface AuthorizationAuditItem {
  id: string;
  time: string;
  operator: string;
  action: string;
  remark: string;
}

export interface AuthorizationScheme {
  id: string;
  code: string;
  name: string;
  zoneIds: string[];
  targetType: '人员' | '车辆' | '混合';
  personnelIds: string[];
  vehicleIds: string[];
  dailyTimeWindow: string; // e.g. "06:00 - 22:00"
  validFrom: string;
  validTo: string;
  status: AuthStatus;
  applicantName: string;
  approverName: string | null;
  reason: string;
  auditTrail: AuthorizationAuditItem[];
}

export interface RunwayAccessRecord {
  id: string;
  recordNo: string;
  targetType: 'personnel' | 'vehicle';
  targetId: string;
  deviceId: string | null;
  zoneId: string;
  authorizationId: string | null;
  purpose: string;
  enterTime: string;
  exitTime: string | null;
  expectedDurationMin: number;
  validationResult: AccessValidationResult;
  status: AccessStatus;
  applicantName: string;
  approverName: string | null;
}

export interface InspectionStepItem {
  id: string;
  label: string;
  checked: boolean;
  result: '正常' | '异常' | '待检查';
  note?: string;
}

export interface InspectionTask {
  id: string;
  taskNo: string;
  title: string;
  routeName: string;
  zoneIds: string[];
  planDate: string;
  timeSlot: string;
  assigneeId: string;
  vehicleId: string | null;
  status: InspectionStatus;
  progress: number;
  checklist: InspectionStepItem[];
  reportedIssue: string | null;
  rectificationNote: string | null;
  reviewerName: string | null;
  updatedAt: string;
}

export interface AlertTimelineItem {
  id: string;
  time: string;
  operator: string;
  action: string;
  fromStatus: AlertStatus | null;
  toStatus: AlertStatus;
  note: string;
}

export interface AlertEvent {
  id: string;
  alertNo: string;
  title: string;
  severity: AlertSeverity;
  category: AlertCategory;
  status: AlertStatus;
  zoneId: string;
  targetType: 'personnel' | 'vehicle' | 'device';
  targetId: string;
  deviceId: string | null;
  relatedAccessId: string | null;
  description: string;
  triggeredAt: string;
  assigneeId: string | null;
  timeline: AlertTimelineItem[];
}

export type SystemLogCategory = '用户操作' | '登录日志' | '权限变更' | '设备操作' | '异常日志';

export interface SystemLogEntry {
  id: string;
  category: SystemLogCategory;
  actor: string;
  module: string;
  action: string;
  target: string;
  result: '成功' | '失败' | '告警';
  ip: string;
  timestamp: string;
  detail: string;
}

export interface AirportPlatformState {
  currentUserId: string;
  zones: ControlledZone[];
  baseStations: FiveGABaseStation[];
  departments: Department[];
  permissions: PermissionItem[];
  roles: Role[];
  users: SystemUser[];
  personnel: Personnel[];
  badges: BadgeDevice[];
  vehicles: Vehicle[];
  terminals: VehicleTerminal[];
  authorizations: AuthorizationScheme[];
  runwayAccessRecords: RunwayAccessRecord[];
  inspections: InspectionTask[];
  alerts: AlertEvent[];
  logs: SystemLogEntry[];
}
