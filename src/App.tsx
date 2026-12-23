import { StoreProvider, useStore } from './store';
import { AppShell } from './layout/AppShell';
import { ToastHost } from './ds/overlay';
import Dashboard from './pages/Dashboard';
import RunwayAccess from './pages/RunwayAccess';
import Inspections from './pages/Inspections';
import Alerts from './pages/Alerts';
import Authorizations from './pages/Authorizations';
import CommandCenter from './pages/CommandCenter';
import { BadgesPage, PersonnelPage, TerminalsPage, VehiclesPage } from './pages/Resources';
import { DepartmentsPage, LogsPage, PermissionsPage, RolesPage, UsersPage } from './pages/System';

export function Router() {
  const { route } = useStore();
  switch (route) {
    case 'command': return <CommandCenter />;
    default: break;
  }
  const page = (() => {
    switch (route) {
      case 'dashboard': return <Dashboard />;
      case 'runway-access': return <RunwayAccess />;
      case 'inspections': return <Inspections />;
      case 'alerts': return <Alerts />;
      case 'personnel': return <PersonnelPage />;
      case 'badges': return <BadgesPage />;
      case 'vehicles': return <VehiclesPage />;
      case 'terminals': return <TerminalsPage />;
      case 'authorizations': return <Authorizations />;
      case 'sys-users': return <UsersPage />;
      case 'sys-departments': return <DepartmentsPage />;
      case 'sys-roles': return <RolesPage />;
      case 'sys-permissions': return <PermissionsPage />;
      case 'sys-logs': return <LogsPage />;
      default: return <Dashboard />;
    }
  })();
  return <AppShell key="shell"><div key={route} className="h-full">{page}</div></AppShell>;
}

export default function App() {
  return (
    <StoreProvider>
      <Router />
      <ToastHost />
    </StoreProvider>
  );
}
