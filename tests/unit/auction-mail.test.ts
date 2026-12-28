import { test, expect, vi, afterEach } from 'vitest';
import { emptyWorkspace } from '../../lib/domain';
import {
  configure,
  pollAlerts,
  candidates,
  importBatch,
} from '../../lib/auction-mail';
import {
  decision,
  estimate,
  resale,
  saveLot,
  defaults,
} from '../../lib/auction';

const w = emptyWorkspace();
vi.mock('../../lib/workspace', () => ({
  readWorkspace: async () => w,
  updateWorkspace: async (id: string, update: (data: typeof w) => void) => {
    expect(id).toBe('owner');
    update(w);
  },
}));
const owner = { id: 'owner', email: 'owner@example.test' };
const sender = 'synthetic@interencheres.com';
const form = {
  ...defaults,
  keywords: 'GPU',
  sender,
  sample: 'first@example.test',
};
function setup() {
  for (const [k, v] of Object.entries({
    MARKETPLACE_OWNER: owner.email,
    CLIENT_ID: 'test',
    CLIENT_SECRET: 'test',
    REFRESH_TOKEN: 'test',
    ALERT_LABEL_ID: 'Label_1',
    AUCTION_LABEL_ID: 'Label_2',
  }))
    vi.stubEnv('GMAIL_' + k, v);
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
test('test one chosen alert then opt in, poll two alerts, ignore duplicates and verify metadata before bodies', async () => {
  setup();
  let invalid = false;
  const network = vi.fn(async (input: string, options: RequestInit) => {
    const u = new URL(input);
    if (u.hostname === 'oauth2.googleapis.com') {
      expect(options.method).toBe('POST');
      return Response.json({ access_token: 'mock' });
    }
    expect(u.hostname).toBe('gmail.googleapis.com');
    if (u.pathname.endsWith('messages')) {
      expect(u.searchParams.get('labelIds')).toBe('Label_2');
      const q = u.searchParams.get('q')!;
      expect(q).toContain('from:' + sender + ' subject:alerte');
      return Response.json({
        messages: (invalid
          ? ['bad']
          : q.includes('rfc822msgid:first@example.test')
            ? ['first']
            : ['first', 'second']
        ).map((id) => ({ id })),
      });
    }
    const ids = u.pathname.endsWith('first') ? [101, 102] : [102, 103];
    const html = ids
      .map(
        (id) =>
          '<a href="https://www.interencheres.com/demo/lot-' +
          id +
          '.html?track=secret">GPU sample</a>',
      )
      .join('\n');
    const headers = [
      ['From', sender],
      ['Subject', 'Alerte test'],
      ['Message-ID', '<first@example.test>'],
      [
        'Authentication-Results',
        'mx.google.com; dmarc=' +
          (invalid ? 'fail' : 'pass') +
          ' header.from=interencheres.com',
      ],
    ].map(([name, value]) => ({ name, value }));
    return Response.json({
      internalDate: Date.now(),
      labelIds: ['Label_2'],
      payload: {
        headers,
        mimeType: 'text/html',
        body: { data: Buffer.from(html).toString('base64url') },
      },
    });
  });
  vi.stubGlobal('fetch', network);
  await configure({ ...owner, email: 'other@example.test' }, 'test', form);
  await pollAlerts(owner);
  await expect(
    configure(owner, 'test', { ...form, sender: 'x@example.test' }),
  ).rejects.toThrow();
  expect(network).not.toHaveBeenCalled();
  await configure(owner, 'test', form);
  expect(w.auctionFeed?.enabled).toBe(false);
  expect(w.auctionFeed?.sample).toBe(2);
  expect(w.auctions).toBeUndefined();
  await configure(owner, 'enable', w.auctionFeed!.verified);
  expect(w.auctions).toHaveLength(3);
  expect(w.auctions![0].received).toBeTruthy();
  expect(JSON.stringify(w)).not.toMatch(/track=|GPU sample|first@example.test/);
  expect(decision(w.auctions![0]).score).toBeNull();
  expect(w.parts).toHaveLength(0);
  invalid = true;
  w.auctionFeed!.attempt = undefined;
  expect((await pollAlerts(owner)).issue).toMatch(/refusée/);
  expect(network.mock.calls.some(([u]) => u.includes('/bad?format=full'))).toBe(
    false,
  );
  await configure(owner, 'disable', null);
  expect(w.auctionFeed).toBeUndefined();
  expect(w.auctions).toHaveLength(3);
});
test('rejects unsupported sources and oversized mail', () => {
  expect(() =>
    candidates(
      { mimeType: 'text/plain', body: { data: 'a'.repeat(400001) } },
      '',
    ),
  ).toThrow();
  expect(() =>
    candidates(
      {
        mimeType: 'text/plain',
        body: {
          data: Buffer.from('https://example.test/demo/lot-123').toString(
            'base64url',
          ),
        },
      },
      '',
    ),
  ).toThrow();
});
test('sold unit prices override asking prices, bounded by total budget, with quantity and pickup risk', () => {
  const w = emptyWorkspace();
  importBatch(
    w,
    {
      id: 'unique',
      received: '2025-01-01T00:00:00Z',
      lots: [
        {
          url: 'https://www.interencheres.com/demo/lot-205.html',
          title: 'Sample',
        },
      ],
    },
    defaults,
  );
  const d = {
    ...w.auctions![0],
    houseFee: 0,
    online: 0,
    commission: 0,
    reserve: 0,
    transport: 0,
    repair: 0,
    hammer: 10000,
    valuation: 500000,
    house: 'Test',
    city: 'Lille',
    condition: 'Testé',
    pickup: 'Roubaix',
    date: '2099-01-01',
    slot: '12h',
    saleTime: '10h',
    items: [
      {
        ...w.auctions![0].items[0],
        name: 'GPU test',
        quantity: 2,
        refs: [10000, 12000, 11000, 30000].map((price, i) => ({
          price,
          source: 'sample' + i,
          date: new Date().toISOString().slice(0, 10),
          kind: i === 3 ? ('ask' as const) : ('sold' as const),
        })),
      },
    ],
  };
  expect(resale(d)).toMatchObject({ low: 20000, central: 22000, high: 24000 });
  expect(estimate(d)).toMatchObject({ cap: 15000, cost: 10000 });
  expect(decision(d, { ...defaults, radius: 20, budget: 13500 })).toMatchObject(
    { score: null, limit: 13500 },
  );
  expect(
    decision({ ...d, distance: 12 }, { ...defaults, radius: 20, budget: 13500 })
      .score,
  ).toBe(50);
  expect(saveLot(w, d, false)).toBe('');
  expect(w.auctions![0].received).toBe(d.received);
});
