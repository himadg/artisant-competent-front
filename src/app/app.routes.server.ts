import { RenderMode, ServerRoute } from '@angular/ssr';
import { CITIES } from './data/cities';
import { TRADES } from './data/trades';

export const serverRoutes: ServerRoute[] = [
  // Routes protégées → CSR
  { path: 'dashboard', renderMode: RenderMode.Client },
  { path: 'dashboard/**', renderMode: RenderMode.Client },
  { path: 'admin/professionals/**', renderMode: RenderMode.Client },
  { path: 'auth/**', renderMode: RenderMode.Client },
  // CSR obligatoire : l'en-tête X-Print-Token posé par Playwright doit s'appliquer à l'appel API
  // fait par Angular lui-même dans le navigateur, pas être retransmis manuellement depuis un SSR.
  { path: 'print/quote/**', renderMode: RenderMode.Client },
  { path: 'print/mission-completion-report/**', renderMode: RenderMode.Client },

  // Résultats dépendant des query params (+ sessionStorage) → CSR
  { path: 'search-pro', renderMode: RenderMode.Client },

  // Pages statiques → prérendu au build
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'about-us', renderMode: RenderMode.Prerender },
  { path: 'pro-why-join-us', renderMode: RenderMode.Prerender },
  { path: 'jobs', renderMode: RenderMode.Prerender },
  { path: 'affiliation', renderMode: RenderMode.Prerender },
  { path: 'contact', renderMode: RenderMode.Prerender },
  { path: 'seo-batiment', renderMode: RenderMode.Prerender },
  { path: 'cmod/formule', renderMode: RenderMode.Prerender },
  { path: 'coming-soon', renderMode: RenderMode.Prerender },
  { path: 'cities', renderMode: RenderMode.Prerender },
  { path: 'blog', renderMode: RenderMode.Prerender },
  { path: 'faq', renderMode: RenderMode.Prerender },
  { path: 'urgences', renderMode: RenderMode.Prerender },
  { path: 'guidance', renderMode: RenderMode.Prerender },
  { path: 'steps', renderMode: RenderMode.Prerender },
  { path: 'terms-of-use', renderMode: RenderMode.Prerender },
  { path: 'terms-of-sale', renderMode: RenderMode.Prerender },
  { path: 'privacy-policy', renderMode: RenderMode.Prerender },
  { path: 'legal-notice', renderMode: RenderMode.Prerender },
  { path: 'cookie-policy', renderMode: RenderMode.Prerender },
  { path: 'cancellation-policy', renderMode: RenderMode.Prerender },

  // Pages métier → prérendu statique par métier
  { path: 'job/electrician', renderMode: RenderMode.Prerender },
  { path: 'job/locksmith', renderMode: RenderMode.Prerender },
  { path: 'job/plumber-sanitary', renderMode: RenderMode.Prerender },
  { path: 'job/drain-unblocker', renderMode: RenderMode.Prerender },
  { path: 'job/heating', renderMode: RenderMode.Prerender },
  { path: 'job/hvac', renderMode: RenderMode.Prerender },
  { path: 'job/glazier', renderMode: RenderMode.Prerender },
  { path: 'job/pest-control', renderMode: RenderMode.Prerender },

  // Pages ville → prérendu pour chaque ville
  {
    path: 'city/:city',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      return CITIES.map((city) => ({ city: city.slug }));
    },
  },

  // Pages métier/ville → prérendu avec getPrerenderParams
  {
    path: 'job/:trade/:city',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      return TRADES.flatMap((trade) => CITIES.map((city) => ({ trade: trade.slug, city: city.slug })));
    },
  },

  // Retour de la page de paiement Stripe : propre à l'utilisateur connecté, rendu côté client.
  { path: 'payment/return', renderMode: RenderMode.Client },

  // Toutes les autres pages publiques → SSR à la demande
  { path: '**', renderMode: RenderMode.Server },
];
