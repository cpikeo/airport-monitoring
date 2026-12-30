import { useEffect, useState, type ReactNode } from "react";
import { PageBody, Sidebar, Topbar } from "./Shell";
import { QuickNav } from "./QuickNav";
import { useApp } from "../store";

const STORAGE_KEY = "am-sidebar-collapsed-v2";

function initialCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "1") return true;
    if (saved === "0") return false;
  } catch {
    // localStorage 不可用时退回视口策略
  }
  return window.matchMedia("(max-width: 1279px)").matches;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { path } = useApp();
  const [collapsed, setCollapsed] = useState<boolean>(initialCollapsed);
  const [mobile, setMobile] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      try { window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  };

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-paper">
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          const main = document.getElementById("main-content");
          main?.focus({ preventScroll: false });
          main?.scrollIntoView({ block: "start" });
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-navy-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        跳到主内容
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} mobileOpen={mobile} onCloseMobile={() => setMobile(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMobile(true)} collapsed={collapsed} onToggleCollapse={toggleCollapsed} onQuickNav={() => setQuickOpen(true)} />
        <PageBody key={path}>{children}</PageBody>
      </div>
      <QuickNav open={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
  );
}
