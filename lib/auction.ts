import { z } from 'zod';
import { categories, sum, today, type Workspace } from './domain';

export function canonical(raw: string) {
  try {
    const u = new URL(raw);
    if (
      u.protocol !== 'https:' ||
      !['interencheres.com', 'www.interencheres.com'].includes(u.host) ||
      u.username ||
      u.password ||
      u.pathname.length > 500 ||
      !/^\/[\w%./~-]+\/[^/]+\/?$/.test(u.pathname)
    )
      return '';
    return 'https://www.interencheres.com' + u.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}
export function links(text: string) {
  if (text.length > 16000) return [];
  return [
    ...new Set(
      (text.match(/https:\/\/[^\s<>"']+/gi) || [])
        .map((s) => canonical(s.replace(/[),.;]+$/, '')))
        .filter(Boolean),
    ),
  ];
}
const amount = z.number().int().min(0).max(99999999).nullable();
const rate = z.number().int().min(0).max(10000).nullable();
const note = z.string().trim().max(200);
export const draft = z.object({
  url: z.string().max(600).transform(canonical).pipe(z.string().min(1)),
  title: note.min(1),
  valuation: amount.optional(),
  distance: z.number().int().min(0).max(10000).nullable().optional(),
  city: note,
  house: note,
  pickup: note,
  saleTime: note.optional(),
  slot: note.optional(),
  condition: note.optional(),
  date: z.union([z.iso.date(), z.literal('')]),
  hammer: amount,
  actual: amount,
  houseFee: rate,
  online: rate,
  transport: amount,
  repair: amount,
  commission: amount,
  reserve: amount,
  target: z.number().int().min(0).max(9999),
  items: z
    .array(
      z.object({
        name: note.min(1),
        category: z.enum(categories),
        value: amount,
        evidence: note,
        quantity: z.number().int().min(1).max(40).optional(),
        refs: z
          .array(
            z.object({
              source: note.min(1),
              date: z.iso.date().refine((v) => v <= today()),
              kind: z.enum(['sold', 'ask']),
              price: z.number().int().positive().max(99999999),
            }),
          )
          .max(8)
          .optional(),
      }),
    )
    .min(1)
    .max(40)
    .refine((items) => sum(items.map((i) => i.quantity ?? 1)) <= 40),
  status: z.enum(['study', 'observe', 'won', 'lost']),
  revision: z.number().int().nonnegative(),
});
export type Draft = z.infer<typeof draft>;
export type Lot = Draft & {
  received?: string;
  id?: string;
  created: string;
  updated: string;
  confirmed: boolean;
  history: {
    at: string;
    status: string;
    cap: number | null;
    hammer: number | null;
  }[];
};
export function cents(raw: string) {
  if (!raw.trim()) return null;
  if (!/^\d{1,6}([.,]\d{0,2})?$/.test(raw.trim()))
    throw Error('Montant invalide');
  const [a, b = ''] = raw.trim().split(/[.,]/);
  return Number(a) * 100 + Number(b.padEnd(2, '0'));
}
export function needsReview(d: Draft) {
  return (
    !d.pickup.trim() ||
    !d.slot?.trim() ||
    !d.condition?.trim() ||
    !d.date ||
    !d.saleTime?.trim() ||
    d.online === null ||
    d.houseFee === null
  );
}
export function estimate(d: Draft, budget: number | null = null) {
  const { houseFee, online, transport, repair, commission, reserve } = d;
  const revenue = resale(d)?.low ?? null;
  const hammer = d.status === 'study' ? d.hammer : d.actual;
  if (
    houseFee === null ||
    online === null ||
    transport === null ||
    repair === null ||
    commission === null ||
    reserve === null
  )
    return { revenue, cap: null, cost: null, hammer, profit: null };
  const fee = (h: number, r: number) => Math.floor((h * r + 5000) / 10000);
  const total = (h: number) =>
    h +
    fee(h, houseFee) +
    fee(h, online) +
    transport +
    repair +
    commission +
    reserve;
  const cost = hammer === null ? null : total(hammer);
  const profit = cost === null || revenue === null ? null : revenue - cost;
  let cap = null;
  if (revenue) {
    const limit = Math.min(
      budget ?? Infinity,
      Math.floor((revenue * (10000 - d.target)) / 10000),
    );
    let low = -1,
      high = limit + 1;
    while (high - low > 1) {
      const mid = Math.floor((high + low) / 2);
      if (total(mid) <= limit) low = mid;
      else high = mid;
    }
    cap = low;
  }
  return { revenue, cap, cost, hammer, profit };
}
function key(url: string) {
  return url.match(/(?:lot-|\/lot\/)(\d+)(?:\.html)?$/i)?.[1] ?? url;
}
export function saveLot(
  w: Workspace,
  input: unknown,
  confirmPurchase: boolean,
) {
  const d = draft.parse(input);
  for (const item of d.items)
    if (item.refs?.length) {
      const band = prices(item);
      if (!band) return 'Vérifiez les références, dates et sources uniques.';
      item.value = band.low;
    }
  const lots = (w.auctions ??= []);
  const index = lots.findIndex((l) => key(l.url) === key(d.url));
  const old = lots[index];
  if (
    old?.confirmed ||
    d.revision !== (old?.revision ?? 0) ||
    (old && old.url !== d.url)
  )
    return 'Lot déjà présent ou modifié. Rechargez la page.';
  const { cost, hammer, cap } = estimate(d);
  const at = new Date().toISOString();
  if (confirmPurchase) {
    if (
      old?.status !== 'won' ||
      d.status !== 'won' ||
      !d.actual ||
      cost === null ||
      d.items.some((i) => i.value === null)
    )
      return 'Enregistrez le gain, puis renseignez le marteau réel, les coûts et les valeurs de stock.';
    if (
      old?.received &&
      d.items.some((item) => item.name === 'Modèle à préciser')
    )
      return 'Précisez le modèle et vérifiez la catégorie avant l’achat.';
    const units = d.items.flatMap(
      (i) => Array(i.quantity ?? 1).fill(i) as Draft['items'],
    );
    const n = units.length;
    units.forEach((item, i) =>
      w.parts.push({
        id: crypto.randomUUID(),
        title: item.name,
        category: item.category,
        value: item.value!,
        cost: Math.floor(cost / n) + (i < cost % n ? 1 : 0),
        source: d.url,
        date: today(),
        condition: d.condition || 'À vérifier',
        tests: '',
        warranty: '',
        status: 'testing',
        specs: {
          socket: '',
          ram: '',
          format: '',
          watts: 0,
          length: 0,
          height: 0,
        },
      }),
    );
  }
  const lot = {
    ...d,
    id: old?.id ?? crypto.randomUUID(),
    received: old?.received,
    revision: d.revision + 1,
    created: old?.created ?? at,
    updated: at,
    confirmed: confirmPurchase,
    history: [
      ...(old?.history ?? []),
      { at, status: confirmPurchase ? 'stock' : d.status, hammer, cap },
    ],
  };
  if (index < 0) lots.unshift(lot);
  else lots[index] = lot;
  return '';
}

export const preferences = z.object({
  keywords: z
    .string()
    .trim()
    .max(100)
    .regex(/^[\p{L}\p{N} ,+-]*$/u),
  radius: z.number().int().min(1).max(10000).nullable(),
  budget: amount,
  target: z.number().int().min(0).max(9999),
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = {
  keywords: '',
  radius: null,
  budget: null,
  target: 2500,
};
export type Feed = Preferences & {
  sender: string;
  label: string;
  enabled: boolean;
  verified?: string;
  checked?: string;
  attempt?: string;
  issue?: string;
  seen: string[];
  sample?: number;
};
export type Article = Draft['items'][number];
export function prices(a: Article) {
  const refs = a.refs ?? [];
  if (
    !refs.length ||
    new Set(refs.map((r) => r.source.trim().toLowerCase())).size !==
      refs.length ||
    refs.some(
      (r) => !r.source.trim() || !r.date || r.date > today() || !r.price,
    )
  )
    return null;
  const sold = refs.filter((r) => r.kind === 'sold');
  const values = (sold.length ? sold : refs)
    .map((r) => r.price)
    .sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return {
    low: values[0],
    central: Math.floor(
      (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2,
    ),
    high: values.at(-1)!,
    current: sold.every(
      (r) => Date.parse(today()) - Date.parse(r.date) <= 180 * 86400000,
    ),
    sold: sold.length,
    count: values.length,
  };
}
export function resale(d: Draft) {
  let low = 0,
    central = 0,
    high = 0,
    documented = true,
    reliable = true;
  for (const a of d.items) {
    const q = a.quantity ?? 1;
    const band = prices(a);
    if (!band) {
      if (a.refs?.length || a.value === null || !a.evidence.trim()) return null;
      low += a.value * q;
      documented = false;
      reliable = false;
    } else {
      low += band.low * q;
      central += band.central * q;
      high += band.high * q;
      if (!band.current || band.sold < 3) reliable = false;
    }
  }
  return {
    low,
    central: documented ? central : null,
    high: documented ? high : null,
    documented,
    reliable,
  };
}
export function decision(d: Draft, p: Preferences = defaults) {
  const { cap, cost, hammer, profit, revenue } = estimate(d);
  const band = resale(d);
  const issues: string[] = [];
  if (
    needsReview(d) ||
    !hammer ||
    cap === null ||
    cost === null ||
    hammer === null
  )
    issues.push('Dossier incomplet');
  if (!band?.reliable) issues.push('Ventes récentes insuffisantes');
  if (p.radius !== null && (d.distance == null || d.distance > p.radius))
    issues.push(d.distance == null ? 'Distance inconnue' : 'Hors rayon');
  if (p.budget !== null && cost !== null && cost > p.budget)
    issues.push('Hors budget');
  if (d.date && d.date <= today()) issues.push('Date atteinte');
  if (/panne|inconnu|non testé|hs\b|cassé|pièces/i.test(d.condition ?? ''))
    issues.push('État incertain');
  if (cap !== null && (cap <= 0 || (hammer !== null && hammer > cap)))
    issues.push('Objectif compromis');
  const limit = estimate(d, p.budget).cap;
  if (d.items.some((a) => !a.name.trim() || a.name === 'Modèle à préciser'))
    issues.push('Modèle à préciser');
  if (!d.city.trim() || !d.house.trim()) issues.push('Provenance à préciser');
  return {
    issues,
    limit: cap === null ? null : limit,
    score:
      issues.length || !revenue || profit === null
        ? null
        : (100 * profit) / revenue,
  };
}

export function percentage(value:number){
  return value.toFixed(1).replace('.', ',') + ' %';
}
