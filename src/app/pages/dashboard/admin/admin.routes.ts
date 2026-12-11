import { Routes } from '@angular/router';

export const adminDashboardRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./shell/admin-dashboard-shell').then((m) => m.AdminDashboardShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'pending-pros' },
      {
        path: 'pending-pros',
        title: 'dashboard.admin.nav.pendingPros',
        loadComponent: () => import('./sections/pending-pros/admin-pending-pros-section').then((m) => m.AdminPendingProsSection),
      },
      {
        path: 'pros',
        title: 'dashboard.admin.nav.pros',
        loadComponent: () => import('./sections/pros/admin-pros-section').then((m) => m.AdminProsSection),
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
      { path: '**', redirectTo: 'pending-pros' },
    ],
  },
];
