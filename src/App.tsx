import { useEffect, useState, type ReactNode } from "react";
import { AppProvider, useApp } from "./store";
import { PageBody, Sidebar, Topbar } from "./components/Shell";
import Home from "./pages/Home";
import Alerts from "./pages/Alerts";
import { AuthPlans, Patrol, Runway } from "./pages/Operations";
import { Badges, Personnel, Terminals, Vehicles } from "./pages/Resources";
import { Departments, Logs, Permissions, Roles, UsersPage } from "./pages/System";

const ROUTES: Record<string, () => ReactNode> = {
  "/": () => <Home />,
  "/runway": () => <Runway />,
  "/patrol": () => <Patrol />,
  "/alerts": () => <Alerts />,
  "/personnel": () => <Personnel />,
  "/badges": () => <Badges />,
  "/vehicles": () => <Vehicles />,
  "/terminals": () => <Terminals />,
  "/auth-plans": () => <AuthPlans />,
  "/users": () => <UsersPage />,
  "/departments": () => <Departments />,
  "/roles": () => <Roles />,
  "/permissions": () => <Permissions />,
  "/logs": () => <Logs />,
};

function Shell() {
  const { path } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const m = window.matchMedia("(max-width: 1279px)");
    if (m.matches) setCollapsed(true);
  }, []);

  const page = (ROUTES[path] ?? ROUTES["/"])();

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
        <PageBody key={path}>{page}</PageBody>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
