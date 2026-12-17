import { Route, Routes } from '@angular/router';

/** Page métier servie sur `/job/<slug>` et `/job/<slug>/<ville>` (même composant, ville lue dans l'URL). */
const tradeRoutes = (slug: string, loadComponent: NonNullable<Route['loadComponent']>): Routes => [
  { path: slug, loadComponent },
  { path: `${slug}/:city`, loadComponent },
];

export const jobRoutes: Routes = [
  ...tradeRoutes('electrician', () => import('./electrician/electrician').then((c) => c.ElectricianPage)),
  ...tradeRoutes('locksmith', () => import('./locksmith/locksmith').then((c) => c.LocksmithPage)),
  ...tradeRoutes('plumber-sanitary', () => import('./plumber-sanitary/plumber-sanitary').then((c) => c.PlumberSanitaryPage)),
  ...tradeRoutes('drain-unblocker', () => import('./drain-unblocker/drain-unblocker').then((c) => c.DrainUnblockerPage)),
  ...tradeRoutes('heating', () => import('./heating/heating').then((c) => c.HeatingPage)),
  ...tradeRoutes('hvac', () => import('./hvac/hvac').then((c) => c.HvacPage)),
  ...tradeRoutes('painter-plasterer', () => import('./painter-plasterer/painter-plasterer').then((c) => c.PainterPlastererPage)),
  ...tradeRoutes('tiler-flooring', () => import('./tiler-flooring/tiler-flooring').then((c) => c.TilerFlooringPage)),
  // Métiers désactivés
  // ...tradeRoutes('glazier', () => import('./glazier/glazier').then((c) => c.GlazierPage)),
  // ...tradeRoutes('pest-control', () => import('./pest-control/pest-control').then((c) => c.PestControlPage)),
  { path: ':trade/:city', loadComponent: () => import('../job-city/job-city').then((c) => c.JobCityPage) },
];
