import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { database } from './db';
import { workspaces } from './schema';
import { updateWorkspace, readWorkspace } from './workspace';

import type { Category } from './domain';

export type Watch = { id: string; term: string; category: Category; max: number; checked?: string; attempted?: string; error?: boolean; results: Deal[] };
export type Deal = { id: string; title: string; url: string; image: string; total: number };

const amount = z.object({ currency: z.literal('EUR'), value: z.string().regex(/^\d{1,6}(\.\d{1,2})?$/) }).transform(p => Math.round(Number(p.value) * 100));
const item = z.object({
  itemId: z.string(), title: z.string().min(1).max(200), itemWebUrl: z.url(),
  image: z.object({ imageUrl: z.url() }).optional(), price: amount,
  shippingOptions: z.array(z.object({ shippingCost: amount })).min(1),
});
let cached: { token: string; expires: number } | undefined;

export function ebayReady() {
  return Boolean(process.env.EBAY_CLIENT_ID?.trim() && process.env.EBAY_CLIENT_SECRET?.trim());
}

async function token() {
  if (cached && cached.expires > Date.now()) return cached.token;
  const credentials = Buffer.from(process.env.EBAY_CLIENT_ID + ':' + process.env.EBAY_CLIENT_SECRET).toString('base64');
  const response = await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST',
    headers: { authorization: 'Basic ' + credentials, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }),
    signal: AbortSignal.timeout(8000), cache: 'no-store',
  });
  if (!response.ok) throw new Error('eBay authorization failed');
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
    const total = value.price + Math.min(...value.shippingOptions.map(p => p.shippingCost));
    if (link.protocol !== 'https:' || !['ebay.fr', 'www.ebay.fr'].includes(link.hostname) || total > max) continue;
    const image = value.image?.imageUrl;
    results.set(value.itemId, { id: value.itemId, title: value.title, url: link.href, total, image: image?.startsWith('https://') ? image : '' });
  }
  return [...results.values()].sort((a, b) => a.total - b.total).slice(0, 10);
}

async function ebaySearch(watch: Watch) {
  const url = new URL('https://api.ebay.com/buy/browse/v1/item_summary/search');
  url.search = new URLSearchParams({
    q: watch.term, limit: '50', sort: 'newlyListed',
    filter: 'conditionIds:{3000},buyingOptions:{FIXED_PRICE},deliveryCountry:FR,price:[..' + (watch.max / 100).toFixed(2) + '],priceCurrency:EUR',
  }).toString();
  const response = await fetch(url, {
    headers: { authorization: 'Bearer ' + await token(), 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_FR' },
    signal: AbortSignal.timeout(10000), cache: 'no-store',
  });
  if (!response.ok) throw new Error('eBay search failed');
  const payload = z.object({ itemSummaries: z.array(z.unknown()).optional() }).parse(await response.json());
  return eligibleDeals(payload.itemSummaries ?? [], watch.max);
}

export async function refreshWatches(userId: string) {
  if (!ebayReady()) return;
  const watches = (await readWorkspace(userId)).watches ?? [];
  const now = new Date();
  for (const watch of watches) {
    if (watch.attempted && +now - Date.parse(watch.attempted) < 60_000) continue;
    let results: Deal[] | undefined;
    try { results = await ebaySearch(watch); }
    catch { /* Keep the last successful results on upstream errors. */ }
    await updateWorkspace(userId, data => {
      const current = data.watches?.find(w => w.id === watch.id);
      if (!current || (current.attempted && current.attempted >= now.toISOString())) return;
      current.attempted = now.toISOString();
      current.error = results === undefined;
      if (results) { current.results = results; current.checked = now.toISOString(); }
    });
  }
}

export async function runScheduledWatch() {
  if (!ebayReady()) return 0;
  const rows = await database().select({ userId: workspaces.userId }).from(workspaces)
    .where(sql`jsonb_typeof(${workspaces.data}->'watches') = 'array' and ${workspaces.data}->'watches' <> '[]'::jsonb`).limit(20);
  await Promise.all(rows.map(row => refreshWatches(row.userId)));
  return rows.length;
}

export async function removeWatch(userId: string, id: string) {
  await updateWorkspace(userId, data => { data.watches = data.watches?.filter(w => w.id !== id); });
}
