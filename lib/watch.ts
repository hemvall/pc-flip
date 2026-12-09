import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { database } from './db';
import { workspaces } from './schema';
import { updateWorkspace, readWorkspace } from './workspace';

import type { Category, Coordinates } from './domain';
import { ingestListings, type Candidate } from './ingestion';
import { authorizedFeed, fetchProvider, searchAuthorized, watchProviders, type WatchProvider } from './marketplace-connectors';

export type Watch = { id: string; term: string; category: Category; max: number; min?: number; provider?: WatchProvider; city?: string; days?: number; radius?: { center: Coordinates; km: number }; checked?: string; attempted?: string; error?: boolean; results: Deal[] };
export type Deal = { id: string; title: string; url: string; image: string; total: number; ask?: number; shipping?: number; city?: string; published?: string };

const amount = z.object({ currency: z.literal('EUR'), value: z.string().regex(/^\d{1,6}(\.\d{1,2})?$/) }).transform(p => Math.round(Number(p.value) * 100));
const item = z.object({
  itemId: z.string(), title: z.string().min(1).max(200), itemWebUrl: z.url(),
  image: z.object({ imageUrl: z.url() }).optional(), price: amount,
  itemLocation: z.object({ city: z.string().max(100).optional() }).optional(),
  itemCreationDate: z.iso.datetime({ offset: true }).optional(),
  shippingOptions: z.array(z.object({ shippingCost: amount })).min(1),
});
let cached: { token: string; expires: number } | undefined;

export function ebayReady() {
  return Boolean(process.env.EBAY_CLIENT_ID?.trim() && process.env.EBAY_CLIENT_SECRET?.trim());
}

async function token() {
  if (cached && cached.expires > Date.now()) return cached.token;
  const credentials = Buffer.from(process.env.EBAY_CLIENT_ID + ':' + process.env.EBAY_CLIENT_SECRET).toString('base64');
  const response = await fetchProvider('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST',
    headers: { authorization: 'Basic ' + credentials, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }),

  });

  const auth = z.object({ access_token: z.string().min(1), expires_in: z.number() }).parse(await response.json());
  cached = { token: auth.access_token, expires: Date.now() + Math.max(0, auth.expires_in - 60) * 1000 };
  return cached.token;
}

export function eligibleDeals(raw: unknown[], max: number) {
  const results = new Map<string, Deal>();
  for (const entry of raw) {
    const parsed = item.safeParse(entry);
    if (!parsed.success) continue;
    const value = parsed.data;
    const link = new URL(value.itemWebUrl);
    const shipping = Math.min(...value.shippingOptions.map(p => p.shippingCost));
    const total = value.price + shipping;
    if (link.protocol !== 'https:' || !['ebay.fr', 'www.ebay.fr'].includes(link.hostname) || total > max) continue;
    const image = value.image?.imageUrl;
    results.set(value.itemId, { id: value.itemId, title: value.title, url: link.href, total, ask: value.price, shipping, city: value.itemLocation?.city, published: value.itemCreationDate, image: image?.startsWith('https://') ? image : '' });
  }
  return [...results.values()].sort((a, b) => a.total - b.total).slice(0, 10);
}

async function ebaySearch(watch: Watch) {
  const url = new URL('https://api.ebay.com/buy/browse/v1/item_summary/search');
  url.search = new URLSearchParams({
    q: watch.term, limit: '50', sort: 'newlyListed',
    filter: 'conditionIds:{3000},buyingOptions:{FIXED_PRICE},deliveryCountry:FR,price:[..' + (watch.max / 100).toFixed(2) + '],priceCurrency:EUR',
  }).toString();
  const response = await fetchProvider(url, {
    headers: { authorization: 'Bearer ' + await token(), 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_FR' },

  });

  const payload = z.object({ itemSummaries: z.array(z.unknown()).optional() }).parse(await response.json());
  const cutoff = watch.days ? Date.now() - watch.days * 86400000 : null;
  return eligibleDeals(payload.itemSummaries ?? [], watch.max).filter(deal =>
    deal.total >= (watch.min ?? 0) && (!watch.city || deal.city?.toLowerCase().includes(watch.city.toLowerCase())) &&
    (cutoff === null || Boolean(deal.published && Date.parse(deal.published) >= cutoff)));
}

export function connectedFor(provider: WatchProvider) {
  return provider === 'ebay' ? ebayReady() : Boolean(authorizedFeed(provider));
}

async function refreshWatch(userId: string, watch: Watch) {
  const provider = watch.provider ?? 'ebay';
  if (!connectedFor(provider)) return;
  const now = new Date();
  const at = now.toISOString();
  let claimed = false;
  await updateWorkspace(userId, data => {
    const current = data.watches?.find(w => w.id === watch.id);
    if (!current || (current.attempted && +now - Date.parse(current.attempted) < 60_000)) return;
    current.attempted = at;
    claimed = true;
  });
  if (!claimed) return;

  let entries: Candidate[] | undefined;
  let results: Deal[] = [];
  try {
    if (provider === 'ebay') {
      results = await ebaySearch(watch);
      entries = results.map(deal => ({ ...deal, category: watch.category, ask: deal.ask ?? deal.total }));
    } else {
      entries = await searchAuthorized(provider, watch);
      results = entries.map(entry => ({ ...entry, id: entry.url, total: entry.ask + (entry.shipping ?? 0), image: entry.image ?? '' }));
    }
  } catch { /* Leave existing results intact. */ }

  await updateWorkspace(userId, data => {
    const current = data.watches?.find(w => w.id === watch.id);
    if (current?.attempted !== at) return;
    current.error = entries === undefined;
    if (entries) {
      current.results = results;
      current.checked = at;
      ingestListings(data, entries, 'provider', at, watch.id);
    }
  });
}

export async function refreshWatches(userId: string) {
  const watches = (await readWorkspace(userId)).watches ?? [];
  await Promise.all(watches.map(watch => refreshWatch(userId, watch)));
}


export async function runScheduledWatch() {
  if (!watchProviders.some(connectedFor)) return 0;
  const rows = await database().select({ userId: workspaces.userId }).from(workspaces)
    .where(sql`jsonb_typeof(${workspaces.data}->'watches') = 'array' and ${workspaces.data}->'watches' <> '[]'::jsonb`).limit(20);
  await Promise.all(rows.map(row => refreshWatches(row.userId)));
  return rows.length;
}

export async function removeWatch(userId: string, id: string) {
  await updateWorkspace(userId, data => { data.watches = data.watches?.filter(w => w.id !== id); });
}
