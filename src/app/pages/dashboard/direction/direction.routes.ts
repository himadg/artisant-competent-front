import { Routes } from '@angular/router';

export const directionDashboardRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./shell/direction-dashboard-shell').then((m) => m.DirectionDashboardShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'pros' },
      {
        path: 'pros',
        title: 'dashboard.direction.nav.pros',
        loadComponent: () => import('./sections/pros-tabs/direction-pros-tabs').then((m) => m.DirectionProsTabs),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'incomplete' },
          {
            path: 'incomplete',
            title: 'dashboard.direction.pros.tabs.INCOMPLETE',
            loadComponent: () => import('./sections/incomplete-pros/direction-incomplete-pros-section').then((m) => m.DirectionIncompleteProsSection),
          },
          {
            path: 'pending',
            title: 'dashboard.direction.pros.tabs.PENDING_VALIDATION',
            loadComponent: () => import('./sections/pending-pros/direction-pending-pros-section').then((m) => m.DirectionPendingProsSection),
          },
          {
            path: 'active',
            title: 'dashboard.direction.pros.tabs.ACTIVE',
            data: { status: 'ACTIVE' },
            loadComponent: () => import('./sections/pros/direction-pros-section').then((m) => m.DirectionProsSection),
          },
          {
            path: 'rejected',
            title: 'dashboard.direction.pros.tabs.REJECTED',
            data: { status: 'REJECTED' },
            loadComponent: () => import('./sections/pros/direction-pros-section').then((m) => m.DirectionProsSection),
          },
        ],
      },
      {
        path: 'individuals',
        title: 'dashboard.direction.nav.individuals',
        loadComponent: () => import('./sections/individuals/direction-individuals-section').then((m) => m.DirectionIndividualsSection),
      },
      {
        path: 'demands',
        title: 'dashboard.direction.nav.demands',
        loadComponent: () => import('./sections/demands/direction-demands-section').then((m) => m.DirectionDemandsSection),
      },
      {
        path: 'missions',
        title: 'dashboard.direction.nav.missions',
        loadComponent: () => import('./sections/missions/direction-missions-section').then((m) => m.DirectionMissionsSection),
      },
      {
        path: 'conflicts',
        title: 'dashboard.direction.conflicts.title',
        loadComponent: () => import('./sections/conflicts/direction-conflicts-section').then((m) => m.DirectionConflictsSection),
      },
      // Filet de sécurité : la redirection globale `/dashboard` -> `/dashboard/profile` (app.routes.ts)
      // suppose une route `profile`, qui n'existe pas côté direction — sans ce catch-all, la direction
      // atterrit sur le fallback générique au lieu de son dashboard.
      { path: '**', redirectTo: 'pros' },
    ],
  },
];
