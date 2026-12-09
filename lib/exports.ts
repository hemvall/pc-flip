import { assess, type Workspace } from './domain';
import { providerNames } from './providers';
import { withMarketComparables } from './pricing';

const cell = (value: string | number | null) => {
  const raw = value === null ? '' : String(value);
  const escaped = typeof value === 'string' && /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
  return '"' + escaped.replaceAll('"', '""') + '"';
};
const money = (value: number | null) => value === null ? null : value / 100;

export function opportunitiesCsv(workspace: Workspace) {
  const headers = ['Annonce', 'Source', 'Catégorie', 'Prix EUR', 'Marge estimée EUR', 'Confiance', 'URL'];
  const rows = workspace.listings.filter(listing => listing.disposition !== 'ignored').map(listing => {
    const result = assess(withMarketComparables(listing, workspace.listings));
    return [listing.title, providerNames[listing.provider], listing.category, money(listing.ask), money(result.resaleMargin), result.confidence, listing.url];
  });
  return '\ufeff' + [headers, ...rows].map(row => row.map(cell).join(';')).join('\r\n');
}
