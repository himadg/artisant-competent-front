import type { City } from './city';

export interface TradeServiceInfo {
  type: string;
  name: string;
  description: string;
}

/** Sous-ensemble du contenu i18n d'un métier (ou d'une partie de page multi-métiers) utile au JSON-LD. */
export interface TradeSeoPart {
  name?: string;
  verifiedBadge?: string;
  service?: TradeServiceInfo;
  howToName?: string;
  howItWorks?: { title: string; steps: string[] };
  faq?: { items: { q: string; a: string }[] };
}

export interface TradeSeoContent extends TradeSeoPart {
  name: string;
  pageTitle: string;
  parts?: TradeSeoPart[];
}

export interface TradeJsonLdInput {
  tradeSlug: string;
  content: TradeSeoContent;
  city: City | null;
  labels: { home: string; jobs: string; stepNames: string[] };
}
