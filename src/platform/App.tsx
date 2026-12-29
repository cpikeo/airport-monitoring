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
import Workbench from "./runway/Workbench";
import { WithTabs } from "./runway/WithTabs";
import Holidays from "./views/Holidays";
import Mobile from "./mobile/Mobile";

function Routes() {
  const { path } = useApp();
  const isCockpit = path === COCKPIT_PATH;
  const nav = findNav(path);

  useEffect(() => {
    document.title = isCockpit
      ? "保山机场 · 空地一体化数字孪生可视化指挥中心"
      : `${nav && path !== "/" ? nav.item.label : "运行总览"} · 保山机场防侵入监测`;
  }, [isCockpit, nav, path]);

  if (path === "/mobile") return <Mobile />;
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
  "/runway": () => <WithTabs labels={["申请与审批", "进出记录台账"]} panes={[<Workbench key="w" />, <Runway key="r" />]} />,
  "/patrol": () => <WithTabs labels={["巡检办理", "巡检任务台账"]} panes={[<Workbench key="w" patrolOnly />, <Patrol key="p" />]} />,
  "/holidays": Holidays,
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

/* 手机首次进入（无指定路径）直接进移动端 */
if (typeof window !== "undefined" && !window.location.hash && window.matchMedia("(max-width: 640px)").matches)
  window.location.hash = "/mobile";

export default function App() {
  return (
    <AppProvider>
      <Routes />
    </AppProvider>
  );
}
