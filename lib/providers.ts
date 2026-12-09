import type { Category, Coordinates, Listing, Provider } from './domain';

export const providerNames: Record<Provider, string> = { leboncoin: 'Leboncoin', facebook: 'Facebook Marketplace', ebay: 'eBay', dealabs: 'Dealabs', manual: 'Autre source' };
export const providerStatus: Record<Provider, string> = {
  leboncoin: 'Import manuel · accès partenaire requis pour une connexion',
  facebook: 'Import manuel · accès Marketplace non disponible pour ce compte',
  ebay: 'Recherche via l’API officielle eBay lorsqu’elle est connectée',
  dealabs: 'Flux RSS informatique · promotions marchands',
  manual: 'Import par URL et saisie des informations',
};

export function webUrl(raw: string) {
  const url = new URL(raw);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('URL HTTP(S) requise.');
  return url;
}

export function normalizeListing(raw: string) {
  const url = webUrl(raw);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const provider: Provider = host === 'leboncoin.fr' ? 'leboncoin' : ['facebook.com', 'm.facebook.com', 'web.facebook.com'].includes(host) ? 'facebook' : host === 'ebay.fr' ? 'ebay' : host === 'dealabs.com' ? 'dealabs' : 'manual';
  const id = provider === 'leboncoin' ? url.pathname.match(/^\/ad\/[^/]+\/(\d+)/)?.[1] : provider === 'facebook' ? url.pathname.match(/^\/marketplace\/item\/(\d+)/)?.[1] : undefined;
  if (id) return { url: provider === 'leboncoin' ? 'https://www.leboncoin.fr' + url.pathname.replace(/\/$/, '') : 'https://www.facebook.com/marketplace/item/' + id, provider, key: provider + ':' + id };
  const ebayId = provider === 'ebay' ? url.pathname.match(/^\/itm\/(?:[^/]+\/)?(\d+)\/?$/)?.[1] : undefined;
  if (ebayId) return { url: 'https://www.ebay.fr/itm/' + ebayId, provider, key: 'ebay:' + ebayId };
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_') || key === 'fbclid') url.searchParams.delete(key);
  url.searchParams.sort();
  url.pathname = url.pathname.replace(/\/$/, '') || '/';
  return { url: url.href, provider, key: url.href };
}

export function distanceKm(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180;
  const latitude = (b.latitude - a.latitude) * rad;
  const longitude = (b.longitude - a.longitude) * rad;
  const chord = Math.sin(latitude / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(longitude / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, chord)));
}

export type Search = { term?: string; category?: Category; max?: number; city?: string; radius?: { center: Coordinates; km: number } };
export interface MarketplaceAdapter {
  status: string;
  search(listings: Listing[], filters: Search): Listing[];
}
export const adapters = Object.fromEntries(Object.entries(providerStatus).map(([provider, status]) => [provider, {
  status,
  search(listings: Listing[], filters: Search) {
    return listings.filter(item => item.provider === provider &&
      (!filters.term || (item.title + ' ' + item.description).toLocaleLowerCase('fr').includes(filters.term.toLocaleLowerCase('fr'))) &&
      (!filters.category || filters.category === item.category) &&
      (filters.max === undefined || item.ask <= filters.max) &&
      (!filters.city || item.city.toLocaleLowerCase('fr').includes(filters.city.toLocaleLowerCase('fr'))) &&
      (!filters.radius || item.coordinates !== undefined && distanceKm(filters.radius.center, item.coordinates) <= filters.radius.km));
  },
}])) as Record<Provider, MarketplaceAdapter>;
