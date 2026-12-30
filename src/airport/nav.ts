import { Building2, CalendarDays, Car, ClipboardCheck, IdCard, KeyRound, LayoutGrid, PlaneTakeoff, RadioTower, ScrollText, ShieldCheck, TriangleAlert, UserCog, UserRound, UserRoundCog } from "lucide-react";
import type { IconType } from "./components/ui";

export interface NavItem { path: string; label: string; icon: IconType; right?: string[]; desc: string }
export interface NavGroup { group: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { group: "首页", items: [{ path: "/", label: "工作台首页", icon: LayoutGrid, desc: "跑道锁定状态、告警处置队列与设备准入健康的综合工作概览" }] },
  { group: "跑道业务", items: [
    { path: "/runway", label: "跑道进出管理", icon: PlaneTakeoff, right: ["runway-view"], desc: "实时掌握跑道动态，保障飞行安全与运行效率" },
    { path: "/patrol", label: "场务巡检管理", icon: ClipboardCheck, right: ["runway-inspections"], desc: "跟踪场务巡检阶段、作业人员车辆与鸟情记录；审批统一在跑道进出管理办理" },
  ] },
  { group: "监测告警", items: [{ path: "/alerts", label: "告警管理", icon: TriangleAlert, right: ["alarm-viewer"], desc: "告警核实、派单处置、误报标记与轨迹回放，闭环后记录不可篡改" }] },
  { group: "设备与准入", items: [
    { path: "/badges", label: "工牌管理", icon: IdCard, right: ["badge-viewer"], desc: "人员工牌档案、绑定关系、准入授权与下发同步状态" },
    { path: "/terminals", label: "车载终端管理", icon: RadioTower, right: ["terminal-viewer"], desc: "车载定位终端档案、车辆绑定、准入授权与重试同步" },
    { path: "/vehicles", label: "车辆管理", icon: Car, right: ["vehicle-viewer"], desc: "场区车辆档案、终端绑定与信息变更后的准入权限复核" },
    { path: "/auth-plans", label: "授权方案管理", icon: ShieldCheck, right: ["plan-viewer"], desc: "编制时间与空间规则，预览发布新版本并管理方案启停" },
  ] },
  { group: "组织人员", items: [{ path: "/personnel", label: "人员管理", icon: UserRound, right: ["person-viewer"], desc: "人员档案、工牌绑定、系统账号开通及离职级联处理" }] },
  { group: "系统管理", items: [
    { path: "/users", label: "用户管理", icon: UserCog, right: ["user-viewer"], desc: "登录账号、角色分配、密码重置与在线会话控制" },
    { path: "/departments", label: "部门管理", icon: Building2, right: ["department-viewer"], desc: "维护组织树与上下级关系，查看部门关联人员、车辆与变更记录" },
    { path: "/roles", label: "角色管理", icon: UserRoundCog, right: ["role-viewer"], desc: "按业务域配置角色功能权限，确认变更影响并追踪关联账号" },
    { path: "/permissions", label: "权限管理", icon: KeyRound, right: ["permission-viewer"], desc: "查询业务权限目录、按角色分配权限并核对角色权限矩阵" },
    { path: "/logs", label: "系统日志", icon: ScrollText, right: ["system-log-viewer"], desc: "检索操作与登录审计日志，查看详情并导出筛选结果" },
    { path: "/holidays", label: "年度节假日", icon: CalendarDays, right: ["holiday-view"], desc: "维护国家节假日、调休补班与机场自定义日历，管理草稿与发布版本" },
  ] },
];

export function findNav(path: string) {
  for (const g of NAV) {
    const it = g.items.find((i) => i.path === path);
    if (it) return { group: g.group, item: it };
  }
  return null;
}
