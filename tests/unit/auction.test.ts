import { needsReview } from '../../lib/auction';
import { expect, test } from 'vitest';
import { cents, links, estimate, saveLot, type Draft } from '../../lib/auction';
import { emptyWorkspace } from '../../lib/domain';
const article = {
  name: 'Unit',
  category: 'GPU' as const,
  value: 5000,
  evidence: 'Synthetic',
};
const d: Draft = {
  revision: 0,
  url: 'https://www.interencheres.com/test/lot-123.html',
  title: 'Test',
  house: '',
  city: '',
  pickup: '',
  date: '',
  status: 'study',
  items: [article, article],
  hammer: 5000,
  actual: 5001,
  houseFee: 1428,
  online: 180,
  transport: 0,
  commission: 0,
  reserve: 0,
  repair: 0,
  target: 2500,
};
test('exact fees, binding ceiling and missing evidence', () => {
  expect(cents('1,09')).toBe(109);
  expect(() => cents('0.009')).toThrow();
  const result = estimate(d);
  expect(result.cost).toBe(5804);
  expect(estimate({ ...d, hammer: result.cap }).cost!).toBeLessThanOrEqual(
    7500,
  );
  expect(estimate({ ...d, hammer: result.cap! + 1 }).cost!).toBeGreaterThan(
    7500,
  );
  expect(estimate({ ...d, online: null }).cap).toBeNull();
  expect(
    estimate({ ...d, items: [{ ...article, evidence: '' }] }).cap,
  ).toBeNull();
  expect(estimate({ ...d, transport: 7501 }).cap).toBe(-1);
});
test('bounded direct links and scoped idempotent purchases', () => {
  expect(
    links(
      d.url +
        '?utm=abc ' +
        d.url +
        ' https://interencheres.com.example/test/lot-123',
    ),
  ).toEqual([d.url]);
  expect(links('x'.repeat(16000) + d.url)).toEqual([]);
  const w = emptyWorkspace();
  expect(saveLot(w, d, true)).toBeTruthy();
  expect(saveLot(w, d, false)).toBe('');
  expect(saveLot(w, { ...d, url: d.url + '?tracking=1' }, false)).toBeTruthy();
  const won = { ...d, status: 'won' as const, revision: 1 };
  expect(saveLot(w, won, false)).toBe('');
  expect(w.parts).toHaveLength(0);
  expect(saveLot(w, { ...won, revision: 2 }, true)).toBe('');
  expect(saveLot(w, { ...won, revision: 2 }, true)).toBeTruthy();
  expect(w.parts.map((p) => p.cost)).toEqual([2903, 2902]);
  expect(w.auctions).toHaveLength(1);
});
test('observation preserves a prior ceiling and an unpublished result', () => {
  const w = emptyWorkspace();
  const observed = {
    ...d,
    city: 'Lille',
    date: '2027-01-02',
    saleTime: '11:00',
    pickup: 'Roubaix',
    slot: '2027-01-04 10–11',
    status: 'observe' as const,
    actual: null,
  };
  expect(needsReview(observed)).toBe(true);
  expect(needsReview({ ...observed, condition: 'Testé' })).toBe(false);
  expect(saveLot(w, observed, false)).toBe('');
  expect(w.auctions?.[0].history[0]).toMatchObject({
    status: 'observe',
    hammer: null,
    cap: estimate(d).cap,
  });
  expect(estimate(observed).profit).toBeNull();
  expect(
    saveLot(w, { ...observed, revision: 1, actual: 2500 }, true),
  ).toBeTruthy();
  expect(w.parts).toHaveLength(0);
});
