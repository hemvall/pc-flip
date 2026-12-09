import { expect, it } from 'vitest';
import { eligibleDeals } from '../../lib/watch';

it('ranks eligible used search results by euro total, requiring known shipping and official links', () => {
  const item = (id: string, price: string, shipping: string, host = 'www.ebay.fr') => ({
    itemId: id, title: 'RTX 3060', itemWebUrl: 'https://' + host + '/itm/' + id,
    price: { currency: 'EUR', value: price }, shippingOptions: [{ shippingCost: { currency: 'EUR', value: shipping } }],
  });
  const result = eligibleDeals([
    item('1', '90', '8'),
    item('2', '95', '0'),
    item('3', '95', '6'),
    item('4', '91', '0', 'example.com'),
    { ...item('5', '70', '0'), shippingOptions: [] },
  ], 10000);
  expect(result.map(({ id, total }) => ({ id, total }))).toEqual([{ id: '2', total: 9500 }, { id: '1', total: 9800 }]);
});
