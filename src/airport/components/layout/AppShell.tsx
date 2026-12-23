import React, { useEffect, useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import { AppIcon } from '../../design-system/icons';
import { DEMO_DATA_BADGE_TEXT } from '../../design-system/tokens';
import { CORE_NAV_ITEMS, getNavItemByKey, NavItemConfig, SYSTEM_NAV_ITEMS } from '../../routes/navigation';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../common/ToastProvider';
import { StatusTag, mapStatusToTone } from '../common/StatusTag';
import { AppTooltip } from '../common/Tooltip';
import { Breadcrumb, BreadcrumbItem } from '../common/Breadcrumb';
import { PageRouteKey } from '../../types/domain';
import { isAlertClosed } from '../../services/alertRules';

interface AppShellProps {
  children: React.ReactNode;
}

/**
 * 导航按“业务任务”而非“功能清单”分组：
 * 运行监测（实时处置）→ 资源台账（人、车、设备）→ 授权管控（规则）→ 系统管理（治理）
 */
const NAV_SECTIONS: { label: string; keys: PageRouteKey[] }[] = [
  { label: '运行监测', keys: ['dashboard', 'runway-access', 'inspections', 'alerts'] },
  { label: '资源台账', keys: ['personnel', 'badges', 'vehicles', 'terminals'] },
  { label: '授权管控', keys: ['authorizations'] },
];

const SECTION_LABEL_BY_KEY: Partial<Record<PageRouteKey, string>> = {};
NAV_SECTIONS.forEach((s) => s.keys.forEach((k) => (SECTION_LABEL_BY_KEY[k] = s.label)));

const BrandMark: React.FC = () => (
  <div className="w-9 h-9 rounded-[6px] bg-[#F4F6FA] flex items-center justify-center shrink-0">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {/* 跑道入口标志（threshold bars）+ 中线：机场运行安全的最小化图形 */}
      <path
        d="M5 3.5v7M8 3.5v7M11 3.5v7M14 3.5v7M17 3.5v7M20 3.5v7"
        stroke="#0F2A47"
        strokeWidth="1.6"
        strokeLinecap="round"
        transform="translate(-1.5 0)"
      />
      <path d="M12 14v2.5M12 19v2" stroke="#1A5FD0" strokeWidth="2" strokeLinecap="round" />
    </svg>
  </div>
);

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
    syncStatus,
    lastSyncedAt,
    getZoneName,
  } = useAirportStore();
  const { notify } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [systemGroupOpen, setSystemGroupOpen] = useState(true);
  const [clockText, setClockText] = useState('');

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

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const currentNav = getNavItemByKey(activeRoute);
  const isSystemPage = currentNav.group === 'system';
  const sectionLabel = isSystemPage ? '系统管理' : SECTION_LABEL_BY_KEY[currentNav.key] ?? '运行监测';

  const breadcrumbItems: BreadcrumbItem[] =
    currentNav.key === 'dashboard'
      ? [{ label: '首页', home: true, onClick: () => setActiveRoute('dashboard') }, { label: '安全运行总览' }]
      : [
          { label: '首页', home: true, onClick: () => setActiveRoute('dashboard') },
          ...(isSystemPage ? [{ label: sectionLabel }] : []),
          { label: currentNav.label },
        ];

  const activeAlerts = state.alerts.filter((a) => !isAlertClosed(a.status));

  const handleNavClick = (key: PageRouteKey) => {
    setActiveRoute(key);
    setMobileMenuOpen(false);
  };

  const currentRoleNames = currentUser.roleIds
    .map((id) => state.roles.find((r) => r.id === id)?.name)
    .filter(Boolean)
    .join(' · ');

  const renderNavButton = (item: NavItemConfig, isNarrow: boolean) => {
    const active = activeRoute === item.key;
    const allowed = hasPermission(item.permissionCode);
    const showAlertBadge = !isNarrow && item.key === 'alerts' && metrics.activeAlertsCount > 0;
    const button = (
      <button
        key={item.key}
        type="button"
        onClick={() => handleNavClick(item.key)}
        aria-current={active ? 'page' : undefined}
        aria-label={isNarrow ? item.label : undefined}
        className={`relative w-full flex items-center gap-2.5 rounded-[6px] text-[13px] transition-colors duration-150 h-[34px] outline-offset-[-2px] focus-visible:outline-[#7FA6EC] ${
          isNarrow ? 'justify-center px-0' : 'justify-between px-3'
        } ${
          active
            ? 'bg-white/[0.11] text-white font-semibold'
            : allowed
              ? 'text-white/70 hover:bg-white/[0.06] hover:text-white font-medium'
              : 'text-white/35 hover:bg-white/[0.04] font-medium'
        }`}
      >
        {active ? (
          <span
            aria-hidden="true"
            className="absolute -left-2.5 top-1/2 -translate-y-1/2 h-[18px] w-[3px] rounded-r bg-[#7FA6EC]"
          />
        ) : null}
        <span className="flex items-center gap-2.5 min-w-0">
          <AppIcon name={item.icon} size={18} className={active ? 'text-[#A9C3F2]' : undefined} />
          {!isNarrow ? <span className="truncate whitespace-nowrap">{item.label}</span> : null}
        </span>
        {!allowed && !isNarrow ? (
          <AppIcon name="permissionLock" size={14} className="text-white/35 shrink-0" />
        ) : null}
        {showAlertBadge ? (
          <span
            aria-label={`当前待处理告警 ${metrics.activeAlertsCount} 条`}
            className="min-w-[20px] h-[18px] px-1.5 rounded-full bg-[#C13A3A] text-white text-[11px] font-mono-data font-semibold flex items-center justify-center"
          >
            {metrics.activeAlertsCount}
          </span>
        ) : null}
        {isNarrow && item.key === 'alerts' && metrics.activeAlertsCount > 0 ? (
          <span className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-[#C13A3A] ring-2 ring-[#0F2A47]" />
        ) : null}
      </button>
    );
    return isNarrow ? (
      <AppTooltip key={item.key} content={item.label} side="right" wrapperClassName="flex w-full">
        {button}
      </AppTooltip>
    ) : (
      button
    );
  };

  const renderSidebarContent = (isMobile = false) => {
    const isNarrow = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full bg-[#0F2A47] text-white select-none">
        {/* Brand lockup */}
        <div className={`h-[48px] flex items-center justify-between border-b border-white/[0.08] shrink-0 ${isNarrow ? 'px-3' : 'px-4'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark />
            {!isNarrow ? (
              <div className="min-w-0">
                <div className="text-[15px] font-semibold tracking-[0.04em] text-white leading-tight truncate">
                  保山机场
                </div>
                <div className="text-[10.5px] text-white/55 tracking-[0.1em] leading-tight truncate mt-0.5">
                  5G-A 防侵入监测
                </div>
              </div>
            ) : null}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="关闭导航菜单"
              className="p-1 rounded text-white/75 hover:bg-white/10"
            >
              <AppIcon name="close" size={18} />
            </button>
          ) : null}
        </div>

        {/* Navigation */}
        <nav aria-label="主导航" className="flex-1 min-h-0 overflow-y-auto scroll-on-dark px-2.5 pt-3 pb-3">
          {NAV_SECTIONS.map((section, idx) => (
            <div key={section.label} className={idx === 0 ? '' : 'mt-4'}>
              {!isNarrow ? (
                <div className="px-3 mb-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-white/40">
                  {section.label}
                </div>
              ) : idx > 0 ? (
                <div className="mx-3 mb-2 h-px bg-white/10" />
              ) : null}
              <div className="space-y-0.5">
                {section.keys.map((key) => {
                  const item = CORE_NAV_ITEMS.find((n) => n.key === key);
                  return item ? renderNavButton(item, isNarrow) : null;
                })}
              </div>
            </div>
          ))}

          {/* System group */}
          <div className="mt-4">
            {isNarrow ? (
              <div className="mx-3 mb-2 h-px bg-white/10" />
            ) : (
              <button
                type="button"
                onClick={() => setSystemGroupOpen((o) => !o)}
                aria-expanded={systemGroupOpen}
                className="w-full flex items-center justify-between px-3 mb-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-white/40 hover:text-white/70 transition-colors"
              >
                <span>系统管理</span>
                <AppIcon name={systemGroupOpen ? 'chevronDown' : 'chevronRight'} size={14} />
              </button>
            )}
            {systemGroupOpen || isNarrow ? (
              <div className="space-y-0.5">{SYSTEM_NAV_ITEMS.map((sub) => renderNavButton(sub, isNarrow))}</div>
            ) : null}
          </div>
        </nav>

        {/* Footer: honest environment disclosure + collapse control */}
        <div className="shrink-0 border-t border-white/[0.08] px-3 py-2.5">
          {isNarrow ? (
            <div className="flex flex-col items-center gap-2">
              <AppTooltip content="演示环境：数据由模拟适配器生成" side="right" wrapperClassName="flex">
                <span className="flex h-5 w-5 items-center justify-center" tabIndex={0}>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E8C37A]" />
                </span>
              </AppTooltip>
              <AppTooltip content="展开侧边栏" side="right" wrapperClassName="flex">
                <button type="button" onClick={() => setCollapsed(false)} aria-label="展开侧边栏" className="flex h-7 w-7 items-center justify-center rounded-[6px] text-white/60 hover:bg-white/10 hover:text-white">
                  <AppIcon name="chevronRight" size={16} />
                </button>
              </AppTooltip>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 px-1 text-[11px] leading-[1.5]">
                <div className="flex items-center gap-1.5 font-medium text-[#E8C37A]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E8C37A]" />
                  演示环境
                </div>
                <div className="mt-0.5 text-white/45">数据由模拟适配器生成，未接入真实设备与 GIS。</div>
              </div>
              {!isMobile ? (
                <AppTooltip content="收起侧边栏" side="right" wrapperClassName="flex shrink-0">
                  <button type="button" onClick={() => setCollapsed(true)} aria-label="收起侧边栏" className="flex h-7 w-7 items-center justify-center rounded-[6px] text-white/60 hover:bg-white/10 hover:text-white">
                    <AppIcon name="chevronLeft" size={16} />
                  </button>
                </AppTooltip>
              ) : null}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen flex overflow-hidden bg-[#F4F6FA] text-[#141F33]">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-full transition-[width] duration-200 ${
          collapsed ? 'w-[60px]' : 'w-[216px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#0A1626]/50 anim-fade" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-[260px] h-full shadow-xl">{renderSidebarContent(true)}</aside>
        </div>
      ) : null}

      {/* Workspace */}
      <div className="flex-1 min-w-0 h-full flex flex-col">
        <header className="relative z-30 h-[50px] bg-white border-b border-[#E3E8F0] shrink-0">
          <div className="page-gutter mx-auto flex h-full w-full max-w-[2400px] items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="打开导航菜单"
                className="lg:hidden flex h-8 w-8 items-center justify-center rounded-[6px] text-[#5A6578] hover:bg-[#F4F6FA] hover:text-[#141F33] transition-colors"
              >
                <AppIcon name="menu" size={18} />
              </button>
              <Breadcrumb items={breadcrumbItems} />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* 运行态势条：环境披露 · 安全态势 · 时钟 —— 统一为一条无边框的状态带 */}
              <div className="hidden md:flex items-center h-8 text-[12px] text-[#5A6578] mr-1">
                <AppTooltip content="平台所有业务数据、设备状态与定位均来自本地模拟适配器，仅用于功能与流程演示。">
                  <span tabIndex={0} className="inline-flex items-center gap-1.5 px-3 font-medium text-[#8E5B0B] rounded-[5px] hover:bg-[#FAF1DF]/70 transition-colors h-7">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B97A16]" />
                    <span className="hidden xl:inline">{DEMO_DATA_BADGE_TEXT}</span>
                    <span className="xl:hidden">演示数据</span>
                  </span>
                </AppTooltip>
                <span className="h-4 w-px bg-[#E3E8F0] max-xl:hidden" aria-hidden="true" />
                <AppTooltip content={syncStatus === 'offline' ? '网络不可用：本地变更将在恢复后自动补发' : `数据来源：平台数据库 · 最近同步 ${lastSyncedAt}`}>
                  <span
                    tabIndex={0}
                    role="status"
                    className={`inline-flex items-center gap-1.5 px-3 h-7 rounded-[5px] font-medium max-xl:hidden ${
                      syncStatus === 'offline' || syncStatus === 'error' ? 'text-[#C13A3A]' : 'text-[#5A6578]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        syncStatus === 'saving' ? 'bg-[#1A5FD0]' : syncStatus === 'idle' ? 'bg-[#1D7A5C]' : 'bg-[#C13A3A]'
                      }`}
                    />
                    <span className="hidden xl:inline">
                      {syncStatus === 'saving' ? '保存中' : syncStatus === 'offline' ? '离线·待同步' : syncStatus === 'error' ? '同步异常' : `已同步 ${lastSyncedAt.slice(11, 16)}`}
                    </span>
                    <span className="xl:hidden">{syncStatus === 'idle' ? '已同步' : syncStatus === 'saving' ? '保存中' : '异常'}</span>
                  </span>
                </AppTooltip>
                <span className="h-4 w-px bg-[#E3E8F0] max-xl:hidden" aria-hidden="true" />
                <span className="px-3 flex items-center max-xl:hidden">
                  <StatusTag label={metrics.safetyPosture} tone={mapStatusToTone(metrics.safetyPosture)} />
                </span>
                <span className="h-4 w-px bg-[#E3E8F0] hidden xl:block" aria-hidden="true" />
                <span className="hidden xl:inline pl-3 font-mono-data text-[12px] text-[#5A6578] tabular-nums" title="浏览器本地时间">
                  {clockText}
                </span>
              </div>

              {/* Global alerts */}
              <Popover.Root>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    aria-label={`全局告警入口，当前 ${activeAlerts.length} 条未闭环告警`}
                    className="relative h-8 px-2.5 rounded-[6px] border border-[#E3E8F0] bg-white hover:bg-[#F8FAFC] text-[#141F33] flex items-center gap-1.5 transition-colors"
                  >
                    <AppIcon name="bell" size={16} className="text-[#0F2A47]" />
                    <span className="hidden sm:inline text-[12.5px] font-medium">待处置告警</span>
                    {activeAlerts.length > 0 ? (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#C13A3A] text-white text-[11px] font-mono-data font-semibold flex items-center justify-center">
                        {activeAlerts.length}
                      </span>
                    ) : null}
                  </button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    align="end"
                    sideOffset={8}
                    className="z-50 w-[380px] max-w-[92vw] rounded-[10px] border border-[#E3E8F0] bg-white shadow-[0_12px_32px_-6px_rgba(15,42,71,0.18)] overflow-hidden anim-pop"
                  >
                    <div className="px-4 py-3 border-b border-[#EBEFF5] flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-[#141F33]">
                        待处置告警 <span className="font-mono-data text-[#C13A3A]">{activeAlerts.length}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveRoute('alerts')}
                        className="text-[12px] font-medium text-[#1A5FD0] hover:underline"
                      >
                        进入告警管理
                      </button>
                    </div>
                    <div className="max-h-[320px] overflow-y-auto divide-y divide-[#EBEFF5]">
                      {activeAlerts.length === 0 ? (
                        <div className="p-8 text-center text-[13px] text-[#5A6578]">当前无待处置告警</div>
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
                                <StatusTag label={`${alert.risk.level}风险`} tone={mapStatusToTone(`${alert.risk.level}风险`)} />
                                <span className="text-[13px] font-medium text-[#141F33] truncate">{alert.title}</span>
                              </div>
                              <p className="mt-1 text-[12px] text-[#5A6578] truncate">
                                {getZoneName(alert.zoneId)} · <span className="font-mono-data">{alert.triggeredAt}</span>
                              </p>
                            </div>
                            <AppIcon name="chevronRight" size={14} className="text-[#828B9B] mt-1" />
                          </button>
                        ))
                      )}
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>

              {/* Account & demo role switcher */}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    aria-label="当前操作账号与角色切换"
                    className="h-8 pl-1.5 pr-2.5 rounded-[6px] border border-[#E3E8F0] bg-white hover:bg-[#F8FAFC] flex items-center gap-2 transition-colors"
                  >
                    <span
                      aria-hidden="true"
                      className="w-6 h-6 rounded-full bg-[#0F2A47] text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                    >
                      {currentUser.displayName.slice(0, 1)}
                    </span>
                    <span className="hidden md:block text-[12.5px] font-medium text-[#141F33] max-w-[120px] truncate">
                      {currentUser.displayName}
                    </span>
                    <AppIcon name="chevronDown" size={14} className="text-[#5A6578]" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    className="z-50 w-[272px] rounded-[10px] border border-[#E3E8F0] bg-white p-1.5 shadow-[0_12px_32px_-6px_rgba(15,42,71,0.18)] anim-pop"
                  >
                    <div className="px-2.5 py-2 border-b border-[#EBEFF5] mb-1">
                      <div className="text-[13px] font-semibold text-[#141F33]">{currentUser.displayName}</div>
                      <div className="text-[11.5px] text-[#5A6578] mt-0.5 truncate">
                        {currentRoleNames || '未分配角色'}
                      </div>
                    </div>
                    <div className="px-2.5 py-1 text-[11px] font-medium text-[#828B9B]">
                      切换演示视角（验证权限控制）
                    </div>
                    {state.users
                      .filter((u) => u.status === '启用')
                      .map((u) => {
                        const isSelected = u.id === currentUser.id;
                        return (
                          <DropdownMenu.Item
                            key={u.id}
                            onSelect={() => {
                              void switchDemoUser(u.id).then((ok) => {
                                if (ok) notify({ title: `已切换操作账号：${u.displayName}`, variant: 'info' });
                              });
                            }}
                            className={`flex items-center justify-between px-2.5 py-2 rounded-[5px] text-[13px] cursor-pointer outline-none transition-colors ${
                              isSelected
                                ? 'bg-[#EAF2FE] text-[#1A5FD0] font-semibold'
                                : 'text-[#141F33] data-[highlighted]:bg-[#F4F6FA]'
                            }`}
                          >
                            <span className="truncate">{u.displayName}</span>
                            {isSelected ? <AppIcon name="check" size={14} className="text-[#1A5FD0]" /> : null}
                          </DropdownMenu.Item>
                        );
                      })}
                    <DropdownMenu.Separator className="h-px bg-[#EBEFF5] my-1" />
                    <DropdownMenu.Item
                      onSelect={() => {
                        void resetDemoState().then((ok) => {
                          if (ok) notify({ title: '已重置为初始演示数据', variant: 'success' });
                        });
                      }}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-[5px] text-[13px] text-[#C13A3A] data-[highlighted]:bg-[#FBEBE8] cursor-pointer outline-none transition-colors"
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

        {/* 内容区：整个应用唯一的页面级滚动容器；列表类页面被约束在视口内，由表格自身滚动 */}
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div
            key={activeRoute}
            className="page-viewport page-gutter anim-route h-full min-h-[560px] flex flex-col w-full mx-auto max-w-[2400px] pt-4 pb-4"
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
