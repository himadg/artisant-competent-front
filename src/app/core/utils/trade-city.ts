import type { ParamMap } from '@angular/router';
import type { TranslocoService } from '@jsverse/transloco';
import { CITIES_MAP, getCity } from '../../data/cities';
import type { City } from '../../shared/interfaces/city';
import type { TradeCityState } from '../../shared/interfaces/trade-city-state';

/**
 * Résout la ville d'une page métier depuis `/job/:trade/:city`.
 * L'ancien format `?city=` et les villes inconnues sont redirigés vers l'URL canonique.
 */
export function resolveTradeCity(tradeSlug: string, params: ParamMap, query: ParamMap): TradeCityState {
  const legacySlug = query.get('city');
  if (legacySlug) {
    const target = getCity(legacySlug) ? ['/job', tradeSlug, legacySlug] : ['/job', tradeSlug];
    return { redirect: target, city: null, nearbyCities: [] };
  }

  const citySlug = params.get('city');
  const city = citySlug ? (getCity(citySlug) ?? null) : null;
  if (citySlug && !city) {
    return { redirect: ['/job', tradeSlug], city: null, nearbyCities: [] };
  }

  const nearbyCities = (city?.nearbyCities ?? [])
    .map((slug) => CITIES_MAP.get(slug))
    .filter((c): c is City => !!c)
    .map((c) => ({ city: c, tradeSlug }));

  return { redirect: null, city, nearbyCities };
}

/** Paramètres d'interpolation des meta : « à {ville} » seulement si une ville est sélectionnée. */
export function tradeMetaParams(transloco: TranslocoService, city: City | null) {
  return {
    city: city?.name ?? '',
    atCity: city ? transloco.translate<string>('jobs.atCity', { city: city.name }) : '',
  };
}
