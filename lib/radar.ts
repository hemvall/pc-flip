import { eq, asc, sql } from 'drizzle-orm';

import { adviseBusiness, aiEnabled, type Advice } from './ai';
import { collectPromotions } from './dealabs';
import { database } from './db';
import { assess } from './domain';
import { opportunitiesCsv } from './exports';
import { ingestListings, type Candidate } from './ingestion';
import { buyTargets } from './radar-catalog';
import { users, workspaces } from './schema';
import { readWorkspace, updateWorkspace } from './workspace';

export type Radar = {
  attempted?: string; checked?: string; error?: boolean; report?: Advice; reportAt?: string;
  export?: { at: string; csv: string };
};

export async function refreshRadar(userId: string, sharedEntries?: Promise<Candidate[] | undefined>) {
  const at = new Date().toISOString();
  let claimed = false;
  await updateWorkspace(userId, data => {
    const previous = data.radar?.attempted;
    if (previous && Date.parse(at) - Date.parse(previous) < 300000) return;
    data.radar = { ...data.radar, attempted: at };
    claimed = true;
  });
  if (!claimed) return { imported: 0, refreshed: false };

  const workspace = await readWorkspace(userId);
  const entries = await (sharedEntries ?? collectPromotions()).catch(() => undefined);
  const report = aiEnabled() ? await adviseBusiness({
    targets: buyTargets.map(({ title, group, check }) => ({ title, group, check })),
    inventory: workspace.parts.filter(part => !part.buildId).slice(0, 24).map(part => part.category),
    offers: [...(entries ?? []).map(entry => ({ title: entry.title, priceCents: entry.ask, source: 'promotion publique' })),
      ...workspace.listings.filter(listing => listing.disposition !== 'ignored' && listing.source !== 'promotion').slice(0, 10)
        .map(listing => ({ title: listing.title.slice(0, 160), priceCents: listing.ask, source: assess(listing).source }))].slice(0, 20),
  }).catch(() => undefined) : undefined;
  let imported = 0;
  await updateWorkspace(userId, data => {
    if (data.radar?.attempted !== at) return;
    if (entries) imported = ingestListings(data, entries, 'promotion', at).inserted.length;
    data.radar = {
      ...data.radar,
      error: entries === undefined,
      checked: entries ? at : data.radar.checked,
      reportAt: report ? at : data.radar.reportAt,
      report: report ?? data.radar.report,
      export: { at, csv: opportunitiesCsv(data) },
    };
  });
  return { imported, refreshed: entries !== undefined };
}

export async function runDailyRadar() {
  const sharedCode = Boolean(process.env.PCFLIP_ACCESS_CODE);
  const accounts = await database().select({ userId: users.id }).from(users)
    .leftJoin(workspaces, eq(workspaces.userId, users.id))
    .where(sharedCode ? eq(users.email, 'workspace@pcflip.invalid') : undefined)
    .orderBy(asc(sql.raw("coalesce(workspaces.data->'radar'->>'attempted','')")), asc(users.id)).limit(8);
  if (!accounts.length) return 0;
  const entries = collectPromotions().catch(() => undefined);
  await Promise.all(accounts.map(({ userId }) => refreshRadar(userId, entries)));
  return accounts.length;
}
