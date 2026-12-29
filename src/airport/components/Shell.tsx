import { useState, type ReactNode } from "react";
import {
  Bell,
  ChevronDown,
  LayoutGrid,
  LogOut,
  MonitorPlay,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Smartphone,
  RotateCcw,
} from "lucide-react";
import { NAV, findNav } from "../nav";
import { useApp } from "../store";
import { cn } from "../utils/cn";
import { Avatar, Breadcrumb, Icon, Popover } from "./ui";

/* ------------------------------- Sidebar ------------------------------- */
export function Sidebar({
  collapsed,
  onToggle,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const { path, pending, has } = useApp();
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  return (
    <>
      {mobileOpen && (
        <div className="anim-fade fixed inset-0 z-30 bg-navy-950/50 lg:hidden" onClick={onCloseMobile} />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col bg-navy-900 text-navy-200 transition-[transform,width] duration-200 lg:static",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          collapsed ? "w-[216px] lg:w-16" : "w-[216px]",
        )}
      >
        {/* Brand */}
        <div className="flex h-[var(--topbar-h)] shrink-0 items-center gap-3 border-b border-white/[0.07] px-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-white text-navy-900">
            <Icon icon={Radar} size="md" />
          </span>
          <div className={cn("min-w-0 leading-tight", collapsed && "lg:hidden")}>
            <div className="truncate text-sm font-semibold tracking-wide text-white">保山机场</div>
            <div className="truncate text-[11px] text-navy-300">5G-A 防侵入监测</div>
          </div>
        </div>

        {/* Nav */}
        <nav className="scroll-dark min-h-0 flex-1 overflow-y-auto px-2.5 py-1.5">
          {NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.right || has(...i.right)) })).filter((g) => g.items.length).map((g, gi) => {
            const isClosed = closed[g.group] && !collapsed;
            return (
              <div key={g.group} className={cn(gi > 0 && "mt-1")}>
                <button
                  onClick={() => setClosed((c) => ({ ...c, [g.group]: !c[g.group] }))}
                  className={cn(
                    "group flex h-7 w-full items-center justify-between px-2.5 text-[11px] font-medium tracking-wider text-navy-300/80 hover:text-navy-200",
                    collapsed && "lg:pointer-events-none lg:mx-1 lg:mt-2 lg:h-px lg:border-t lg:border-white/10 lg:px-0 lg:[&>*]:hidden",
                  )}
                >
                  <span>{g.group}</span>
                  <Icon icon={ChevronDown} size="sm" className={cn("transition-transform", isClosed && "-rotate-90")} />
                </button>
                {!isClosed && (
                  <ul className="space-y-0.5">
                    {g.items.map((it) => {
                      const active = path === it.path;
                      const count = it.path === "/alerts" ? pending : 0;
                      return (
                        <li key={it.path}>
                          <a
                            href={`#${it.path}`}
                            onClick={onCloseMobile}
                            title={collapsed ? it.label : undefined}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "relative flex h-8 w-full items-center gap-3 rounded-md px-2.5 text-[13px] transition-colors",
                              active
                                ? "bg-white/[0.09] font-medium text-white"
                                : "text-navy-200 hover:bg-white/[0.05] hover:text-white",
                              collapsed && "lg:justify-center lg:px-0",
                            )}
                          >
                            {active && (
                              <span className="absolute -left-2.5 top-1.5 h-5 w-[3px] rounded-r-full bg-[#6fa3e8]" />
                            )}
                            <Icon icon={it.icon} size="md" className={active ? "text-white" : "text-navy-300"} />
                            <span className={cn("flex-1 truncate text-left", collapsed && "lg:hidden")}>{it.label}</span>
                            {count > 0 && (
                              <span
                                className={cn(
                                  "num grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#b8473b] px-1 text-[11px] font-medium text-white",
                                  collapsed && "lg:absolute lg:right-1.5 lg:top-1 lg:h-[14px] lg:min-w-[14px] lg:text-[9px]",
                                )}
                              >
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

        {/* Footer */}
        <div className="shrink-0 border-t border-white/[0.07] p-2.5">
          <div className={cn("mb-2 flex items-start gap-2 px-1 [@media(max-height:760px)]:hidden", collapsed && "lg:hidden")}>
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#d9a23f]" />
            <div className="text-[11px] leading-4 text-navy-300">
              <div className="font-medium text-[#e4bd72]">演示环境</div>
              业务数据已持久化；设备、定位与气象为 SIMULATED。
            </div>
          </div>
          <a
            href="#/cockpit"
            title={collapsed ? "指挥大屏" : undefined}
            className="mb-1 flex h-8 w-full items-center justify-center gap-2 rounded-md border border-white/10 text-xs text-navy-200 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <Icon icon={MonitorPlay} size="md" />
            <span className={cn(collapsed && "lg:hidden")}>指挥大屏</span>
          </a>
          <button
            onClick={onToggle}
            aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
            className="hidden h-8 w-full items-center justify-center gap-2 rounded-md text-xs text-navy-300 transition-colors hover:bg-white/[0.06] hover:text-white lg:flex"
          >
            <Icon icon={collapsed ? PanelLeftOpen : PanelLeftClose} size="md" />
            {!collapsed && "收起"}
          </button>
        </div>
      </aside>
    </>
  );
}

/* ------------------------------- Topbar ------------------------------- */
export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { path, navigate, pending, alerts, fmtNow, me, logout, offline, op } = useApp();
  const highOpen = alerts.filter((a) => a.risk === "high" && !a.closed).length;
  const nav = findNav(path);

  // One breadcrumb for the whole product: 首页 › 业务分组 › 当前页面
  const crumbs =
    path === "/" || !nav
      ? [{ label: "首页", icon: LayoutGrid }]
      : [{ label: "首页", icon: LayoutGrid, onClick: () => navigate("/") }, { label: nav.group }, { label: nav.item.label }];

  return (
    <header className="sticky top-0 z-20 flex h-[var(--topbar-h)] shrink-0 items-center justify-between gap-4 border-b border-line bg-white px-4">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onMenu}
          aria-label="菜单"
          className="grid size-8 place-items-center rounded-md text-ink-600 hover:bg-wash lg:hidden"
        >
          <Icon icon={Menu} size="lg" />
        </button>
        <Breadcrumb items={crumbs} />
      </div>

      <div className="flex shrink-0 items-center gap-3 text-xs">
        <span className="hidden items-center gap-1.5 whitespace-nowrap text-warn min-[1600px]:flex">
          <span className="size-1.5 rounded-full bg-warn-dot" />
          设备数据 · 模拟适配器
        </span>
        <span className="hidden h-4 w-px bg-line min-[1600px]:block" />
        <span className="hidden items-center gap-1.5 whitespace-nowrap text-ink-600 min-[1600px]:flex">
          <span className="size-1.5 rounded-full bg-ok-dot" />
          {offline ? "OFFLINE · STALE" : `已同步 ${fmtNow.slice(11, 16)}`}
        </span>
        {highOpen > 0 ? (
          <span className="hidden h-6 items-center gap-1.5 whitespace-nowrap rounded-sm border border-danger-line bg-danger-bg px-2 font-medium text-danger md:flex">
            <span className="size-1.5 rounded-full bg-danger" />
            一级预警 · {highOpen} 项高风险未闭环
          </span>
        ) : (
          <span className="hidden h-6 items-center gap-1.5 whitespace-nowrap rounded-sm border border-ok-line bg-ok-bg px-2 font-medium text-ok md:flex">
            <span className="size-1.5 rounded-full bg-ok-dot" />
            运行平稳
          </span>
        )}
        <span className="num hidden whitespace-nowrap text-ink-600 xl:block">{fmtNow}</span>

        <button
          onClick={() => navigate("/alerts")}
          className="flex h-8 items-center gap-2 rounded-md border border-line-strong bg-white px-2.5 text-[13px] text-ink-800 transition-colors hover:border-ink-300 hover:bg-paper-2"
        >
          <Icon icon={Bell} size="md" className="text-ink-600" />
          <span className="hidden sm:inline">待处置告警</span>
          <span className="num grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[11px] font-medium text-white">
            {pending}
          </span>
        </button>

        <Popover
          trigger={(open, toggle) => (
            <button
              onClick={toggle}
              aria-expanded={open}
              className="flex h-8 items-center gap-2 rounded-md border border-line-strong bg-white pl-1.5 pr-2.5 text-[13px] text-ink-800 transition-colors hover:border-ink-300 hover:bg-paper-2"
            >
              <Avatar name={me?.name.slice(0, 1) ?? "—"} size={22} />
              <span className="hidden whitespace-nowrap sm:inline">{me?.name}</span>
              <Icon icon={ChevronDown} size="sm" className="text-ink-400" />
            </button>
          )}
        >
          {(close) => (
            <div className="w-52 p-1">
              <div className="border-b border-line px-2.5 pb-2 pt-1.5">
                <div className="text-[13px] font-medium">{me?.name}</div>
                <div className="num text-xs text-ink-500">{me?.account}</div>
              </div>
              {[
                { icon: LayoutGrid, label: "返回系统首页", run: () => navigate("/portal") },
                { icon: Smartphone, label: "打开移动端", run: () => navigate("/mobile") },
                ...(me?.admin ? [{ icon: RotateCcw, label: "复位演示数据", run: () => { if (window.confirm("复位演示数据？全部业务记录将恢复初始状态，所有会话失效。")) void op("demo.reset", {}); } }] : []),
                { icon: LogOut, label: "退出登录", run: () => void logout() },
              ].map((m) => (
                <button
                  key={m.label}
                  onClick={() => {
                    m.run();
                    close();
                  }}
                  className="mt-1 flex h-8 w-full items-center gap-2 rounded-sm px-2.5 text-[13px] text-ink-700 hover:bg-wash"
                >
                  <Icon icon={m.icon} size="md" className="text-ink-500" />
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </Popover>
      </div>
    </header>
  );
}

/**
 * Content frame. The shell never scrolls; list pages render `h-full` inside and
 * own the single scroll region (the table body). Dashboard-style pages may
 * overflow and scroll here — only ever one level.
 */
export function PageBody({ children }: { children: ReactNode }) {
  return <main className="scroll-thin min-h-0 flex-1 overflow-auto p-3 lg:p-4">{children}</main>;
}
