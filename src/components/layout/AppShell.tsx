import React, { useEffect, useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import { AppIcon } from '../../design-system/icons';
import { CORE_NAV_ITEMS, getNavItemByKey, SYSTEM_NAV_ITEMS } from '../../routes/navigation';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../common/ToastProvider';
import { StatusTag, mapStatusToTone } from '../common/StatusTag';
import { PageRouteKey } from '../../types/domain';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    state,
    metrics,
    currentUser,
    hasPermission,
    activeRoute,
    setActiveRoute,
    jumpToAlert,
    switchDemoUser,
    resetDemoState,
    getZoneName,
  } = useAirportStore();
  const { notify } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [systemGroupOpen, setSystemGroupOpen] = useState(true);
  const [clockText, setClockText] = useState('2026-12-18 14:32:18');

  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      setClockText(
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentNav = getNavItemByKey(activeRoute);
  const isSystemPage = currentNav.group === 'system';

  const activeAlerts = state.alerts.filter((a) => a.status === '待确认' || a.status === '处理中');

  const handleNavClick = (key: PageRouteKey) => {
    setActiveRoute(key);
    setMobileMenuOpen(false);
  };

  const currentRoleNames = currentUser.roleIds
    .map((id) => state.roles.find((r) => r.id === id)?.name)
    .filter(Boolean)
    .join(' · ');

  const renderSidebarContent = (isMobile = false) => {
    const isNarrow = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full bg-[#243B5A] text-white select-none">
        {/* Brand Lockup */}
        <div className="h-[64px] px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-white/12 border border-white/15 flex items-center justify-center shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M3 14.5L20.5 6.5L13.5 18.5L11 13.5L3 14.5Z"
                  stroke="#FFFFFF"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <path d="M11 13.5L16.5 9.5" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
            {!isNarrow ? (
              <div className="min-w-0">
                <div className="text-[15px] font-semibold tracking-tight text-white leading-tight truncate">
                  保山机场
                </div>
                <div className="text-[11px] text-white/65 tracking-wide leading-tight truncate">
                  Baoshan Airport
                </div>
              </div>
            ) : null}
          </div>
          {!isMobile ? (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
              className="hidden lg:flex items-center justify-center w-6 h-6 rounded-[5px] text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <AppIcon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="关闭导航菜单"
              className="p-1 rounded text-white/75 hover:bg-white/10"
            >
              <AppIcon name="close" size={18} />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="主导航" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          {CORE_NAV_ITEMS.map((item) => {
            const active = activeRoute === item.key;
            const allowed = hasPermission(item.permissionCode);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                title={isNarrow ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[7px] text-[13px] transition-colors duration-150 ${
                  active
                    ? 'bg-[#3867C9] text-white font-semibold shadow-xs'
                    : allowed
                      ? 'text-white/80 hover:bg-white/8 hover:text-white font-medium'
                      : 'text-white/40 hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AppIcon name={item.icon} size={18} />
                  {!isNarrow ? (
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  ) : null}
                </span>
                {!isNarrow && item.key === 'alerts' && metrics.activeAlertsCount > 0 ? (
                  <span
                    aria-label={`当前待处理告警 ${metrics.activeAlertsCount} 条`}
                    className="min-w-[20px] h-[18px] px-1.5 rounded-full bg-[#D14B4B] text-white text-[11px] font-mono-data font-semibold flex items-center justify-center"
                  >
                    {metrics.activeAlertsCount}
                  </span>
                ) : null}
              </button>
            );
          })}

          {/* System Management Collapsible Group */}
          <div className="pt-2 mt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                if (isNarrow) {
                  setCollapsed(false);
                  setSystemGroupOpen(true);
                } else {
                  setSystemGroupOpen((o) => !o);
                }
              }}
              aria-expanded={systemGroupOpen}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[7px] text-[13px] font-medium transition-colors ${
                isSystemPage ? 'text-white bg-white/8' : 'text-white/75 hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <AppIcon name="systemGroup" size={18} />
                {!isNarrow ? <span className="truncate whitespace-nowrap">系统管理</span> : null}
              </span>
              {!isNarrow ? (
                <AppIcon
                  name={systemGroupOpen ? 'chevronDown' : 'chevronRight'}
                  size={14}
                  className="text-white/60"
                />
              ) : null}
            </button>

            {systemGroupOpen && !isNarrow ? (
              <div className="mt-1 space-y-0.5 pl-3">
                {SYSTEM_NAV_ITEMS.map((sub) => {
                  const active = activeRoute === sub.key;
                  const allowed = hasPermission(sub.permissionCode);
                  return (
                    <button
                      key={sub.key}
                      type="button"
                      onClick={() => handleNavClick(sub.key)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[7px] text-[13px] transition-colors ${
                        active
                          ? 'bg-[#3867C9] text-white font-semibold'
                          : allowed
                            ? 'text-white/75 hover:bg-white/8 hover:text-white'
                            : 'text-white/40 hover:bg-white/5'
                      }`}
                    >
                      <AppIcon name={sub.icon} size={16} />
                      <span className="truncate whitespace-nowrap">{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </nav>

        {/* Quiet Sidebar Footer Anchor */}
        {!isNarrow ? (
          <div className="px-4 py-3 border-t border-white/10 bg-[#1B2E48]/70 text-[11px] text-white/70 space-y-0.5">
            <div className="font-medium text-white/90">保山机场 5G-A 防侵入平台</div>
            <div className="text-white/55">运行安全监测系统</div>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6F8] text-[#202938]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 border-r border-[#1B2E48] ${
          collapsed ? 'w-[68px]' : 'w-[228px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[240px] h-full shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Single-Row Top Bar */}
        <header className="sticky top-0 z-30 h-[52px] bg-white border-b border-[#E6EAF0] overflow-hidden shrink-0">
          <img
            src="/src/assets/images/yunnan_mountain_horizon_1797583066563.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-35 pointer-events-none select-none"
          />
          <div className="relative z-10 h-full px-4 sm:px-6 flex items-center justify-between gap-4 bg-gradient-to-r from-white/85 via-white/65 to-white/90">
            {/* Left: Mobile Menu + Single-Line Section Context (No Title Duplication) */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="打开导航菜单"
                className="lg:hidden p-1.5 rounded-[6px] border border-[#E6EAF0] bg-white text-[#202938]"
              >
                <AppIcon name="menu" size={18} />
              </button>
              <div className="flex items-center gap-1.5 text-[12px] text-[#667085] whitespace-nowrap truncate">
                <span className="font-medium text-[#475467]">运行安全工作台</span>
                <AppIcon name="chevronRight" size={14} className="text-[#98A2B3]" />
                <span>{isSystemPage ? '系统管理' : currentNav.key === 'dashboard' ? '态势监控' : '飞行区业务'}</span>
              </div>
            </div>

            {/* Right: System Posture + Clock + Global Alerts + User Account */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden xl:flex items-center gap-2 pr-2.5 border-r border-[#E6EAF0]">
                <StatusTag
                  label={metrics.safetyPosture}
                  tone={mapStatusToTone(metrics.safetyPosture)}
                />
                <span className="font-mono-data text-[12px] text-[#667085]">{clockText}</span>
              </div>

              {/* Global Alerts Popover */}
              <Popover.Root>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    aria-label={`全局告警入口，当前 ${activeAlerts.length} 条未闭环告警`}
                    className="relative h-9 px-2.5 rounded-[7px] border border-[#E6EAF0] bg-white hover:bg-[#F8FAFC] text-[#202938] flex items-center gap-1.5 transition-colors"
                  >
                    <AppIcon name="bell" size={16} className="text-[#243B5A]" />
                    <span className="hidden sm:inline text-[12px] font-medium">实时告警</span>
                    {activeAlerts.length > 0 ? (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#D14B4B] text-white text-[11px] font-mono-data font-semibold flex items-center justify-center">
                        {activeAlerts.length}
                      </span>
                    ) : null}
                  </button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    align="end"
                    sideOffset={8}
                    className="z-50 w-[360px] max-w-[92vw] rounded-[10px] border border-[#E6EAF0] bg-white shadow-[0_8px_24px_-4px_rgba(16,24,40,0.14)] overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-[#EDF0F4] flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-[#202938]">
                        待处置告警 ({activeAlerts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveRoute('alerts')}
                        className="text-[12px] font-medium text-[#3867C9] hover:underline"
                      >
                        进入告警中心
                      </button>
                    </div>
                    <div className="max-h-[300px] overflow-y-auto divide-y divide-[#EDF0F4]">
                      {activeAlerts.length === 0 ? (
                        <div className="p-6 text-center text-[13px] text-[#667085]">
                          当前无待处置告警
                        </div>
                      ) : (
                        activeAlerts.map((alert) => (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={() => jumpToAlert(alert.id)}
                            className="w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition-colors flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <StatusTag
                                  label={alert.severity}
                                  tone={mapStatusToTone(alert.severity)}
                                />
                                <span className="text-[13px] font-medium text-[#202938] truncate">
                                  {alert.title}
                                </span>
                              </div>
                              <p className="mt-1 text-[12px] text-[#667085] truncate">
                                {getZoneName(alert.zoneId)} · {alert.triggeredAt}
                              </p>
                            </div>
                            <AppIcon name="chevronRight" size={14} className="text-[#8A94A6] mt-1" />
                          </button>
                        ))
                      )}
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>

              {/* User Account & Demo Role Switcher */}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    aria-label="当前操作账号与角色切换"
                    className="h-9 pl-1.5 pr-2.5 rounded-[7px] border border-[#E6EAF0] bg-white hover:bg-[#F8FAFC] flex items-center gap-2 transition-colors"
                  >
                    <img
                      src="/src/assets/images/avatar_airport_admin_1797583069483.jpg"
                      alt={currentUser.displayName}
                      className="w-6 h-6 rounded-full object-cover border border-[#E6EAF0]"
                    />
                    <span className="hidden md:inline text-[13px] font-medium text-[#202938] max-w-[140px] truncate">
                      {currentUser.displayName}
                    </span>
                    <AppIcon name="chevronDown" size={14} className="text-[#667085]" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    className="z-50 w-[260px] rounded-[10px] border border-[#E6EAF0] bg-white p-1.5 shadow-[0_8px_24px_-4px_rgba(16,24,40,0.14)]"
                  >
                    <div className="px-2.5 py-2 border-b border-[#EDF0F4] mb-1">
                      <div className="text-[13px] font-semibold text-[#202938]">
                        {currentUser.displayName}
                      </div>
                      <div className="text-[11px] text-[#667085] mt-0.5 truncate">
                        {currentRoleNames || '未分配角色'}
                      </div>
                    </div>
                    <div className="px-2.5 py-1 text-[11px] font-medium text-[#8A94A6]">
                      切换演示操作视角（验证权限控制）
                    </div>
                    {state.users
                      .filter((u) => u.status === '启用')
                      .map((u) => {
                        const isSelected = u.id === currentUser.id;
                        return (
                          <DropdownMenu.Item
                            key={u.id}
                            onSelect={() => {
                              switchDemoUser(u.id);
                              notify({
                                title: `已切换操作账号：${u.displayName}`,
                                variant: 'info',
                              });
                            }}
                            className={`flex items-center justify-between px-2.5 py-2 rounded-[6px] text-[13px] cursor-pointer outline-none transition-colors ${
                              isSelected
                                ? 'bg-[#EEF3FC] text-[#3867C9] font-semibold'
                                : 'text-[#202938] hover:bg-[#F4F6F8]'
                            }`}
                          >
                            <span className="truncate">{u.displayName}</span>
                            {isSelected ? (
                              <AppIcon name="check" size={14} className="text-[#3867C9]" />
                            ) : null}
                          </DropdownMenu.Item>
                        );
                      })}
                    <DropdownMenu.Separator className="h-px bg-[#EDF0F4] my-1" />
                    <DropdownMenu.Item
                      onSelect={() => {
                        resetDemoState();
                        notify({ title: '已重置为初始演示数据', variant: 'success' });
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-[13px] text-[#D14B4B] hover:bg-[#FCEEEE] cursor-pointer outline-none transition-colors"
                    >
                      <AppIcon name="reset" size={14} />
                      <span>恢复初始演示数据</span>
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 flex flex-col px-4 sm:px-6 lg:px-7 py-4 w-full">{children}</main>
      </div>
    </div>
  );
};
