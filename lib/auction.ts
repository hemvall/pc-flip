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
      }),
    )
    .min(1)
    .max(40),
  status: z.enum(['study', 'observe', 'won', 'lost']),
  revision: z.number().int().nonnegative(),
});
export type Draft = z.infer<typeof draft>;
export type Lot = Draft & {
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
export function estimate(d: Draft) {
  const { houseFee, online, transport, repair, commission, reserve } = d;
  const revenue = d.items.every((i) => i.value !== null && i.evidence.trim())
    ? sum(d.items.map((i) => i.value!))
    : null;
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
    const limit = Math.floor((revenue * (10000 - d.target)) / 10000);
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
    const n = d.items.length;
    d.items.forEach((item, i) =>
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
