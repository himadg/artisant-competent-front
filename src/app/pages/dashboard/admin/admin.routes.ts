import { Routes } from '@angular/router';

export const adminDashboardRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./shell/admin-dashboard-shell').then((m) => m.AdminDashboardShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'pros' },
      {
        path: 'pros',
        title: 'dashboard.admin.nav.pros',
        loadComponent: () => import('./sections/pros-tabs/admin-pros-tabs').then((m) => m.AdminProsTabs),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'incomplete' },
          {
            path: 'incomplete',
            title: 'dashboard.admin.pros.tabs.INCOMPLETE',
            loadComponent: () => import('./sections/incomplete-pros/admin-incomplete-pros-section').then((m) => m.AdminIncompleteProsSection),
          },
          {
            path: 'pending',
            title: 'dashboard.admin.pros.tabs.PENDING_VALIDATION',
            loadComponent: () => import('./sections/pending-pros/admin-pending-pros-section').then((m) => m.AdminPendingProsSection),
          },
          {
            path: 'active',
            title: 'dashboard.admin.pros.tabs.ACTIVE',
            data: { status: 'ACTIVE' },
            loadComponent: () => import('./sections/pros/admin-pros-section').then((m) => m.AdminProsSection),
          },
          {
            path: 'rejected',
            title: 'dashboard.admin.pros.tabs.REJECTED',
            data: { status: 'REJECTED' },
            loadComponent: () => import('./sections/pros/admin-pros-section').then((m) => m.AdminProsSection),
          },
          {
            path: 'banned',
            title: 'dashboard.admin.pros.tabs.BANNED',
            data: { status: 'BANNED' },
            loadComponent: () => import('./sections/pros/admin-pros-section').then((m) => m.AdminProsSection),
          },
          {
            path: 'deleted',
            title: 'dashboard.admin.pros.tabs.DELETED',
            data: { status: 'DELETED' },
            loadComponent: () => import('./sections/pros/admin-pros-section').then((m) => m.AdminProsSection),
          },
        ],
      },
      {
        path: 'individuals',
        title: 'dashboard.admin.nav.individuals',
        loadComponent: () => import('./sections/individuals/admin-individuals-section').then((m) => m.AdminIndividualsSection),
      },
      {
        path: 'demands',
        title: 'dashboard.admin.nav.demands',
        loadComponent: () => import('./sections/demands/admin-demands-section').then((m) => m.AdminDemandsSection),
      },
      {
        path: 'missions',
        title: 'dashboard.admin.nav.missions',
        loadComponent: () => import('./sections/missions/admin-missions-section').then((m) => m.AdminMissionsSection),
      },
      {
        path: 'conflicts',
        title: 'dashboard.admin.conflicts.title',
        loadComponent: () => import('./sections/conflicts/admin-conflicts-section').then((m) => m.AdminConflictsSection),
      },
      // Filet de sécurité : la redirection globale `/dashboard` -> `/dashboard/profile` (app.routes.ts)
      // suppose une route `profile`, qui n'existe pas côté admin — sans ce catch-all, l'admin
      // atterrit sur le fallback générique au lieu de son dashboard.
      { path: '**', redirectTo: 'pros' },
    ],
  },
];
