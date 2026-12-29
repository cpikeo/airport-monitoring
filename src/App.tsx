import { useEffect } from "react";
import { AppProvider, useApp } from "./store";
import { AppShell } from "./components/AppShell";
import { findNav } from "./nav";
import { COCKPIT_PATH } from "./lib/router";
import Home from "./views/Home";
import Alerts from "./views/Alerts";
import { AuthPlans, Patrol, Runway } from "./views/Operations";
import { Badges, Personnel, Terminals, Vehicles } from "./views/Resources";
import { Departments, Logs, Permissions, Roles, UsersPage } from "./views/System";
import Cockpit from "./cockpit/Cockpit";

function Routes() {
  const { path } = useApp();
  const isCockpit = path === COCKPIT_PATH;
  const nav = findNav(path);

  useEffect(() => {
    document.title = isCockpit
      ? "保山机场 · 空地一体化数字孪生可视化指挥中心"
      : `${nav && path !== "/" ? nav.item.label : "运行总览"} · 保山机场防侵入监测`;
  }, [isCockpit, nav, path]);

  if (isCockpit) return <Cockpit />;
  const Page = ADMIN_PAGES[path] ?? Home;
  return (
    <AppShell>
      <Page />
    </AppShell>
  );
}

const ADMIN_PAGES: Record<string, () => React.JSX.Element> = {
  "/": Home,
  "/runway": Runway,
  "/patrol": Patrol,
  "/alerts": Alerts,
  "/personnel": Personnel,
  "/badges": Badges,
  "/vehicles": Vehicles,
  "/terminals": Terminals,
  "/auth-plans": AuthPlans,
  "/users": UsersPage,
  "/departments": Departments,
  "/roles": Roles,
  "/permissions": Permissions,
  "/logs": Logs,
};

export default function App() {
  return (
    <AppProvider>
      <Routes />
    </AppProvider>
  );
}
