import type { TradeJsonLdInput, TradeSeoPart } from '../../shared/interfaces/trade-seo-content';

const SITE_URL = 'https://artisan-competent.com';
const COVERED_CITIES = ['Paris', 'Lyon', 'Marseille'];

const ORGANIZATION = {
  '@type': 'Organization',
  name: 'Artisan Compétent',
  url: `${SITE_URL}/`,
  logo: `${SITE_URL}/assets/img/logo.webp`,
  address: {
    '@type': 'PostalAddress',
    streetAddress: '66 avenue des Champs-Élysées',
    postalCode: '75008',
    addressLocality: 'Paris',
    addressCountry: 'FR',
  },
};

/** Graphe Schema.org d'une page métier : Service(s), FAQPage, HowTo(s) et BreadcrumbList. */
export function buildTradeJsonLd({ tradeSlug, content, city, labels }: TradeJsonLdInput) {
  const parts: TradeSeoPart[] = content.parts ?? [content];
  const tradeUrl = `${SITE_URL}/job/${tradeSlug}`;
  const areaServed = (city ? [city.name] : COVERED_CITIES).map((name) => ({ '@type': 'City', name }));

  const services = parts.map((part) => ({
    '@type': 'Service',
    serviceType: part.service?.type ?? part.name ?? content.name,
    name: part.service?.name ?? content.pageTitle,
    // Repli sur l'encadré « En bref » pour les métiers sans bloc `service` dédié
    description: part.service?.description ?? part.verifiedBadge ?? content.verifiedBadge,
    provider: ORGANIZATION,
    areaServed,
    availableChannel: {
      '@type': 'ServiceChannel',
      serviceUrl: tradeUrl,
    },
  }));

  const faqItems = parts.flatMap((part) => part.faq?.items ?? []);
  const faqPage = faqItems.length
    ? {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      }
    : null;

  const howTos = parts
    .filter((part) => part.howItWorks?.steps?.length)
    .map((part) => ({
      '@type': 'HowTo',
      name: part.howToName ?? part.howItWorks!.title,
      step: part.howItWorks!.steps.map((text, i) => ({
        '@type': 'HowToStep',
        position: i + 1,
        ...(labels.stepNames[i] ? { name: labels.stepNames[i] } : {}),
        text,
      })),
    }));

  const crumbs = [
    { name: labels.home, item: `${SITE_URL}/` },
    { name: labels.jobs, item: `${SITE_URL}/jobs` },
    { name: content.name, item: tradeUrl },
    ...(city ? [{ name: city.name, item: `${tradeUrl}/${city.slug}` }] : []),
  ];
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, i) => ({ '@type': 'ListItem', position: i + 1, ...crumb })),
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [...services, ...(faqPage ? [faqPage] : []), ...howTos, breadcrumb],
  };
}
