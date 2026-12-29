import { Building2, CalendarDays, Car, ClipboardCheck, IdCard, KeyRound, LayoutGrid, PlaneTakeoff, RadioTower, ScrollText, ShieldCheck, TriangleAlert, UserCog, UserRound, UserRoundCog } from "lucide-react";
import type { IconType } from "./components/ui";

export interface NavItem { path: string; label: string; icon: IconType; right?: string[] }
export interface NavGroup { group: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { group: "首页", items: [{ path: "/", label: "工作台首页", icon: LayoutGrid }] },
  { group: "跑道业务", items: [
    { path: "/runway", label: "跑道进出管理", icon: PlaneTakeoff, right: ["runway-view"] },
    { path: "/patrol", label: "场务巡检管理", icon: ClipboardCheck, right: ["runway-inspections"] },
  ] },
  { group: "监测告警", items: [{ path: "/alerts", label: "告警管理", icon: TriangleAlert, right: ["alarm-viewer"] }] },
  { group: "设备与准入", items: [
    { path: "/badges", label: "工牌管理", icon: IdCard, right: ["badge-viewer"] },
    { path: "/terminals", label: "车载终端管理", icon: RadioTower, right: ["terminal-viewer"] },
    { path: "/vehicles", label: "车辆管理", icon: Car, right: ["vehicle-viewer"] },
    { path: "/auth-plans", label: "授权方案管理", icon: ShieldCheck, right: ["plan-viewer"] },
  ] },
  { group: "组织人员", items: [{ path: "/personnel", label: "人员管理", icon: UserRound, right: ["person-viewer"] }] },
  { group: "系统管理", items: [
    { path: "/users", label: "用户管理", icon: UserCog, right: ["user-viewer"] },
    { path: "/departments", label: "部门管理", icon: Building2, right: ["department-viewer"] },
    { path: "/roles", label: "角色管理", icon: UserRoundCog, right: ["role-viewer"] },
    { path: "/permissions", label: "权限管理", icon: KeyRound, right: ["permission-viewer"] },
    { path: "/logs", label: "系统日志", icon: ScrollText, right: ["system-log-viewer"] },
    { path: "/holidays", label: "年度节假日", icon: CalendarDays, right: ["holiday-view"] },
  ] },
];

export function findNav(path: string) {
  for (const g of NAV) {
    const it = g.items.find((i) => i.path === path);
    if (it) return { group: g.group, item: it };
  }
  return null;
}
