/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { ToastProvider } from './components/common/ToastProvider';
import { AppTooltipProvider } from './components/common/Tooltip';
import { AirportStoreProvider, useAirportStore } from './stores/AirportStoreContext';
import { AppShell } from './components/layout/AppShell';
import { NoPermissionView } from './components/common/StateViews';
import { getNavItemByKey } from './routes/navigation';

import { DashboardView } from './modules/dashboard/DashboardView';
import { RunwayAccessView } from './modules/runway-access/RunwayAccessView';
import { InspectionsView } from './modules/inspections/InspectionsView';
import { AlertsView } from './modules/alerts/AlertsView';
import { BadgesView } from './modules/badges/BadgesView';
import { TerminalsView } from './modules/terminals/TerminalsView';
import { VehiclesView } from './modules/vehicles/VehiclesView';
import { PersonnelView } from './modules/personnel/PersonnelView';
import { AuthorizationsView } from './modules/authorizations/AuthorizationsView';
import { UsersView } from './modules/system/UsersView';
import { DepartmentsView } from './modules/system/DepartmentsView';
import { RolesView } from './modules/system/RolesView';
import { PermissionsView } from './modules/system/PermissionsView';
import { SystemLogsView } from './modules/system/SystemLogsView';

const ActiveRouteViewport: React.FC = () => {
  const { activeRoute, hasPermission } = useAirportStore();
  const navItem = getNavItemByKey(activeRoute);

  if (!hasPermission(navItem.permissionCode)) {
    return (
      <NoPermissionView
        moduleName={navItem.label}
        requiredCode={navItem.permissionCode}
      />
    );
  }

  switch (activeRoute) {
    case 'dashboard':
      return <DashboardView />;
    case 'runway-access':
      return <RunwayAccessView />;
    case 'inspections':
      return <InspectionsView />;
    case 'alerts':
      return <AlertsView />;
    case 'badges':
      return <BadgesView />;
    case 'terminals':
      return <TerminalsView />;
    case 'vehicles':
      return <VehiclesView />;
    case 'personnel':
      return <PersonnelView />;
    case 'authorizations':
      return <AuthorizationsView />;
    case 'sys-users':
      return <UsersView />;
    case 'sys-departments':
      return <DepartmentsView />;
    case 'sys-roles':
      return <RolesView />;
    case 'sys-permissions':
      return <PermissionsView />;
    case 'sys-logs':
      return <SystemLogsView />;
    default:
      return <DashboardView />;
  }
};

export default function App() {
  return (
    <AppTooltipProvider>
      <ToastProvider>
        <AirportStoreProvider>
          <AppShell>
            <ActiveRouteViewport />
          </AppShell>
        </AirportStoreProvider>
      </ToastProvider>
    </AppTooltipProvider>
  );
}
