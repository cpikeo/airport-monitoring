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
/** 事件体系：地面事件（跑道/滑行道/机坪/周界）与空中事件（净空保护区/低空/周边空域） */
export type AlertDomain = 'ground' | 'airspace';
export type RiskLevel = '高' | '中' | '低';
/** 统一处置状态：待核实 → 已确认 → 处置中 → 待复核 → 已完成；核实阶段可判定为 误报 / 已排除 */
export type AlertStatus = '待核实' | '已确认' | '处置中' | '待复核' | '已完成' | '误报' | '已排除';
export type GroundAlertType = '异物侵入' | '人员入侵' | '车辆入侵' | '跑道滑行道异常' | '其他地面事件';
export type AirspaceAlertType = '无人机入侵' | '鸟类活动' | '不明空中目标' | '其他低空异常';
export type AlertCategory = GroundAlertType | AirspaceAlertType;
export type AlertSource = '5G-A 通感基站' | '工牌定位' | '车载终端定位' | '巡检上报' | '人工上报';
/** 告警动作：与状态机一一对应；转交不改变状态但必须留痕 */
export type AlertActionKey =
  | 'confirm'
  | 'mark-false'
  | 'exclude'
  | 'dispatch'
  | 'transfer'
  | 'submit-disposal'
  | 'review-pass'
  | 'review-return';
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
  actionKey?: AlertActionKey | 'detect';
  fromStatus: AlertStatus | null;
  toStatus: AlertStatus;
  note: string;
}

/** 风险研判因子：每个因子独立给出等级与依据，最终等级由规则集合成（见 alertRules.ts） */
export interface RiskFactor {
  key: string;
  label: string;
  value: string;
  level: RiskLevel | null; // null = 未参与研判（数据未接入 / 规则未配置）
  basis: string;
}

export interface AlertRisk {
  level: RiskLevel; // 当前生效等级
  autoLevel: RiskLevel; // 规则引擎建议等级
  factors: RiskFactor[];
  ruleVersion: string;
  overrideReason?: string;
  overriddenBy?: string;
}

export interface AlertEvidence {
  id: string;
  kind: '通感点迹轨迹' | '定位轨迹' | '视频抓拍' | '巡检照片' | '处置照片' | '雷达回波';
  title: string;
  capturedAt: string;
  source: string;
  /** false = 接口尚未提供，界面显示「待接入」而不是伪造画面 */
  available: boolean;
  note?: string;
}

export interface AlertTask {
  id: string;
  assigneeId: string;
  requirement: string;
  dueAt: string | null;
  status: '进行中' | '已提交' | '已转交' | '已退回' | '已完成';
  createdAt: string;
  resultNote?: string;
  measures?: string[];
  attachments?: Array<{ name: string; size: number }>;
}

export interface GroundDetail {
  surface: '跑道' | '滑行道' | '机坪' | '周界' | '道口';
  targetKind: 'personnel' | 'vehicle' | 'object' | 'unknown';
  targetId: string | null;
  deviceId: string | null;
  relatedAccessId: string | null;
  authorization: '有有效授权' | '无有效授权' | '授权范围不符' | '不适用';
  objectDesc?: string;
  objectSizeCm?: string;
  dwellSeconds?: number;
}

export interface TrackPoint {
  t: string;
  x: number; // 示意平面图坐标 0..1000
  y: number; // 0..520
  altM: number;
}

export interface AirspaceDetail {
  targetClass: '无人机' | '鸟类' | '不明目标' | '其他';
  protectionArea: '净空保护区' | '低空管控区' | '机场周边空域';
  /** 识别置信度 0..1；系统未提供时为 null，界面不展示 */
  confidence: number | null;
  classifyBasis: string;
  longitude: number;
  latitude: number;
  altitudeM: number;
  speedMs: number;
  headingDeg: number;
  distanceToRunwayM: number;
  motion: '悬停' | '直线飞行' | '盘旋' | '往复' | '穿越跑道方向';
  groupSize?: number;
  /** 无人机身份信息（如 Remote ID）是否已获取；未获取则不得编造机型/所属 */
  identityKnown: boolean;
  identityNote?: string;
  track: TrackPoint[];
  durationSec: number;
}

export interface AlertEvent {
  id: string;
  alertNo: string;
  domain: AlertDomain;
  category: AlertCategory;
  title: string;
  description: string;
  status: AlertStatus;
  zoneId: string;
  /** 跑道/滑行道/机坪具体位置描述 */
  locationDetail: string;
  source: AlertSource;
  sourceDevice: string;
  triggeredAt: string;
  assigneeId: string | null;
  impact: string;
  risk: AlertRisk;
  evidence: AlertEvidence[];
  tasks: AlertTask[];
  ground?: GroundDetail;
  airspace?: AirspaceDetail;
  /** 数据来源标识：当前全部为演示数据，不得被理解为真实监测结果 */
  dataOrigin: '演示数据';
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
