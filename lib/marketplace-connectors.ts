import { z } from 'zod';
import { categories, type Provider } from './domain';
import { distanceKm, normalizeListing } from './providers';
import type { Candidate } from './ingestion';
import type { Watch } from './watch';

export const watchProviders = ['ebay', 'leboncoin', 'facebook'] as const;
export type WatchProvider = typeof watchProviders[number];

export function authorizedFeed(source: 'leboncoin' | 'facebook') {
  const name = source.toUpperCase();
  const raw = process.env[name + '_AUTHORIZED_FEED_URL']?.trim();
  const token = process.env[name + '_AUTHORIZED_FEED_TOKEN']?.trim();
  if (!raw || !token) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? { url, token } : null;
  } catch { return null; }
}

export async function fetchProvider(url: URL | string, init: RequestInit = {}) {
  const request = () => fetch(url, { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000) });
  let response = await request();
  if ([502, 503, 504].includes(response.status)) {
    await new Promise(resolve => setTimeout(resolve, 300));
    response = await request();
  }
  if (!response.ok) throw new Error('Provider request failed (' + response.status + ')');
  return response;
}

const listing = z.object({
  title: z.string().trim().min(1).max(180), url: z.url().max(2048), category: z.enum(categories),
  ask: z.number().int().min(1).max(10000000), shipping: z.number().int().min(0).max(1000000).optional(),
  published: z.union([z.iso.datetime({ offset: true }), z.iso.date()]).optional(),
  description: z.string().max(2000).optional(), city: z.string().max(100).optional(),
  image: z.url().max(2048).refine(u => u.startsWith('https://')).optional(),
  coordinates: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).optional(),
});

function matchesLocation(entry: Candidate, watch: Watch) {
  if (watch.city && !entry.city?.toLocaleLowerCase('fr').includes(watch.city.toLocaleLowerCase('fr'))) return false;
  return !watch.radius || Boolean(entry.coordinates && distanceKm(watch.radius.center, entry.coordinates) <= watch.radius.km);
}

export function filterCandidates(entries: Candidate[], watch: Watch, now = Date.now()) {
  const cutoff = watch.days ? now - watch.days * 86400000 : null;
  const tokens = watch.term.normalize('NFKC').toLowerCase().split(/\s+/);
  return entries.filter(entry => {
    const title = entry.title.normalize('NFKC').toLowerCase();
    const total = entry.ask + (entry.shipping ?? 0);
    return entry.category === watch.category && tokens.every(term => title.includes(term)) &&
      total >= (watch.min ?? 0) && total <= watch.max && matchesLocation(entry, watch) &&
      (cutoff === null || Boolean(entry.published && Date.parse(entry.published) >= cutoff));
  });
}

export async function searchAuthorized(source: 'leboncoin' | 'facebook', watch: Watch) {
  const endpoint = authorizedFeed(source);
  if (!endpoint) throw new Error('Authorized feed not configured');
  const response = await fetchProvider(endpoint.url, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + endpoint.token, 'content-type': 'application/json' },
    body: JSON.stringify({
      provider: source, term: watch.term, category: watch.category, minimumCents: watch.min ?? 0,
      maximumCents: watch.max, city: watch.city || undefined, radius: watch.radius, recentDays: watch.days, limit: 50,
    }),
  });
  const result = z.object({ listings: z.array(z.unknown()).max(50) }).parse(await response.json());
  const accepted: Candidate[] = [];
  for (const raw of result.listings) {
    const parsed = listing.safeParse(raw);
    if (!parsed.success) continue;
    try {
      const url = normalizeListing(parsed.data.url);
      if (url.provider === source && url.key.startsWith(source + ':')) accepted.push({ ...parsed.data, url: url.url });
    } catch { /* Skip invalid listings returned by the source. */ }
  }
  return filterCandidates(accepted, watch).sort((a, b) => a.ask + (a.shipping ?? 0) - b.ask - (b.shipping ?? 0)).slice(0, 20);
}

export function sourceSearchLink(provider: Provider, term: string, maximum: number) {
  if (provider === 'facebook') return 'https://www.facebook.com/marketplace/search/?' + new URLSearchParams({ query: term, maxPrice: String(maximum / 100) });
  if (provider === 'leboncoin') return 'https://www.leboncoin.fr/recherche?' + new URLSearchParams({ text: term, price: 'min-' + maximum / 100 });
  return 'https://www.ebay.fr/sch/i.html?' + new URLSearchParams({ _nkw: term, _udhi: String(maximum / 100), LH_ItemCondition: '3000' });
}
