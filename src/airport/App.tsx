import { useEffect } from "react";
import { AppProvider, useApp } from "./store";
import { AppShell } from "./components/AppShell";
import { findNav } from "./nav";
import { COCKPIT_PATH } from "./lib/router";
import Home from "./views/Home";
import Alerts from "./views/Alerts";
import Login from "./views/Login";
import Portal from "./views/Portal";
import { Patrol, Runway } from "./views/Runway";
import { Badges, Terminals, Vehicles } from "./views/Devices";
import { AuthPlans } from "./views/Plans";
import { Departments, Personnel, UsersPage } from "./views/People";
import { Holidays, Logs, Permissions, Roles } from "./views/Access";
import Mobile from "./mobile/Mobile";
import Cockpit from "./cockpit/Cockpit";
import { Button } from "./components/ui";

const ADMIN_PAGES: Record<string, () => React.JSX.Element> = {
  "/": Home, "/runway": Runway, "/patrol": Patrol, "/alerts": Alerts, "/personnel": Personnel, "/badges": Badges, "/vehicles": Vehicles,
  "/terminals": Terminals, "/auth-plans": AuthPlans, "/users": UsersPage, "/departments": Departments, "/roles": Roles,
  "/permissions": Permissions, "/logs": Logs, "/holidays": Holidays,
};

function Denied() {
  const { navigate } = useApp();
  return (
    <div className="grid h-full place-items-center">
      <div className="text-center">
        <div className="text-sm font-semibold text-ink-900">没有访问权限</div>
        <p className="mb-3 mt-1 text-xs text-ink-500">当前账号未被授予该页面的查询权限。</p>
        <Button onClick={() => navigate("/portal")}>返回系统首页</Button>
      </div>
    </div>
  );
}

function Routes() {
  const { path, me, has, navigate } = useApp();
  const nav = findNav(path);
  const narrow = window.matchMedia("(max-width: 640px)").matches;

  useEffect(() => {
    document.title = `${path === COCKPIT_PATH ? "指挥大屏" : path === "/mobile" ? "跑道业务" : path === "/portal" ? "系统首页" : (nav?.item.label ?? "统一身份认证")} · 保山机场防侵入监测`;
  }, [path, nav]);
  // 窄屏登录后进入移动端
  useEffect(() => {
    if (me && narrow && (path === "/portal" || path === "/login")) navigate("/mobile");
    else if (me && path === "/login") navigate("/portal");
  }, [me, narrow, path, navigate]);

  if (me === undefined) return <div className="grid h-screen place-items-center text-sm text-ink-500">正在连接业务服务…</div>;
  if (path === "/mobile" || (!me && narrow)) return <Mobile />;
  if (!me) return <Login />;
  if (path === "/portal" || path === "/login") return <Portal />;
  if (path === COCKPIT_PATH) return has("monitor-viewer") ? <Cockpit /> : <AppShell><Denied /></AppShell>;
  const Page = ADMIN_PAGES[path] ?? Home;
  return (
    <AppShell>
      {nav?.item.right && !has(...nav.item.right) ? <Denied /> : <Page />}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Routes />
    </AppProvider>
  );
}
