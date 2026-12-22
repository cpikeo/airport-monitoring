import { AppIconName } from '../design-system/icons';
import { PageRouteKey } from '../types/domain';

export interface NavItemConfig {
  key: PageRouteKey;
  label: string;
  subtitle?: string;
  icon: AppIconName;
  group: 'core' | 'system';
  permissionCode: string;
}

export const CORE_NAV_ITEMS: NavItemConfig[] = [
  {
    key: 'dashboard',
    label: '首页',
    subtitle: '安全运行总览',
    icon: 'dashboard',
    group: 'core',
    permissionCode: 'menu:dashboard',
  },
  {
    key: 'runway-access',
    label: '跑道进出管理',
    icon: 'runwayPlane',
    group: 'core',
    permissionCode: 'menu:runway-access',
  },
  {
    key: 'inspections',
    label: '场务巡检管理',
    icon: 'inspection',
    group: 'core',
    permissionCode: 'menu:inspections',
  },
  {
    key: 'alerts',
    label: '告警管理',
    icon: 'alerts',
    group: 'core',
    permissionCode: 'menu:alerts',
  },
  {
    key: 'badges',
    label: '工牌管理',
    icon: 'badgeContact',
    group: 'core',
    permissionCode: 'menu:badges',
  },
  {
    key: 'terminals',
    label: '车载终端管理',
    icon: 'terminalTower',
    group: 'core',
    permissionCode: 'menu:terminals',
  },
  {
    key: 'vehicles',
    label: '车辆管理',
    icon: 'vehicle',
    group: 'core',
    permissionCode: 'menu:vehicles',
  },
  {
    key: 'personnel',
    label: '人员管理',
    icon: 'personnel',
    group: 'core',
    permissionCode: 'menu:personnel',
  },
  {
    key: 'authorizations',
    label: '授权方案管理',
    icon: 'authShield',
    group: 'core',
    permissionCode: 'menu:authorizations',
  },
];

export const SYSTEM_NAV_ITEMS: NavItemConfig[] = [
  {
    key: 'sys-users',
    label: '用户管理',
    icon: 'user',
    group: 'system',
    permissionCode: 'menu:sys-users',
  },
  {
    key: 'sys-departments',
    label: '部门管理',
    icon: 'department',
    group: 'system',
    permissionCode: 'menu:sys-departments',
  },
  {
    key: 'sys-roles',
    label: '角色管理',
    icon: 'role',
    group: 'system',
    permissionCode: 'menu:sys-roles',
  },
  {
    key: 'sys-permissions',
    label: '权限管理',
    icon: 'permissionShield',
    group: 'system',
    permissionCode: 'menu:sys-permissions',
  },
  {
    key: 'sys-logs',
    label: '系统日志',
    icon: 'logsScroll',
    group: 'system',
    permissionCode: 'menu:sys-logs',
  },
];

export const ALL_NAV_ITEMS: NavItemConfig[] = [...CORE_NAV_ITEMS, ...SYSTEM_NAV_ITEMS];

export function getNavItemByKey(key: PageRouteKey): NavItemConfig {
  return ALL_NAV_ITEMS.find((item) => item.key === key) || CORE_NAV_ITEMS[0];
}
