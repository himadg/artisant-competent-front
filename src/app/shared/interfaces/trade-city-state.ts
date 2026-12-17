import type { City } from './city';

export interface NearbyTradeCity {
  city: City;
  tradeSlug: string;
}

/** Ville résolue pour une page métier, ou URL vers laquelle rediriger. */
export interface TradeCityState {
  redirect: string[] | null;
  city: City | null;
  nearbyCities: NearbyTradeCity[];
}
