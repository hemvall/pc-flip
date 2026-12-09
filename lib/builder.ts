import { z } from 'zod';
import referenceRows from './builder-reference.json';
import { compatibility, sum, type Part, type Specs } from './domain';

export const slots = ['Boîtier', 'GPU', 'CPU', 'Carte mère', 'RAM', 'Stockage', 'Alimentation', 'Refroidissement'] as const;
export type Slot = typeof slots[number];
export type BuilderPart = Pick<Part, 'id' | 'title' | 'cost' | 'value' | 'specs'> & {
  category: Slot;
  fans?: number;
  tone?: string;
  stock?: boolean;
  unpriced?: boolean;
};

const emptySpecs: Specs = { socket: '', ram: '', format: '', length: 0, watts: 0, height: 0 };

function part(id: string, category: Slot, title: string, cost: number, value: number, specs: Partial<Specs> = {}, fans?: number, tone?: string): BuilderPart {
  return { id, category, title, cost: cost * 100, value: value * 100, specs: { ...emptySpecs, ...specs }, fans, tone };
}

const starterCatalog = [
  part('air', 'Boîtier', 'Tour Airflow', 45, 55, { format: 'ATX,mATX', length: 360, height: 170 }, 3, '#202532'),
  part('compact', 'Boîtier', 'Tour compacte', 35, 45, { format: 'mATX', length: 270, height: 150 }, 2, '#353e50'),
  part('snow', 'Boîtier', 'Tour Airflow blanche', 55, 65, { format: 'ATX,mATX', length: 360, height: 170 }, 3, '#aab4ca'),
  part('3060', 'GPU', 'GeForce RTX 3060 12 Go', 145, 180, { length: 245, watts: 170 }, 2, '#aab4ca'),
  part('6600', 'GPU', 'Radeon RX 6600 8 Go', 110, 140, { length: 235, watts: 132 }, 2, '#f18882'),
  part('6700xt', 'GPU', 'Radeon RX 6700 XT', 170, 210, { length: 290, watts: 230 }, 3, '#ef9298'),
  part('4070', 'GPU', 'GeForce RTX 4070 12 Go', 310, 365, { length: 300, watts: 200 }, 3, '#9ab9ef'),
  part('5600', 'CPU', 'Ryzen 5 5600', 65, 80, { socket: 'AM4', watts: 65 }),
  part('7500f', 'CPU', 'Ryzen 5 7500F', 105, 125, { socket: 'AM5', watts: 65 }),
  part('b550', 'Carte mère', 'B550 mATX', 60, 75, { socket: 'AM4', format: 'mATX', ram: 'DDR4' }),
  part('b650', 'Carte mère', 'B650 mATX', 95, 115, { socket: 'AM5', format: 'mATX', ram: 'DDR5' }),
  part('ddr4', 'RAM', '32 Go DDR4', 42, 50, { ram: 'DDR4' }),
  part('ddr5', 'RAM', '32 Go DDR5', 65, 80, { ram: 'DDR5' }),
  part('ssd1', 'Stockage', 'SSD NVMe 1 To', 42, 50),
  part('ssd2', 'Stockage', 'SSD NVMe 2 To', 75, 90),
  part('450w', 'Alimentation', '450 W Bronze', 30, 40, { watts: 450 }),
  part('650w', 'Alimentation', '650 W Bronze', 42, 55, { watts: 650 }),
  part('750w', 'Alimentation', '750 W Gold', 65, 80, { watts: 750 }),
  part('tower', 'Refroidissement', 'Ventirad tour 155 mm', 20, 25, { height: 155, socket: 'AM4,AM5' }),
  part('low', 'Refroidissement', 'Ventirad compact 75 mm', 15, 20, { height: 75, socket: 'AM4,AM5' }),
];

const sourceSlots: Slot[] = ['GPU', 'CPU', 'Carte mère', 'RAM', 'Stockage', 'Alimentation', 'Boîtier', 'Refroidissement'];
const referenceCatalog = (referenceRows as [string, string, Partial<Specs>][][]).flatMap((rows, index) =>
  rows.map(([id, title, specs]) => ({ ...part(id, sourceSlots[index], title, 0, 0, specs), unpriced: true })),
);
export const catalog = [...starterCatalog, ...referenceCatalog];
const priceInput = z.string().regex(/^\d{0,6}(\.\d{0,2})?$/);

export const builderDraftSchema = z.object({
  ids: z.array(z.string().min(1).max(100)).max(slots.length),
  fees: priceInput,
  prices: z.record(z.string().max(100), z.object({ cost: priceInput, value: priceInput })).optional(),
  custom: z.object({
    title: z.string().trim().min(1).max(100),
    length: z.number().int().min(0).max(600),
    watts: z.number().int().min(0).max(1200),
    cost: z.number().int().min(0).max(9999900),
    value: z.number().int().min(0).max(9999900),
    fans: z.number().int().min(1).max(3),
  }).nullable(),
});
export type BuilderDraft = z.infer<typeof builderDraftSchema>;

export function installedDraft(parts: Part[], expenses: number): BuilderDraft {
  return { ids: slots.flatMap(slot => parts.find(part => part.category === slot)?.id ?? []), fees: (expenses / 100).toFixed(2), custom: null };
}

export function stockForBuilder(parts: Part[], buildId: string): BuilderPart[] {
  return parts.flatMap(({ id, title, cost, value, specs, category, buildId: assigned, status }) => {
    if (category === 'PC complet' || (assigned ? assigned !== buildId : status !== 'stock')) return [];
    return [{ id, title, cost, value, specs, category, stock: true }];
  });
}

export function preview(parts: BuilderPart[], fees: number) {
  const cost = sum(parts.map(p => p.cost));
  const value = sum(parts.map(p => p.value));
  const checks = compatibility(parts.map(p => ({
    ...p, date: '', source: '', condition: '', tests: '', warranty: '', status: 'stock',
  })));
  const missing = slots.filter(slot => !parts.some(p => p.category === slot));
  return { cost, value, margin: value - cost - fees, missing, ...checks };
}

export function recommend(slot: Slot, choices: BuilderPart[], installed: BuilderPart[]) {
  const remaining = installed.filter(part => part.category !== slot);
  return choices.filter(part => part.category === slot)
    .map(part => ({ part, checks: preview([...remaining, part], 0) }))
    .sort((a, b) => a.checks.issues.length - b.checks.issues.length ||
      a.checks.unknown.length - b.checks.unknown.length || Number(!!a.part.unpriced) - Number(!!b.part.unpriced) || a.part.cost - b.part.cost)
    .map(candidate => candidate.part);
}
