import {
  BadgeCheck, ClipboardCheck, KeyRound, LayoutGrid, Network, Plane, RadioTower,
  ScrollText, ShieldAlert, ShieldCheck, Truck, UserCog, Users, ContactRound, type LucideIcon,
} from 'lucide-react';
import type { RouteKey } from './data/types';

export interface NavItem { key: RouteKey; label: string; icon: LucideIcon; section: string }
export const NAV_SECTIONS: { label: string; keys: RouteKey[] }[] = [
  { label: '运行监测', keys: ['dashboard', 'runway-access', 'inspections', 'alerts'] },
  { label: '资源台账', keys: ['personnel', 'badges', 'vehicles', 'terminals'] },
  { label: '授权管控', keys: ['authorizations'] },
  { label: '系统管理', keys: ['sys-users', 'sys-departments', 'sys-roles', 'sys-permissions', 'sys-logs'] },
];
const ITEMS: Omit<NavItem, 'section'>[] = [
  { key: 'dashboard', label: '首页', icon: LayoutGrid },
  { key: 'runway-access', label: '跑道进出管理', icon: Plane },
  { key: 'inspections', label: '场务巡检管理', icon: ClipboardCheck },
  { key: 'alerts', label: '告警管理', icon: ShieldAlert },
  { key: 'personnel', label: '人员管理', icon: Users },
  { key: 'badges', label: '工牌管理', icon: ContactRound },
  { key: 'vehicles', label: '车辆管理', icon: Truck },
  { key: 'terminals', label: '车载终端管理', icon: RadioTower },
  { key: 'authorizations', label: '授权方案管理', icon: ShieldCheck },
  { key: 'sys-users', label: '用户管理', icon: UserCog },
  { key: 'sys-departments', label: '部门管理', icon: Network },
  { key: 'sys-roles', label: '角色管理', icon: BadgeCheck },
  { key: 'sys-permissions', label: '权限管理', icon: KeyRound },
  { key: 'sys-logs', label: '系统日志', icon: ScrollText },
];
export const NAV: NavItem[] = ITEMS.map((i) => ({
  ...i, section: NAV_SECTIONS.find((s) => s.keys.includes(i.key))!.label,
}));
export const navOf = (k: RouteKey) => NAV.find((n) => n.key === k)!;
