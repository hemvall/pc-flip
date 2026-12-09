import { randomUUID } from 'node:crypto';
import type { Category, Coordinates, Listing, Workspace } from './domain';
import { normalizeListing } from './providers';
import { euroAmounts } from './negotiation';

export type Candidate = { title: string; url: string; category: Category; ask: number; city?: string; description?: string; coordinates?: Coordinates; published?: string; image?: string; shipping?: number };
export type Origin = 'manual' | 'alert' | 'capture' | 'provider' | 'promotion';

export function ingestListings(workspace: Workspace, entries: Candidate[], origin: Origin, at: string, searchId?: string) {
  const index = new Map(workspace.listings.map(l => [normalizeListing(l.url).key, l]));
  const inserted: Listing[] = [];
  let updated = 0;
  for (const entry of entries) {
    let source;
    try { source = normalizeListing(entry.url); } catch { continue; }
    const existing = index.get(source.key);
    if (existing) {
      if (origin === 'promotion' && existing.provider === 'dealabs' && entry.image && !existing.image) existing.image = entry.image;
      if (searchId && !existing.searchIds?.includes(searchId)) existing.searchIds = [...(existing.searchIds ?? []), searchId];
      const purchased = existing.negotiation?.stage === 'purchased' || workspace.parts.some(p => p.listingId === existing.id);
      if ((origin === 'provider' || origin === 'alert' || origin === 'promotion') && !purchased && entry.ask !== existing.ask
        && (!existing.seenAt || Date.parse(at) > Date.parse(existing.seenAt))) {
        const previous = existing.priceHistory ?? [{ cents: existing.ask, at: existing.seenAt ?? at }];
        existing.priceHistory = [...previous, { cents: entry.ask, at }].slice(-30);
        existing.ask = entry.ask;
        if (entry.shipping !== undefined) existing.costs = { ...existing.costs, shipping: entry.shipping };
        updated++;
      }
      if (!existing.seenAt || Date.parse(at) > Date.parse(existing.seenAt)) existing.seenAt = at;
      continue;
    }
    const listing: Listing = {
      id: randomUUID(), source: origin, provider: source.provider, url: source.url, title: entry.title, category: entry.category,
      ask: entry.ask, city: entry.city ?? '', description: entry.description ?? '', published: entry.published ?? '', image: entry.image ?? '',
      coordinates: entry.coordinates, quotes: [], budget: null, messages: [], seenAt: at,
      costs: entry.shipping === undefined ? undefined : { shipping: entry.shipping },
      searchIds: searchId ? [searchId] : undefined, priceHistory: [{ cents: entry.ask, at }],
    };
    index.set(source.key, listing);
    inserted.push(listing);
  }
  workspace.listings.unshift(...inserted);
  return { inserted, updated };
}

export function confirmExtractedPrices(entries: Candidate[], text: string) {
  const urls = [...text.matchAll(/https?:\/\/[^\s<>"']+/g)];
  const accepted: Candidate[] = [];
  for (const entry of entries) {
    const index = urls.findIndex(url => url[0] === entry.url);
    if (index < 0) continue;
    const link = urls[index];
    const start = index > 0 ? urls[index - 1].index! + urls[index - 1][0].length : 0;
    const end = index + 1 < urls.length ? urls[index + 1].index! : text.length;
    const before = euroAmounts(text.slice(start, link.index));
    const after = euroAmounts(text.slice(link.index! + link[0].length, end));
    if (before.at(-1) === entry.ask || after[0] === entry.ask) accepted.push(entry);
  }
  return accepted;
}
