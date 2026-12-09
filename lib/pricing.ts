import type { Listing, Quote } from './domain';
import { identifyHardware } from './components-id';

export function withMarketComparables(listing: Listing, listings: Listing[], now = Date.now()): Listing {
  const hardware = identifyHardware(listing.title, listing.description);
  if (!hardware.key || listing.source === 'promotion' || listing.provider === 'dealabs') return listing;
  const quotes: Quote[] = [...listing.quotes];
  const duplicate = new Set([listing.url, ...quotes.map(q => q.url)]);
  const recent = now - 14 * 86400000;
  for (const other of listings) {
    if (quotes.length >= listing.quotes.length + 12) break;
    if (other.source === 'promotion' || other.provider === 'dealabs' || other.id === listing.id || other.category !== listing.category || duplicate.has(other.url) ||
        !other.seenAt || Date.parse(other.seenAt) < recent || other.negotiation?.stage === 'purchased' ||
        /pour pièces|hors service|défectueux|for parts/i.test(other.title)) continue;
    if (identifyHardware(other.title, other.description).key !== hardware.key) continue;
    quotes.push({ url: other.url, cents: other.ask + (other.costs?.shipping ?? 0), sold: false, provenance: 'active' });
    duplicate.add(other.url);
  }
  return quotes.length === listing.quotes.length ? listing : { ...listing, quotes };
}

export function latestPriceDrop(listing: Listing) {
  const previous = listing.priceHistory?.at(-2);
  return previous ? Math.max(0, previous.cents - listing.ask) : 0;
}
