import { describe, expect, it } from 'vitest';
import { assess, compatibility, emptyWorkspace, ledger, type Listing, type Part } from '../../lib/domain';
import { adapters, normalizeListing, webUrl } from '../../lib/providers';

const listing: Listing = { id: '1', title: 'RTX 3060', category: 'GPU', ask: 15000, budget: 12000, provider: 'facebook',
  url: 'https://facebook.com/marketplace/item/1/', city: 'Paris', image: '', description: '', published: '', quotes: [], messages: [] };
const part: Part = { id: 'p', category: 'CPU', title: 'CPU', cost: 10000, value: 16000, date: '2026-01-01', source: '',
  condition: '', warranty: '', tests: '', status: 'stock', specs: { socket: 'AM5', ram: '', format: '', watts: 105, length: 0, height: 0 } };

describe('manual providers', () => {
  it('deduplicates equivalent marketplace listing URLs', () => {
    expect(normalizeListing(listing.url).key).toBe(normalizeListing('https://m.facebook.com/marketplace/item/1?ref=abc').key);
    expect(normalizeListing('https://www.leboncoin.fr/ad/informatique/132?a=1').key).toBe('leboncoin:132');
    expect(() => webUrl('javascript:alert(1)')).toThrow();
  });
  it('filters only saved listings from the respective provider', () => {
    expect(adapters.facebook.search([listing], { city: 'par', term: 'rtx', max: 15000 })).toEqual([listing]);
    expect(adapters.facebook.search([listing], { max: 14999 })).toEqual([]);
    expect(adapters.leboncoin.search([listing], {})).toEqual([]);
    const tagged = { ...listing, coordinates: { latitude: 48.8566, longitude: 2.3522 } };
    const center = { latitude: 48.859, longitude: 2.351 };
    expect(adapters.facebook.search([listing, tagged], { radius: { center, km: 1 } })).toEqual([tagged]);
    expect(adapters.facebook.search([tagged], { radius: { center, km: .1 } })).toEqual([]);
  });
});

describe('valuation and bookkeeping', () => {
  it('leaves value unknown without sources and clamps an offer to budget', () => {
    expect(assess(listing)).toMatchObject({ value: null, score: null, offer: 12000 });
  });
  it('prioritizes the median of declared sold comparables over asks and AI', () => {
    const quotes = [
      { url: 'https://example.com/1', cents: 10000, sold: true },
      { url: 'https://example.com/2', cents: 20000, sold: true },
      { url: 'https://example.com/3', cents: 60000, sold: false },
    ];
    expect(assess({ ...listing, budget: 10000, quotes, ai: { estimate: 40000, model: 'RTX', risks: [], missing: [] } })).toMatchObject({ value: 15000, ceiling: 10000, offer: 10000, margin: 0, confidence: 'faible', score: 49 });
  });
  it('excludes sold hardware from tied-up capital and subtracts all sale costs', () => {
    const workspace = emptyWorkspace();
    workspace.parts = [{ ...part, buildId: 'b' }];
    workspace.builds = [{ id: 'b', name: 'PC', expenses: 2000, estimate: 20000 }];
    expect(ledger(workspace)).toMatchObject({ capital: 12000, stock: 16000, realized: 0 });
    workspace.builds[0].sale = { revenue: 22000, fees: 500, date: '2026-01-21' };
    expect(ledger(workspace)).toMatchObject({ capital: 0, stock: 0, realized: 9500, turnover: 20, byCategory: { CPU: 9500 } });
  });
  it('reports conflicts separately from incomplete specs', () => {
    expect(compatibility([part, { ...part, category: 'Carte mère', specs: { ...part.specs, socket: 'AM4', format: 'ATX' } },
      { ...part, category: 'Boîtier', specs: { ...part.specs, format: 'mATX' } },
      { ...part, category: 'Alimentation', specs: { ...part.specs, watts: 0 } }]))
      .toEqual({ issues: ['Socket du processeur', 'Format de la carte mère'], unknown: ['Puissance de l’alimentation'] });
  });
});
