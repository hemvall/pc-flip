import { promotionBudgets } from './radar-catalog';
import type { Category } from './domain';
import type { Candidate } from './ingestion';

export const dealabsFeed = 'https://www.dealabs.com/rss/groupe/informatique';

function decode(text: string) {
  return text.replace(/^<!\[CDATA\[|\]\]>$/g, '').replace(/&(?:amp|quot|apos|lt|gt|#39);/g, entity => ({
    '&amp;': '&', '&quot;': '"', '&apos;': "'", '&#39;': "'", '&lt;': '<', '&gt;': '>',
  })[entity] ?? entity).trim();
}

function categoryOf(title: string): Category | undefined {
  if (/\b(?:portable|laptop|tablette|écran|clavier|souris|console|imprimante|routeur|externe|occasi[oó]n)\b/i.test(title)) return undefined;
  if (/^(?:pc|tour)(?:\s+de bureau|\s+gaming|\s+gamer)\b/i.test(title)) return undefined;
  if (/\b(?:carte mère|motherboard)\b/i.test(title)) return 'Carte mère';
  if (/\b(?:alimentation|power supply)\b/i.test(title)) return 'Alimentation';
  if (/\b(?:ventirad|watercooling|refroidissement)\b/i.test(title)) return 'Refroidissement';
  if (/\b(?:boîtier|boitier|châssis)\b/i.test(title)) return 'Boîtier';
  if (/\b(?:carte graphique|geforce|radeon|rtx\s*\d{4}|rx\s*\d{4})\b/i.test(title)) return 'GPU';
  if (/\b(?:processeur|ryzen\s*[3579]\s*\d{4}|core\s+i[3579])\b/i.test(title)) return 'CPU';
  if (/\b(?:ssd|nvme|disque dur)\b/i.test(title)) return 'Stockage';
  if (/\b(?:ddr[345]|mémoire ram)\b/i.test(title)) return 'RAM';
}

export function parsePromotions(xml: string, now = Date.now()) {
  if (!/<rss\b/i.test(xml) || !/<\/rss>/i.test(xml)) throw new Error('Invalid RSS feed');
  const results: Candidate[] = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const title = decode(item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/^\s*\d+°\s*-\s*/, '').slice(0, 180);
    const vendor = decode(item.match(/<pepper:merchant\b[^>]*\bname="([^"]*)"/i)?.[1] ?? '').slice(0, 80);
    const amount = decode(item.match(/<pepper:merchant\b[^>]*\bprice="([^"]*)"/i)?.[1] ?? '');
    const ask = /^\d{1,3}(?:[\s\u202f]\d{3})*(?:[,.]\d{1,2})?\s*€$|^\d{1,6}(?:[,.]\d{1,2})?\s*€$/u.test(amount)
      ? Math.round(Number(amount.replace(/[€\s]/g, '').replace(',', '.')) * 100) : NaN;
    const url = decode(item.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '');
    const published = Date.parse(item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '');
    const category = categoryOf(title);
    if (!category || !ask || ask > (promotionBudgets[category] ?? 0) || !vendor ||
        !/^https:\/\/www\.dealabs\.com\/bons-plans\/[a-z0-9-]+-\d+$/i.test(url) ||
        !Number.isFinite(published) || published < now - 7 * 86400000 || published > now + 86400000) continue;
    const photo = decode(item.match(/<media:(?:thumbnail|content)\b[^>]*\burl="([^"]+)"/i)?.[1] ?? '');
    const image = /^https:\/\/static-pepper\.dealabs\.com\/[^\s"'<>]+$/i.test(photo) ? photo : undefined;
    results.push({ title, ask, url, category, image, published: new Date(published).toISOString(),
      description: 'Promo signalée chez ' + vendor + ' via Dealabs. Vérifiez le prix final, le stock et les conditions du marchand.' });
  }
  return results.slice(0, 15);
}

export async function collectPromotions() {
  const response = await fetch(dealabsFeed, { signal: AbortSignal.timeout(7000), redirect: 'error', cache: 'no-store' });
  if (!response.ok || !/xml/i.test(response.headers.get('content-type') ?? '')) throw new Error('RSS unavailable');
  const xml = await response.text();
  if (xml.length > 500000) throw new Error('RSS payload too large');
  return parsePromotions(xml);
}
