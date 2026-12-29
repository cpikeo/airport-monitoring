/* 三端共用的业务模型与权限目录（服务端与浏览器同一份定义）。时间一律为北京时间字符串。 */
import { permissions as runwayPerms, type Board } from "./runway";
import type { AlertItem } from "../airport/data/mock";

export interface PermDef { code: string; name: string; group: string; desc: string; adminOnly?: boolean; implies?: string[] }
const p = (code: string, name: string, group: string, desc: string, implies?: string[], adminOnly?: boolean): PermDef => ({ code, name, group, desc, implies, adminOnly });
const RW_DESC: Record<string, string> = { apply: "移动端申请办理", direct: "跳过预申请直接申请；需单独授予，管理员也不默认拥有" };

export const PERMISSIONS: PermDef[] = [
  ...Object.entries(runwayPerms).map(([k, name]) => p(`runway-${k}`, name, "跑道业务", RW_DESC[k] ?? name)),
  p("monitor-viewer", "监测预警中心", "监测与告警", "查看数据大屏"),
  p("alarm-viewer", "告警查询", "监测与告警", "查看告警列表与详情"),
  p("security-operator", "告警处置", "监测与告警", "确认、处置与标记误报；大屏准入处置", ["alarm-viewer"]),
  p("plan-viewer", "方案查询", "设备与准入", "查看授权方案"),
  p("plan-edit", "方案编制", "设备与准入", "新增、编辑、保存草稿", ["plan-viewer"]),
  p("plan-publish", "方案发布", "设备与准入", "发布生成版本", ["plan-viewer"]),
  p("plan-change", "方案变更", "设备与准入", "启用、停用、删除", ["plan-viewer"]),
  p("badge-viewer", "工牌查询", "设备与准入", "查看工牌"),
  p("badge-edit", "工牌维护", "设备与准入", "新增、编辑、删除、启停、绑定", ["badge-viewer"]),
  p("badge-grant-plan", "工牌方案授权", "设备与准入", "按已发布方案授权与撤销", ["badge-viewer"]),
  p("badge-grant-temp", "工牌临时授权", "设备与准入", "5–60 分钟临时授权与撤销", ["badge-viewer"]),
  p("terminal-viewer", "车载终端查询", "设备与准入", "查看车载终端"),
  p("terminal-edit", "车载终端维护", "设备与准入", "新增、编辑、删除、启停、绑定", ["terminal-viewer"]),
  p("terminal-grant-plan", "终端方案授权", "设备与准入", "按已发布方案授权与撤销", ["terminal-viewer"]),
  p("terminal-grant-temp", "终端临时授权", "设备与准入", "临时授权与撤销", ["terminal-viewer"]),
  p("vehicle-viewer", "车辆查询", "车辆与组织", "查看车辆档案"),
  p("vehicle-edit", "车辆维护", "车辆与组织", "新增、编辑、删除车辆", ["vehicle-viewer"]),
  p("vehicle-review", "车辆准入复核", "车辆与组织", "档案变更后的权限复核", ["vehicle-viewer"]),
  p("person-viewer", "人员查询", "车辆与组织", "查看人员档案"),
  p("person-edit", "人员维护", "车辆与组织", "新增、编辑、离职、复职、删除", ["person-viewer"]),
  p("department-viewer", "部门查询", "车辆与组织", "查看组织架构"),
  p("department-edit", "部门维护", "车辆与组织", "维护组织架构", ["department-viewer"]),
  p("holiday-view", "年度日历查看", "系统管理", "查看节假日配置与版本"),
  p("holiday-edit", "年度日历维护", "系统管理", "草稿、特殊日期、导入导出", ["holiday-view"]),
  p("holiday-publish", "年度日历发布", "系统管理", "发布版本并做授权影响分析", ["holiday-view"], true),
  p("user-viewer", "用户查询", "系统管理", "查看账号"),
  p("role-viewer", "角色查询", "系统管理", "查看角色"),
  p("permission-viewer", "权限查询", "系统管理", "查看权限目录"),
  p("system-log-viewer", "系统日志查询", "系统管理", "操作与登录日志"),
  p("user-manage", "用户维护", "系统管理", "账号新增、重置、启停、删除", ["user-viewer"], true),
  p("role-manage", "角色维护", "系统管理", "角色新增、启停、删除", ["role-viewer"], true),
  p("permission-assign", "权限分配", "系统管理", "按角色分配功能权限", ["permission-viewer"], true),
];

export interface Role { code: string; name: string; note: string; rights: string[]; preset: boolean; enabled: boolean; order: number }
const viewAll = PERMISSIONS.filter((x) => x.code.endsWith("-viewer")).map((x) => x.code);
const r = (order: number, code: string, name: string, note: string, rights: string[]): Role => ({ code, name, note, rights, order, preset: true, enabled: true });
export const PRESET_ROLES: Role[] = [
  r(1, "admin", "系统管理员", "管理平台各业务及系统配置", PERMISSIONS.filter((x) => x.code !== "runway-direct").map((x) => x.code)),
  r(2, "runway-applicant", "跑道申请人员", "本人进出业务", ["runway-apply", "runway-view", "runway-status", "runway-track"]),
  r(3, "patroller", "场务巡检人员", "巡检及关联进出", ["runway-patrol", "runway-apply", "runway-inspections", "runway-view", "runway-status", "runway-track"]),
  r(4, "tower", "塔台审批人员", "跑道业务审批与查询", ["runway-pre", "runway-entry", "runway-exit", "runway-view", "runway-inspections", "runway-all", "runway-status", "runway-track", "monitor-viewer", "alarm-viewer"]),
  r(5, "runway-viewer", "跑道业务查看人员", "只读查询", ["runway-view", "runway-inspections", "runway-all", "runway-status"]),
  r(6, "monitor", "监测查看人员", "查看监测预警中心", ["monitor-viewer", "runway-status"]),
  r(7, "operator", "告警处置人员", "处理告警和准入业务", ["monitor-viewer", "security-operator", "alarm-viewer", "badge-viewer", "terminal-viewer", "badge-grant-temp", "terminal-grant-temp", "plan-viewer", "runway-status"]),
  r(8, "device-admin", "设备管理人员", "维护工牌与车载终端", ["badge-viewer", "badge-edit", "terminal-viewer", "terminal-edit"]),
  r(9, "access-admin", "准入授权人员", "办理工牌与终端准入", ["badge-viewer", "terminal-viewer", "plan-viewer", "badge-grant-plan", "badge-grant-temp", "terminal-grant-plan", "terminal-grant-temp"]),
  r(10, "person-admin", "人员管理人员", "维护人员档案", ["person-viewer", "person-edit", "department-viewer"]),
  r(11, "dept-admin", "部门管理人员", "维护组织架构", ["department-viewer", "department-edit"]),
  r(12, "vehicle-admin", "车辆管理人员", "维护车辆档案", ["vehicle-viewer", "vehicle-edit", "department-viewer"]),
  r(13, "vehicle-reviewer", "车辆准入复核人员", "复核车辆准入权限", ["vehicle-viewer", "vehicle-review"]),
  r(14, "auditor", "审计查看人员", "查询组织、设备、车辆及告警", [...viewAll, "system-log-viewer"]),
];

export interface Person { id: string; name: string; empNo: string; phone: string; dept: string; position: string; status: "在职" | "离职"; note: string; created: string; badge?: string }
export interface Device {
  no: string; name: string; model: string; imei: string; iccid: string; vendor: string; note: string;
  enabled: boolean; online: boolean; battery?: number; locating?: boolean; lastOnline: string;
  /** 工牌：人员 id；终端：车辆 id */
  bind: string | null; boundAt?: string; tempName?: string; created: string; createdBy: string;
}
export interface Vehicle { id: string; callSign: string; type: "场务" | "灯光" | "消防" | "临时"; dept: string; plate: string; brand: string; model: string; color: string; reviewPending: boolean; created: string }
export interface Review { id: string; vehicleId: string; at: string; change: string; terminal: string; affected: number; status: "待复核" | "已复核"; result?: string; by?: string; reviewedAt?: string; note?: string; revoked?: number }
export interface Grant {
  id: string; kind: "badge" | "terminal"; no: string; mode: "方案授权" | "临时授权"; planCode?: string; planVersion?: number; areas: string;
  start: string; end: string; by: string; at: string; revokedAt?: string; revokeReason?: string; sync: "已同步" | "同步失败";
}
export interface Binding { id: string; kind: "badge" | "terminal"; no: string; target: string; action: "绑定" | "解绑"; at: string; by: string }
export interface SpaceRule { type: "已有禁区" | "自定义禁区" | "规定路径"; name: string; risk: "一般" | "严重"; deviation: number; confirmSec: number; note: string; points: [number, number][] }
export interface Plan {
  code: string; name: string; category: "人员" | "车辆" | "通用"; timeType: "指定日期时段" | "长期时段";
  dateFrom: string; dateTo: string; dailyStart: string; dailyEnd: string; allDay: boolean; purpose: string; note: string;
  rules: SpaceRule[]; state: "草稿" | "已发布" | "停用"; version: number; created: string; updated: string;
}
export interface User { account: string; name: string; type: "人员关联" | "系统用户"; personId: string | null; phone: string; otpPhone: string; roles: string[]; extra: string[]; enabled: boolean; note: string; lastLogin: string; created: string }
export interface Dept { code: string; name: string; parent: string; kind: "部门" | "组织分组"; leader: string; phone: string; order: number; enabled: boolean; note: string }
export interface Log { id: string; time: string; module: string; action: string; user: string; object: string; result: "成功" | "失败"; note: string }
export interface LoginLog { id: string; time: string; account: string; name: string; method: string; ip: string; client: string; result: "成功" | "失败"; note: string; ended: string }
export interface Holiday { id: string; name: string; year: number; type: "国家节假日" | "调休补班" | "机场自定义"; from: string; to: string; source: "正式放假通知" | "机场内部安排" | "历史迁移"; state: "草稿" | "已发布"; basis: string; note: string; by: string; at: string }
export interface HolidayVersion { id: string; year: number; version: number; state: string; by: string; at: string; note: string; items: Holiday[] }

export interface Data {
  alerts: AlertItem[]; persons: Person[]; badges: Device[]; terminals: Device[]; vehicles: Vehicle[]; reviews: Review[];
  grants: Grant[]; bindings: Binding[]; plans: Plan[]; users: User[]; roles: Role[]; depts: Dept[];
  logs: Log[]; loginLogs: LoginLog[]; holidays: Holiday[]; holidayVersions: HolidayVersion[];
}
export interface Me { account: string; name: string; rights: string[]; admin: boolean; personId: string | null; roles: string[]; phone: string }
export interface Snapshot { rev: number; now: string; me: Me; data: Data; board: Board }

/* ---------------- 派生口径（不单独存储，避免状态分裂） ---------------- */
export const grantState = (g: Grant, now: string): "有效" | "未生效" | "已结束" | "已撤销" =>
  g.revokedAt ? "已撤销" : now < g.start ? "未生效" : now >= g.end ? "已结束" : "有效";
export const liveGrants = (grants: Grant[], kind: Grant["kind"], no: string, now: string) =>
  grants.filter((g) => g.kind === kind && g.no === no && !g.revokedAt && now < g.end);
export function access(d: Device, kind: Grant["kind"], grants: Grant[], now: string) {
  const live = liveGrants(grants, kind, d.no, now);
  const cur = live.find((g) => now >= g.start) ?? live[0];
  const authState = !cur ? (grants.some((g) => g.kind === kind && g.no === d.no) ? "已结束" : "未授权") : grantState(cur, now);
  const status: "已准入" | "未准入" | "无法判定" =
    cur?.sync === "同步失败" ? "无法判定" : d.enabled && d.bind && cur && authState === "有效" ? "已准入" : "未准入";
  return { cur, authState, status };
}

/** 告警处理状态（业务口径三态），由处置流程状态派生 */
export const dealState = (a: AlertItem): "未处置" | "已处置" | "误报" => (a.status === "误报" ? "误报" : a.status === "已关闭" ? "已处置" : "未处置");
export const alertLevel = (a: AlertItem): "严重" | "一般" => (a.risk === "high" ? "严重" : "一般");
export const ALERT_CLASSES = ["人员侵入", "车辆侵入", "鸟群侵入", "无人机侵入", "其他异常"] as const;
export const alertClass = (a: AlertItem): (typeof ALERT_CLASSES)[number] =>
  a.type === "person" ? "人员侵入" : a.type === "vehicle" ? "车辆侵入" : a.type === "bird" ? "鸟群侵入" : a.type === "drone" ? "无人机侵入" : "其他异常";
export const FALSE_REASONS = ["目标识别错误", "定位数据异常", "监测设备异常", "区域判定异常", "重复告警", "其他"];
export const RULES = ["未授权进入管制区", "已有禁区侵入", "自定义禁区侵入", "路径偏离", "定位异常"];
