"use client";

import {
  Building2,
  Box,
  Car,
  ClipboardCheck,
  IdCard,
  KeyRound,
  LayoutGrid,
  PlaneTakeoff,
  RadioTower,
  ScrollText,
  ShieldCheck,
  TriangleAlert,
  UserCog,
  UserRound,
  UserRoundCog,
} from "lucide-react";
import type { IconType } from "./components/ui";

export interface NavItem {
  path: string;
  label: string;
  icon: IconType;
}
export interface NavGroup {
  group: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    group: "运行监测",
    items: [
      { path: "/", label: "首页", icon: LayoutGrid },
      { path: "/runway", label: "跑道进出管理", icon: PlaneTakeoff },
      { path: "/patrol", label: "场务巡检管理", icon: ClipboardCheck },
      { path: "/alerts", label: "告警管理", icon: TriangleAlert },
      { path: "/command-center", label: "数字孪生指挥中心", icon: Box },
    ],
  },
  {
    group: "资源台账",
    items: [
      { path: "/personnel", label: "人员管理", icon: UserRound },
      { path: "/badges", label: "工牌管理", icon: IdCard },
      { path: "/vehicles", label: "车辆管理", icon: Car },
      { path: "/terminals", label: "车载终端管理", icon: RadioTower },
    ],
  },
  {
    group: "授权管控",
    items: [{ path: "/auth-plans", label: "授权方案管理", icon: ShieldCheck }],
  },
  {
    group: "系统管理",
    items: [
      { path: "/users", label: "用户管理", icon: UserCog },
      { path: "/departments", label: "部门管理", icon: Building2 },
      { path: "/roles", label: "角色管理", icon: UserRoundCog },
      { path: "/permissions", label: "权限管理", icon: KeyRound },
      { path: "/logs", label: "系统日志", icon: ScrollText },
    ],
  },
];

export function findNav(path: string) {
  for (const g of NAV) {
    const it = g.items.find((i) => i.path === path);
    if (it) return { group: g.group, item: it };
  }
  return null;
}
