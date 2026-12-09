import { afterEach, describe, expect, it, vi } from 'vitest';
import { assess, emptyWorkspace, type Listing } from '../../lib/domain';
import { confirmExtractedPrices, ingestListings } from '../../lib/ingestion';
import { allowsDraft, availableStages, draftOpening, euroAmounts, replyPlan, transition } from '../../lib/negotiation';
import { withMarketComparables } from '../../lib/pricing';
import { identifyHardware } from '../../lib/components-id';
import { filterCandidates, fetchProvider, searchAuthorized } from '../../lib/marketplace-connectors';
import { eligibleMessage, extractMimeText } from '../../lib/gmail-alerts';

const at = '2026-12-01T10:00:00Z';
const sellerUrl = 'https://www.leboncoin.fr/ad/informatique/123';
const candidate = { title: 'RTX 3060 12 Go', category: 'GPU' as const, ask: 15000, url: sellerUrl };
const watch = { id: '1', term: 'RTX 3060', category: 'GPU' as const, max: 16000, results: [] };
const makeListing = (): Listing => ({ ...candidate, id: '1', provider: 'leboncoin', description: '', city: '', published: '', image: '', quotes: [], budget: 14000, messages: [] });

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('acquisition', () => {
  it('deduplicates tracked URLs, records price changes once and preserves user edits', () => {
    const data = emptyWorkspace();
    expect(ingestListings(data, [candidate, { ...candidate, url: sellerUrl + '?utm_source=mail' }], 'alert', at).inserted).toHaveLength(1);
    data.listings[0].disposition = 'saved';
    expect(ingestListings(data, [{ ...candidate, ask: 14000 }], 'provider', '2026-12-02T10:00:00Z', 'watch1').updated).toBe(1);
    expect(ingestListings(data, [{ ...candidate, ask: 17000 }], 'alert', at).updated).toBe(0);
    expect(data.listings[0]).toMatchObject({ ask: 14000, searchIds: ['watch1'], disposition: 'saved', priceHistory: [{ cents: 15000 }, { cents: 14000 }] });
  });

  it('requires an explicit URL and nearby euro amount in pasted alerts', () => {
    expect(confirmExtractedPrices([candidate], 'RTX 3060 150 € at ' + sellerUrl)).toHaveLength(1);
    expect(confirmExtractedPrices([{ ...candidate, ask: 14000 }], 'RTX 3060 150 € at ' + sellerUrl)).toHaveLength(0);
    expect(confirmExtractedPrices([candidate], 'RTX 3060 150 €')).toHaveLength(0);
  });

  it('filters by landed cost, locality and recency', () => {
    const local = { ...candidate, published: at, coordinates: { latitude: 50.63, longitude: 3.06 }, city: 'Lille' };
    const filtered = filterCandidates([local, { ...local, shipping: 1500 }, { ...local, city: 'Paris' }, { ...local, published: '2026-11-01' }],
      { ...watch, city: 'Lille', days: 5, radius: { km: 2, center: { latitude: 50.63, longitude: 3.06 } } }, Date.parse(at));
    expect(filtered).toEqual([local]);
  });

  it('retries transient errors once and never retries a rejected credential', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(Response.json({ listings: [] }));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchProvider('https://feed.example.test')).resolves.toMatchObject({ status: 200 });
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockReset().mockResolvedValue(new Response(null, { status: 401 }));
    await expect(fetchProvider('https://feed.example.test')).rejects.toThrow('401');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('only accepts listing URLs from the configured authorized source', async () => {
    vi.stubEnv('LEBONCOIN_AUTHORIZED_FEED_URL', 'https://partner.example.test/search');
    vi.stubEnv('LEBONCOIN_AUTHORIZED_FEED_TOKEN', 'fixture');
    const fetch = vi.fn().mockResolvedValue(Response.json({ listings: [candidate, { ...candidate, url: 'https://www.facebook.com/marketplace/item/1' }, { ...candidate, url: 'https://www.leboncoin.fr/recherche' }] }));
    vi.stubGlobal('fetch', fetch);
    await expect(searchAuthorized('leboncoin', watch)).resolves.toEqual([candidate]);
    expect(fetch.mock.calls[0][1].headers.authorization).toBe('Bearer fixture');
  });

  it('checks authenticated Gmail sender evidence and extracts only readable MIME content', () => {
    const payload = {
      headers: [{ name: 'From', value: 'Le Bon Coin <alerte@news.leboncoin.fr>' }, { name: 'Authentication-Results', value: 'mx.google.com; dmarc=pass header.from=leboncoin.fr' }],
      mimeType: 'text/html', body: { data: Buffer.from('<a href="' + sellerUrl + '">RTX 3060 150 &euro;</a>').toString('base64url') },
    };
    expect(eligibleMessage(payload)).toBe(true);
    expect(eligibleMessage({ ...payload, headers: payload.headers.slice(0, 1) })).toBe(false);
    expect(extractMimeText(payload)).toContain('150 € ' + sellerUrl);
  });
});

describe('valuation and negotiation', () => {
  it('matches GPU memory variants and distinguishes active asks from sale evidence', () => {
    const listing = makeListing();
    const others: Listing[] = [
      { ...listing, id: '2', url: sellerUrl + '4', ask: 20000, seenAt: at },
      { ...listing, id: '3', url: sellerUrl + '5', title: 'RTX 3060 8 Go', ask: 7000, seenAt: at },
    ];
    expect(identifyHardware(listing.title).key).not.toBe(identifyHardware(others[1].title).key);
    const valued = assess(withMarketComparables(listing, others, Date.parse(at)));
    expect(valued).toMatchObject({ value: 18000, confidence: 'faible', score: 49, comparableCount: 1 });
    expect(valued.source).toContain('actives');
  });

  it('deducts purchase and resale costs and caps estimates with weak evidence', () => {
    const l = { ...makeListing(), costs: { shipping: 1000, travel: 500, resale: 1500, assumedValue: 20000 } };
    expect(assess(l)).toMatchObject({ confidence: 'faible', margin: 3500, resaleMargin: 2000, ceiling: 13000, score: 49 });
  });

  it('extracts euro offers, enforces the ceiling and requests category-specific proof', () => {
    const l = makeListing();
    l.messages.push({ kind: 'seller', text: 'Je peux faire 145 €.', at });
    const plan = replyPlan(l, 12500, 14000);
    expect(plan).toMatchObject({ counter: 14500, stop: false });
    expect(plan.amount).toBeLessThanOrEqual(14000);
    expect(plan.amount).toBeGreaterThan(12500);
    expect(replyPlan(l, 12500, null).amount).toBeNull();
    expect(draftOpening(l, false)).toContain('test en charge');
    expect(euroAmounts('je propose 1 200,50 €')).toEqual([120050]);
    expect(allowsDraft('je propose 1.200,50 €', 14000)).toBe(false);
    expect(allowsDraft('je propose 140 €', 14000)).toBe(true);
    expect(allowsDraft('je propose cent cinquante euros', 14000)).toBe(false);
  });

  it('schedules follow-ups and requires explicit state transitions', () => {
    const l = makeListing();
    expect(transition(l, 'purchased', at)).toBe(false);
    expect(transition(l, 'contacted', at)).toBe(true);
    expect(l.negotiation?.followUp).toBe('2026-12-03');
    expect(transition(l, 'negotiating', at)).toBe(true);
    expect(transition(l, 'agreement', at, 12500)).toBe(true);
    expect(l.negotiation).toMatchObject({ stage: 'agreement', agreed: 12500 });
    expect(availableStages('purchased')).toEqual([]);
  });
});
