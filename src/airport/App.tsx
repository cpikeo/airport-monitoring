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
import { Button, Empty } from "./components/ui";
import { PERMISSIONS } from "@/domain/model";

const ADMIN_PAGES: Record<string, () => React.JSX.Element> = {
  "/": Home, "/runway": Runway, "/patrol": Patrol, "/alerts": Alerts, "/personnel": Personnel, "/badges": Badges, "/vehicles": Vehicles,
  "/terminals": Terminals, "/auth-plans": AuthPlans, "/users": UsersPage, "/departments": Departments, "/roles": Roles,
  "/permissions": Permissions, "/logs": Logs, "/holidays": Holidays,
};

function Denied({ path }: { path: string }) {
  const { navigate } = useApp();
  const req = findNav(path)?.item.right ?? [];
  const names = req.map((code) => PERMISSIONS.find((p) => p.code === code)?.name ?? code).join("、");
  return (
    <div className="rounded-md border border-line bg-white py-8">
      <Empty
        kind="forbidden"
        title="没有访问权限"
        desc={`当前账号未被授予该页面的查询权限${names ? `（需要：${names}）` : ""}。请联系管理员分配角色，或返回可访问页面。`}
        action={<><Button onClick={() => navigate("/")}>返回工作台首页</Button><Button variant="primary" onClick={() => navigate("/portal")}>返回系统首页</Button></>}
      />
    </div>
  );
}

function NotFound() {
  const { navigate } = useApp();
  return (
    <div className="rounded-md border border-line bg-white py-8">
      <Empty title="页面不存在" desc="当前地址未对应任何后台功能页面，请从导航菜单进入。" action={<Button variant="primary" onClick={() => navigate("/")}>返回工作台首页</Button>} />
    </div>
  );
}

function Routes() {
  const { path, me, has, navigate } = useApp();
  const nav = findNav(path);
  const narrow = typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches;

  useEffect(() => {
    document.title = `${path === COCKPIT_PATH ? "指挥大屏" : path === "/mobile" ? "跑道业务" : path === "/portal" ? "系统首页" : (nav?.item.label ?? "统一身份认证")} · 保山机场防侵入监测`;
  }, [path, nav]);
  useEffect(() => {
    if (me && narrow && (path === "/portal" || path === "/login")) navigate("/mobile");
    else if (me && path === "/login") navigate("/portal");
  }, [me, narrow, path, navigate]);

  if (me === undefined) {
    return (
      <div className="grid h-screen place-items-center bg-paper text-sm text-ink-500" role="status" aria-live="polite">
        正在连接业务服务…
      </div>
    );
  }
  if (path === "/mobile" || (!me && narrow)) return <Mobile />;
  if (!me) return <Login />;
  if (path === "/portal" || path === "/login") return <Portal />;
  if (path === COCKPIT_PATH) return has("monitor-viewer") ? <Cockpit /> : <AppShell><Denied path={path} /></AppShell>;
  const Page = ADMIN_PAGES[path];
  return (
    <AppShell>
      {!Page ? <NotFound /> : nav?.item.right && !has(...nav.item.right) ? <Denied path={path} /> : <Page />}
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
