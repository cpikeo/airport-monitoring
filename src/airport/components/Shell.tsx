import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronDown,
  LayoutGrid,
  LogOut,
  MonitorPlay,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plane,
  PlaneTakeoff,
  Search,
  Smartphone,
  RotateCcw,
} from "lucide-react";
import { NAV, findNav } from "../nav";
import { busyState, overdue } from "@/domain/runway";
import { useApp } from "../store";
import { cn } from "../utils/cn";
import { Avatar, Breadcrumb, Button, Icon, IconButton, Modal, Popover } from "./ui";

const GROUPS_KEY = "am:nav-closed-groups";
function readClosedGroups(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(GROUPS_KEY) ?? "{}") as Record<string, boolean>; }
  catch { return {}; }
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onCloseMobile }: { collapsed: boolean; onToggle: () => void; mobileOpen: boolean; onCloseMobile: () => void }) {
  const { path, pending, has } = useApp();
  const [closed, setClosed] = useState<Record<string, boolean>>(readClosedGroups);
  useEffect(() => {
    try { localStorage.setItem(GROUPS_KEY, JSON.stringify(closed)); } catch { /* ignore */ }
  }, [closed]);

  return (
    <>
      {mobileOpen && <div className="anim-fade fixed inset-0 z-30 bg-navy-950/50 lg:hidden" onClick={onCloseMobile} aria-hidden />}
      <aside
        aria-label="主导航"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col bg-gradient-to-b from-[#0e2547] via-[#0a1d38] to-[#071529] text-navy-200 transition-[transform,width] duration-200 lg:static",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          collapsed ? "w-[216px] lg:w-[64px]" : "w-[216px]",
        )}
      >
        <div className="flex h-[var(--topbar-h)] shrink-0 items-center gap-2.5 border-b border-white/[0.08] px-3.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-[#0d2342]">
            <Icon icon={Plane} size="sm" className="-rotate-45" />
          </span>
          <div className={cn("min-w-0 leading-tight", collapsed && "lg:hidden")}>
            <div className="truncate text-[13px] font-bold leading-4 tracking-[0.14em] text-white">BAOSHAN</div>
            <div className="mt-0.5 truncate text-[11px] leading-3.5 text-navy-300">保山机场 · 运行管理平台</div>
          </div>
        </div>

        <nav className="scroll-dark min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
          {NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.right || has(...i.right)) }))
            .filter((g) => g.items.length)
            .map((g, gi) => {
              const isClosed = closed[g.group] && !collapsed;
              return (
                <div key={g.group} className={cn(gi > 0 && "mt-2")}>
                  <button
                    type="button"
                    onClick={() => setClosed((c) => ({ ...c, [g.group]: !c[g.group] }))}
                    aria-expanded={!isClosed}
                    className={cn(
                      "group flex h-7 w-full items-center justify-between px-2 text-xs font-medium text-navy-300 hover:text-white",
                      collapsed && "lg:pointer-events-none lg:mx-1 lg:mt-2.5 lg:h-px lg:border-t lg:border-white/10 lg:p-0 lg:[&>*]:hidden",
                    )}
                  >
                    <span>{g.group}</span>
                    <Icon icon={ChevronDown} size="xs" className={cn("transition-transform", isClosed && "-rotate-90")} />
                  </button>
                  {!isClosed && (
                    <ul className="mt-0.5 space-y-0.5">
                      {g.items.map((it) => {
                        const active = path === it.path;
                        const count = it.path === "/alerts" ? pending : 0;
                        return (
                          <li key={it.path}>
                            <a
                              href={`#${it.path}`}
                              onClick={onCloseMobile}
                              title={collapsed ? it.label : undefined}
                              aria-label={collapsed ? it.label : undefined}
                              aria-current={active ? "page" : undefined}
                              className={cn(
                                "relative flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-all",
                                active ? "bg-gradient-to-r from-[#1d5dc2] to-[#2f76d8] font-medium text-white shadow-[0_6px_16px_-6px_rgba(31,91,181,0.75)]" : "text-navy-200 hover:bg-white/[0.06] hover:text-white",
                                collapsed && "lg:justify-center lg:px-0",
                              )}
                            >
                              <Icon icon={it.icon} size="lg" className={active ? "text-white" : "text-navy-300"} />
                              <span className={cn("flex-1 truncate text-left", collapsed && "lg:hidden")}>{it.label}</span>
                              {count > 0 && (
                                <span className={cn("num grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#c0392b] px-1 text-xs font-semibold leading-none text-white", collapsed && "lg:absolute lg:right-0.5 lg:top-0.5 lg:h-4 lg:min-w-4 lg:text-[10px]")}>
                                  {count}
                                </span>
                              )}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
        </nav>

        <div className="shrink-0 space-y-1.5 border-t border-white/[0.08] p-2.5">
          <div className={cn("rounded-md bg-white/[0.04] px-2.5 py-2", collapsed && "lg:hidden")}>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f0c87a]">
              <span className="size-1.5 rounded-full bg-[#e5a93b]" aria-hidden />
              演示环境 · SIMULATED
            </div>
            <p className="mt-1 text-xs leading-4 text-navy-300">业务持久化；设备、定位与气象为模拟数据。</p>
          </div>
          {has("monitor-viewer") && (
            <a
              href="#/cockpit"
              title="指挥大屏"
              aria-label={collapsed ? "指挥大屏" : undefined}
              className={cn("flex h-9 w-full items-center justify-center gap-2 rounded-md border border-white/15 text-xs font-medium text-navy-200 transition-colors hover:bg-white/[0.07] hover:text-white", collapsed && "lg:border-transparent lg:hover:bg-white/[0.08]")}
            >
              <Icon icon={MonitorPlay} size="md" />
              <span className={cn(collapsed && "lg:hidden")}>指挥大屏</span>
            </a>
          )}
          <button type="button" onClick={onToggle} aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"} className="hidden h-8 w-full items-center justify-center gap-2 rounded-md text-xs text-navy-300 transition-colors hover:bg-white/[0.06] hover:text-white lg:flex">
            <Icon icon={collapsed ? PanelLeftOpen : PanelLeftClose} size="md" />
            {!collapsed && "收起导航"}
          </button>
        </div>
      </aside>
    </>
  );
}

export function Topbar({ onMenu, collapsed, onToggleCollapse, onQuickNav }: { onMenu: () => void; collapsed: boolean; onToggleCollapse: () => void; onQuickNav?: () => void }) {
  const { path, navigate, pending, alerts, fmtNow, me, logout, offline, op, data, has, board } = useApp();
  const highOpen = alerts.filter((a) => a.risk === "high" && !a.closed).length;
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const roleNames = (me?.roles ?? []).map((c) => data.roles.find((r) => r.code === c)?.name ?? c).join(" · ");
  void op;
  const navCrumb = findNav(path);
  const crumbs = path === "/" || !navCrumb ? [{ label: "首页", icon: LayoutGrid }] : [{ label: "首页", icon: LayoutGrid, onClick: () => navigate("/") }, { label: navCrumb.group }, { label: navCrumb.item.label }];

  // 一条跑道，一把锁：全站顶栏共享跑道实时锁定态势，任何岗位无需切回跑道页即可确认跑道是否可进入
  // board.busy 由服务端基于未脱敏 lock 计算，即使明细因权限裁剪也不误判空闲
  const b = board.busy || busyState(board.lock, board.now);
  const overMin = board.lock ? overdue(board.lock, board.now) : 0;
  const tone: "ok" | "warn" | "danger" = b === "空闲" ? "ok" : b === "占用超时" ? "danger" : "warn";
  const fullLabel = b === "空闲" ? "空闲" : b === "占用超时" ? "占用超时" : board.lock?.entered ? "占用中" : "锁定";
  const shortLabel = b === "空闲" ? "空闲" : b === "占用超时" ? "超时" : "占用";
  const lockTitle = board.lock
    ? `当前锁定：${board.lock.unit || "场务"} · ${board.lock.reason || board.lock.state}（点击进入跑道业务）`
    : "跑道 01/19 当前空闲，点击进入跑道进出业务";

  return (
    <header className="relative z-20 flex h-[var(--topbar-h)] shrink-0 items-center justify-between gap-2 border-b border-line bg-white px-3 lg:gap-3 lg:px-4">
      <div className="flex min-w-0 items-center gap-1.5">
        <IconButton icon={Menu} label="打开导航菜单" onClick={onMenu} className="lg:hidden" />
        <IconButton icon={collapsed ? PanelLeftOpen : PanelLeftClose} label={collapsed ? "展开侧边栏" : "收起侧边栏"} onClick={onToggleCollapse} className="hidden lg:inline-flex" />
        <span className="mx-1 hidden h-4 w-px bg-line sm:block" aria-hidden />
        <div className="hidden min-w-0 shrink md:block">
          <Breadcrumb items={crumbs} />
        </div>
        <a
          href="#/runway"
          aria-label={`跑道 01/19 实时状态：${fullLabel}${overMin ? `，超时 ${overMin} 分钟` : ""}。查看跑道进出业务`}
          title={lockTitle}
          className={cn(
            "ml-1 flex h-8 min-w-0 shrink-0 items-center gap-1.5 rounded-md border px-1.5 text-xs transition-colors sm:px-2.5 md:ml-2",
            tone === "ok" && "border-line bg-paper-2 text-ink-800 hover:border-brand-200 hover:bg-brand-50/40",
            tone === "warn" && "border-warn-line bg-warn-bg text-warn hover:bg-warn-bg",
            tone === "danger" && "border-danger-line bg-danger-bg text-danger hover:bg-danger-bg",
          )}
        >
          <Icon icon={PlaneTakeoff} size="sm" className={tone === "ok" ? "text-brand-600" : "text-current"} />
          <span className="hidden whitespace-nowrap font-medium sm:inline">跑道 <span className="num">01/19</span></span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap border-l border-current/15 pl-1.5 font-medium">
            <span className={cn("size-1.5 rounded-full", tone === "ok" ? "bg-ok-dot" : tone === "warn" ? "bg-warn-dot" : "bg-danger")} aria-hidden />
            <span className="hidden md:inline">{fullLabel}</span>
            <span className="md:hidden">{shortLabel}</span>
            {overMin > 0 && <span className="num font-semibold">+{overMin}分</span>}
          </span>
        </a>
        <span className="hidden whitespace-nowrap text-xs text-ink-500 2xl:inline">方位 11.83°</span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        {onQuickNav && <IconButton icon={Search} label="快速跳转页面（Ctrl+K）" size="sm" onClick={onQuickNav} className="shrink-0" />}
        <span
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border border-warn-line bg-warn-bg px-1.5 py-0.5 text-xs font-medium text-warn md:px-2"
          title="定位、气象、设备状态与告警为模拟演示数据（SIMULATED）"
        >
          <span className="size-1.5 rounded-full bg-warn-dot" aria-hidden />
          SIMULATED<span className="hidden md:inline"> 模拟数据</span>
        </span>
        <span className={cn("hidden items-center gap-1.5 whitespace-nowrap text-xs lg:inline-flex", offline ? "text-warn" : "text-ink-500")} title={offline ? "连接中断，当前展示缓存数据" : "服务端状态同步正常"}>
          <span className={cn("size-1.5 rounded-full", offline ? "bg-warn-dot" : "bg-ok-dot")} />
          <span className="num">{offline ? "连接中断" : fmtNow.slice(11, 19)}</span>
        </span>

        {has("alarm-viewer") && (
          <button
            type="button"
            onClick={() => navigate("/alerts")}
            aria-label={`待处置告警 ${pending} 项，其中严重未闭环 ${highOpen} 项`}
            title={`待处置告警 ${pending} 项，其中严重未闭环 ${highOpen} 项`}
            className={cn("flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors", pending > 0 ? "border-danger-line bg-danger-bg/60 text-danger hover:bg-danger-bg" : "border-line-strong bg-white text-ink-700 hover:bg-paper-2")}
          >
            <Icon icon={Bell} size="md" />
            <span className="hidden whitespace-nowrap 2xl:inline">待处置告警</span>
            <span className={cn("num grid h-[18px] min-w-[20px] place-items-center rounded-full px-1 text-xs font-semibold leading-none", pending > 0 ? "bg-danger text-white" : "bg-wash text-ink-600")}>{pending}</span>
          </button>
        )}

        <Popover
          trigger={(open, toggle) => (
            <button
              type="button"
              onClick={toggle}
              aria-expanded={open}
              aria-label={`当前用户 ${me?.name ?? ""}`}
              className="flex h-8 items-center gap-1.5 rounded-md border border-transparent px-1.5 text-xs text-ink-800 transition-colors hover:border-line-strong hover:bg-paper-2"
            >
              <Avatar name={me?.name.slice(0, 1) ?? "—"} size={24} />
              <span className="hidden max-w-24 truncate whitespace-nowrap md:inline">{me?.name}</span>
              <Icon icon={ChevronDown} size="xs" className="hidden text-ink-500 sm:block" />
            </button>
          )}
        >
          {(close) => (
            <div className="w-60 p-1.5">
              <div className="mb-1 border-b border-line px-2.5 pb-2.5 pt-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-ink-900">{me?.name}</span>
                  <span className="num text-xs text-ink-500">{me?.account}</span>
                </div>
                {roleNames && <div className="mt-1 text-xs leading-4 text-ink-500">{roleNames}</div>}
              </div>
              {[
                { icon: LayoutGrid, label: "返回系统首页", run: () => navigate("/portal") },
                { icon: Smartphone, label: "打开移动端", run: () => navigate("/mobile") },
                ...(me?.admin ? [{ icon: RotateCcw, label: "复位演示数据", run: () => setConfirmReset(true) }] : []),
                { icon: LogOut, label: "退出登录", run: () => void logout() },
              ].map((m) => (
                <button
                  type="button"
                  key={m.label}
                  onClick={() => { m.run(); close(); }}
                  className={cn("mt-0.5 flex h-9 w-full items-center gap-2 rounded-sm px-2.5 text-[13px] transition-colors hover:bg-wash", m.label === "退出登录" ? "text-danger hover:bg-danger-bg" : "text-ink-700")}
                >
                  <Icon icon={m.icon} size="md" className={m.label === "退出登录" ? "text-danger" : "text-ink-500"} />
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </Popover>
      </div>

      <Modal
        open={confirmReset}
        onClose={() => { if (!resetting) setConfirmReset(false); }}
        title="复位演示数据"
        width={440}
        footer={
          <>
            <Button onClick={() => setConfirmReset(false)} disabled={resetting}>取消</Button>
            <Button variant="dangerSolid" loading={resetting} onClick={() => {
              setResetting(true);
              void op("demo.reset", {}).then((r) => { setResetting(false); if (r !== false) setConfirmReset(false); });
            }}>确认复位</Button>
          </>
        }
      >
        复位后全部业务记录将恢复初始演示状态，当前所有登录会话将失效并需重新登录。
      </Modal>
    </header>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  const { path } = useApp();
  const nav = findNav(path);

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-hidden bg-paper outline-none">
      {nav && (
        <div
          className="relative shrink-0 bg-[#0b2344] bg-cover bg-[center_58%]"
          style={{ backgroundImage: "url('/images/runway-hero.png')" }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-[#0a1e3c] from-20% via-[#0b2344]/78 via-45% to-[#0b2344]/18" aria-hidden />
          <div className="relative px-[var(--page-pad-x)] py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
              <div className="min-w-0">
                <h1 className="text-[24px] font-semibold leading-8 tracking-wide text-white drop-shadow-sm sm:text-[25px]">{nav.item.label}</h1>
                <p className="mt-1 max-w-4xl text-xs leading-5 text-[#e4edfb] sm:text-[13px]">{nav.item.desc}</p>
              </div>
              <div id="page-header-actions" className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 empty:hidden sm:w-auto" />
            </div>
          </div>
        </div>
      )}
      {!nav && <div id="page-header-actions" className="hidden" />}
      <div className="scroll-thin min-h-0 flex-1 overflow-auto px-[var(--page-pad-x)] pb-4 pt-3">{children}</div>
    </main>
  );
}
