import { expect, it } from 'vitest';
import { parsePromotions } from '../../lib/dealabs';
import { emptyWorkspace } from '../../lib/domain';
import { opportunitiesCsv } from '../../lib/exports';
import { ingestListings } from '../../lib/ingestion';
import { withMarketComparables } from '../../lib/pricing';

const time = '2026-12-09T08:30:00Z';
const listing = (title: string, price: string, url: string, date = time) =>
  '<item><title><![CDATA[' + title + ']]></title><pepper:merchant name="Marchand" price="' + price +
  '"/><media:thumbnail url="https://static-pepper.dealabs.com/deal.jpg"/><link>' + url + '</link><pubDate>' + date + '</pubDate></item>';

it('collects current relevant promotions under the category budget', () => {
  const valid = 'https://www.dealabs.com/bons-plans/cpu-test-1234';
  const xml = '<rss><channel>' + [
    listing('Processeur Ryzen 5 7500F', '93,70€', valid),
    listing('Processeur Ryzen 5 7500F', '1 200,00€', valid.replace('1234', '1235')),
    listing('PC portable Ryzen 5 7500F', '93,70€', valid.replace('1234', '1236')),
    listing('Processeur Ryzen 5 7500F', '93,70€', 'https://example.test/invalid'),
    listing('Processeur Ryzen 5 7500F', '93,70€', valid.replace('1234', '1237'), '2026-12-01T08:30:00Z'),
  ].join('') + '</channel></rss>';
  expect(parsePromotions(xml, Date.parse(time))).toEqual([expect.objectContaining({ ask: 9370, category: 'CPU', url: valid, image: 'https://static-pepper.dealabs.com/deal.jpg' })]);
  expect(() => parsePromotions('<html/>')).toThrow('Invalid RSS feed');
});

it('keeps Dealabs promotions out of used comparables and emits a spreadsheet-safe CSV', () => {
  const data = emptyWorkspace();
  ingestListings(data, [{ title: 'RTX 3060 12 Go', category: 'GPU', ask: 18000, url: 'https://www.dealabs.com/bons-plans/cpu-test-1234' }], 'promotion', time);
  ingestListings(data, [{ title: '=RTX 3060 12 Go', category: 'GPU', ask: 13000, url: 'https://www.leboncoin.fr/ad/informatique/123' }], 'manual', time);
  ingestListings(data, [{ title: 'RTX 3060 12 Go', category: 'GPU', ask: 18000, url: 'https://www.dealabs.com/bons-plans/cpu-test-1234', image: 'https://static-pepper.dealabs.com/deal.jpg' }], 'promotion', time);
  expect(data.listings[1].image).toBe('https://static-pepper.dealabs.com/deal.jpg');
  expect(withMarketComparables(data.listings[0], data.listings, Date.parse(time)).quotes).toHaveLength(0);
  expect(opportunitiesCsv(data)).toContain('"\'=RTX 3060 12 Go";"Leboncoin"');
  expect(opportunitiesCsv(data)).toContain('"RTX 3060 12 Go";"Dealabs"');
});
