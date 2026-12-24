"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PageBody, Sidebar, Topbar } from "./Shell";
import { useApp } from "../store";

/** 全局框架：侧边导航 + 顶栏 + 唯一的内容滚动区。路由切换时仅替换内容区。 */
export function AppShell({ children }: { children: ReactNode }) {
  const { path } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(max-width: 1279px)").matches) setCollapsed(true);
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-paper">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        mobileOpen={mobile}
        onCloseMobile={() => setMobile(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMobile(true)} />
        <PageBody key={path}>{children}</PageBody>
      </div>
    </div>
  );
}
