import type { BuilderDraft } from './builder';
import type { Radar } from './radar';
import type { Watch } from './watch';
import type { Negotiation } from './negotiation';
import type { Origin } from './ingestion';

export const categories = ['CPU', 'GPU', 'Carte mère', 'RAM', 'Stockage', 'Alimentation', 'Boîtier', 'Refroidissement', 'PC complet'] as const;
export type Category = typeof categories[number];
export type Specs = { socket: string; ram: string; format: string; watts: number; length: number; height: number };
export type Coordinates = { latitude: number; longitude: number };
export type Provider = 'leboncoin' | 'facebook' | 'ebay' | 'dealabs' | 'manual';
export type Quote = { url: string; cents: number; sold: boolean; provenance?: 'active' | 'verified-sale' };
export type Analysis = { model: string; estimate: number; risks: string[]; missing: string[] };
export type Message = { text: string; kind: 'seller' | 'draft' | 'recorded'; at: string };
export type Listing = {
  id: string; title: string; url: string; provider: Provider; category: Category; ask: number;
  description: string; city: string; coordinates?: Coordinates; published: string; image: string; quotes: Quote[];
  source?: Origin; seenAt?: string; searchIds?: string[]; priceHistory?: { cents: number; at: string }[];
  disposition?: 'saved' | 'ignored'; negotiation?: Negotiation;
  costs?: { shipping?: number; travel?: number; resale?: number; assumedValue?: number };
  budget: number | null; ai?: Analysis; next?: string; flags?: string[]; messages: Message[];
};
export type Part = {
  id: string; listingId?: string; buildId?: string; category: Category; title: string;
  cost: number; value: number; date: string; source: string; condition: string; tests: string;
  warranty: string; status: 'stock' | 'testing' | 'repair'; specs: Specs;
};
export type Build = {
  id: string; name: string; expenses: number; estimate: number; builder?: BuilderDraft;
  sale?: { revenue: number; fees: number; date: string };
};
export type Workspace = { auctionFeed?: import("./auction").Feed; auctions?: import('./auction').Lot[]; radar?: Radar; watches?: Watch[]; mailbox?: { attempted?: string; checked?: string; error?: boolean; seen: string[] }; listings: Listing[]; parts: Part[]; builds: Build[] };
export const emptyWorkspace = (): Workspace => ({ listings: [], parts: [], builds: [] });
export const euro = (value: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(value / 100);
export const moneyInput = (value: number | null) => value === null ? '' : (value / 100).toFixed(2);
export const today = () => new Date().toISOString().slice(0, 10);
export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function assess(listing: Listing) {
  const verified = listing.quotes.filter(q => q.provenance === 'verified-sale');
  const sold = listing.quotes.filter(q => q.sold);
  const samples = verified.length ? verified : sold.length ? sold : listing.quotes;
  const prices = samples.map(q => q.cents).filter(p => p > 0).sort((a, b) => a - b);
  const center = Math.floor(prices.length / 2);
  const median = prices.length ? Math.round((prices[center] + prices[Math.floor((prices.length - 1) / 2)]) / 2) : null;
  const active = !sold.length && !verified.length && prices.length > 0;
  const value = active && median !== null ? Math.round(median * .9) : median ?? listing.costs?.assumedValue ?? listing.ai?.estimate ?? null;
  const source = verified.length ? 'Ventes vérifiées' : sold.length ? 'Ventes déclarées' : active ? 'Annonces actives · décote de 10 %' :
    listing.costs?.assumedValue !== undefined ? 'Hypothèse saisie' : value !== null ? 'Estimation IA' : 'Aucune estimation';
  const spread = median && prices.length >= 2 ? (prices.at(-1)! - prices[0]) / median : 1;
  const confidence = verified.length >= 3 && spread <= .35 ? 'élevée' : (verified.length || sold.length >= 2 || prices.length >= 4) && spread <= .5 ? 'moyenne' : value !== null ? 'faible' : 'insuffisante';
  const buyCosts = (listing.costs?.shipping ?? 0) + (listing.costs?.travel ?? 0);
  const resaleCosts = listing.costs?.resale ?? 0;
  const modeledCap = value === null ? null : Math.max(0, Math.floor(value * .8) - buyCosts - resaleCosts);
  const ceiling = modeledCap === null ? listing.budget : Math.min(modeledCap, listing.budget ?? modeledCap);
  const offer = Math.min(Math.round(listing.ask * .9), ceiling ?? Infinity);
  const margin = value === null ? null : value - listing.ask - buyCosts;
  const resaleMargin = margin === null ? null : margin - resaleCosts;
  const risky = /hors service|défectueux|pour pièces|non testé|acompte/i.test(listing.title + ' ' + listing.description);
  const risks = (listing.ai?.risks.length ?? 0) + (risky ? 2 : 0);
  const cap = confidence === 'élevée' ? 100 : confidence === 'moyenne' ? 78 : 49;
  const score = value && resaleMargin !== null
    ? Math.max(0, Math.min(cap, Math.round(50 + resaleMargin / value * 100 - Math.min(20, risks * 5))))
    : null;
  return { value, source, ceiling, offer, margin, resaleMargin, score, confidence, buyCosts, resaleCosts, risks,
    comparableCount: prices.length, demand: prices.length >= 4 ? 'Segment observé · rotation inconnue' : 'Données insuffisantes' };
}


export function compatibility(parts: Part[]) {
  const get = (category: Category) => parts.filter(part => part.category === category);
  const cpu = get('CPU')[0], board = get('Carte mère')[0], gpu = get('GPU')[0];
  const psu = get('Alimentation')[0], box = get('Boîtier')[0], cooler = get('Refroidissement')[0];
  const issues: string[] = [], unknown: string[] = [];
  function match(a: string | undefined, b: string | undefined, title: string, multiple = false) {
    if (!a || !b) unknown.push(title);
    else if (!(multiple ? b.toUpperCase().split(/[,/]/).map(s => s.trim()).includes(a.toUpperCase()) : a.toUpperCase() === b.toUpperCase())) issues.push(title);
  }
  function fit(actual: number | undefined, limit: number | undefined, title: string) {
    if (!actual || !limit) unknown.push(title);
    else if (actual > limit) issues.push(title);
  }
  if (cpu && board) match(cpu.specs.socket, board.specs.socket, 'Socket du processeur');
  for (const ram of get('RAM')) if (board) match(ram.specs.ram, board.specs.ram, 'Génération de la RAM');
  if (board && box) match(board.specs.format, box.specs.format, 'Format de la carte mère', true);
  if (cpu && cooler) match(cpu.specs.socket, cooler.specs.socket, 'Fixation du refroidissement', true);
  if (gpu && box) fit(gpu.specs.length, box.specs.length, 'Longueur de la carte graphique');
  if (cooler && box) fit(cooler.specs.height, box.specs.height, 'Hauteur du refroidissement');
  if (psu && (cpu || gpu)) {
    const known = (!cpu || cpu.specs.watts) && (!gpu || gpu.specs.watts);
    fit(known ? Math.ceil(((cpu?.specs.watts ?? 0) + (gpu?.specs.watts ?? 0) + 60) * 1.25) : undefined, psu.specs.watts, 'Puissance de l’alimentation');
  }
  return { issues: [...new Set(issues)], unknown: [...new Set(unknown)] };
}

export function ledger(workspace: Workspace) {
  const soldBuilds = new Set(workspace.builds.filter(b => b.sale).map(b => b.id));
  const open = workspace.parts.filter(p => !p.buildId || !soldBuilds.has(p.buildId));
  const builds = workspace.builds.map(build => {
    const parts = workspace.parts.filter(p => p.buildId === build.id);
    const purchase = sum(parts.map(p => p.cost));
    const cost = purchase + build.expenses;
    const profit = build.sale ? build.sale.revenue - build.sale.fees - cost : build.estimate - cost;
    return { ...build, parts, cost, profit };
  });
  const sales = builds.flatMap(build => build.sale ? [{ ...build, sale: build.sale }] : []);
  const days = sales.flatMap(b => b.parts.map(p => Math.max(0, (Date.parse(b.sale.date) - Date.parse(p.date)) / 86400000)));
  const byCategory = Object.fromEntries(categories.map(category => [category, 0])) as Record<Category, number>;
  for (const sale of sales) {
    const basis = sum(sale.parts.map(p => p.cost));
    let allocated = 0;
    sale.parts.forEach((part, i) => {
      const share = i === sale.parts.length - 1 ? sale.profit - allocated : Math.round(sale.profit * (basis ? part.cost / basis : 1 / sale.parts.length));
      byCategory[part.category] += share;
      allocated += share;
    });
  }
  return {
    capital: sum(open.map(p => p.cost)) + sum(workspace.builds.filter(b => !b.sale).map(b => b.expenses)),
    stock: sum(open.map(p => p.value)),
    active: workspace.listings.filter(l => l.disposition !== 'ignored' && !workspace.parts.some(p => p.listingId === l.id)),
    sales, builds, byCategory,
    realized: sum(sales.map(b => b.profit)),
    turnover: days.length ? Math.round(sum(days) / days.length) : null,
  };
}
