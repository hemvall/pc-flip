'use server';

import { randomUUID } from 'node:crypto';
import { eq, lt } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { analyzeListing, analyzeNegotiation, extractListings } from '@/lib/ai';
import { accessCode, signInWithCode, makePassword, requireUser, signupEnabled, startSession, stopSession, verifyPassword } from '@/lib/auth';
import { builderDraftSchema, catalog, stockForBuilder } from '@/lib/builder';
import { database } from '@/lib/db';
import { assess, categories, euro, today, type Listing } from '@/lib/domain';
import { normalizeListing, webUrl } from '@/lib/providers';
import { sessions, users } from '@/lib/schema';
import { readWorkspace, updateWorkspace } from '@/lib/workspace';
import { buyTargets } from '@/lib/radar-catalog';
import { refreshRadar } from '@/lib/radar';
import { refreshWatches, removeWatch } from '@/lib/watch';
import { watchProviders, filterCandidates } from '@/lib/marketplace-connectors';
import { confirmExtractedPrices, ingestListings } from '@/lib/ingestion';
import { gmailConfigured, syncMailbox } from '@/lib/gmail-alerts';
import { withMarketComparables } from '@/lib/pricing';
import { addDays, allowsDraft, draftOpening, isClosed, replyPlan, stageOf, stages, transition } from '@/lib/negotiation';

export type State = { error?: string; ok?: string };
class InputError extends Error {}
function failure(error: unknown): State {
  if (error instanceof InputError) return { error: error.message };
  if (error instanceof z.ZodError || error instanceof TypeError && error.message === 'Invalid URL') {
    return { error: 'Vérifiez les dates, les montants et les champs obligatoires.' };
  }
  const diagnostics = (reason: unknown): string => {
    if (!(reason instanceof Error)) return 'unknown';
    const code = 'code' in reason && typeof reason.code === 'string' && /^[A-Z0-9_]{2,40}$/.test(reason.code) ? reason.code : undefined;
    const hint = reason.message.includes('DATABASE_URL') ? 'invalid_database_url'
      : /tenant or user not found/i.test(reason.message) ? 'pooler_tenant_not_found'
      : /timeout/i.test(reason.message) ? 'timeout' : undefined;
    return [reason.name, code, hint, reason.cause ? diagnostics(reason.cause) : undefined].filter(Boolean).join(' ');
  };
  console.error('PC Flip action failed', diagnostics(error));
  return { error: 'Action indisponible. Réessayez.' };
}

export async function authenticate(_: State, form: FormData): Promise<State> {
  const configuredCode = accessCode();
  if (configuredCode) {
    try {
      const error = await signInWithCode(form.get('code'), configuredCode);
      if (error) return { error };
    } catch (error) { return failure(error); }
    redirect('/');
  }
  try {
    const email = z.email().max(254).parse(String(form.get('email')).trim().toLowerCase());
    const password = z.string().min(12).max(128).parse(form.get('password'));
    const registering = form.get('mode') === 'signup';
    if (registering && !signupEnabled()) throw new InputError('Les inscriptions sont fermées.');
    let [user] = await database().select().from(users).where(eq(users.email, email));
    if (registering) {
      if (user) throw new InputError('Impossible de créer ce compte. Essayez de vous connecter.');
      [user] = await database().insert(users).values({ email, passwordHash: await makePassword(password) }).onConflictDoNothing().returning();
      if (!user) throw new InputError('Impossible de créer ce compte. Essayez de vous connecter.');
    } else if (!await verifyPassword(password, user?.passwordHash)) throw new InputError('Identifiants incorrects.');
    await database().delete(sessions).where(lt(sessions.expiresAt, new Date()));
    await startSession(user.id);
  } catch (error) {
    return failure(error);
  }
  redirect('/');
}

export async function logout() {
  await stopSession();
  redirect('/connexion');
}

export async function mutate(_: State, form: FormData): Promise<State> {
  const user = await requireUser();
  const field = (name: string) => String(form.get(name) ?? '').trim();
  const required = (name: string, max = 180) => z.string().min(1).max(max).parse(field(name));
  const optional = (name: string, max = 2000) => z.string().max(max).parse(field(name));
  const money = (name: string) => {
    const raw = field(name).replace(',', '.');
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(raw)) throw new InputError('Saisissez un montant valide en euros.');
    return Math.round(Number(raw) * 100);
  };
  const quantity = (name: string) => field(name) ? z.coerce.number().int().min(0).max(5000).parse(field(name)) : 0;
  const category = () => z.enum(categories).parse(field('category'));
  const date = (name: string) => z.iso.date().parse(field(name));
  const url = (name: string) => {
    try { return webUrl(required(name, 2048)).href; }
    catch { throw new InputError('Saisissez une URL HTTP(S) valide.'); }
  };
  const action = field('action');
  const id = field('id');
  const now = new Date().toISOString();
  let createdBuildId: string | undefined;
  try {
    if (action === 'refreshRadar') {
      const result = await refreshRadar(user.id);
      revalidatePath('/', 'layout');
      const current = await readWorkspace(user.id);
      if (!result.refreshed && current.radar?.error) throw new InputError('Le flux est indisponible. Réessayez dans quelques minutes.');
      return { ok: result.imported ? result.imported + ' promotion(s) ajoutée(s).' : 'Radar à jour.' };
    } else if (action === 'followTarget') {
      const index = z.coerce.number().int().min(0).max(buyTargets.length - 1).parse(required('target', 3));
      const target = buyTargets[index];
      await updateWorkspace(user.id, data => {
        const watches = data.watches ??= [];
        if (watches.some(w => w.term === target.title && w.provider === 'leboncoin')) throw new InputError('Cette recherche est déjà suivie.');
        if (watches.length >= 8) throw new InputError('Vous pouvez suivre jusqu’à huit recherches.');
        watches.push({ id: randomUUID(), term: target.title, category: target.category, max: target.max, provider: 'leboncoin', results: [] });
      });
      await refreshWatches(user.id);
    } else if (action === 'saveWatch') {
      const term = required('term', 100);
      const max = money('max');
      const min = field('min') ? money('min') : undefined;
      const provider = z.enum(watchProviders).parse(field('provider') || 'ebay');
      const days = field('days') ? z.coerce.number().int().min(1).max(90).parse(field('days')) : undefined;
      const city = optional('city', 100);
      const coordinate = (name: string, limit: number) => z.coerce.number().min(-limit).max(limit).parse(required(name, 20).replace(',', '.'));
      const radius = field('radius') ? {
        km: z.coerce.number().min(1).max(300).parse(field('radius')),
        center: { latitude: coordinate('latitude', 90), longitude: coordinate('longitude', 180) },
      } : undefined;
      if (radius && provider === 'ebay') throw new InputError('Le rayon nécessite une source avec des coordonnées. Utilisez la ville pour eBay.');
      if (min !== undefined && min > max) throw new InputError('Le prix minimum dépasse le budget.');
      if (max < 100) throw new InputError('Le budget doit être d’au moins 1 €.');
      await updateWorkspace(user.id, data => {
        const watches = data.watches ??= [];
        const previous = id ? watches.find(w => w.id === id) : undefined;
        if (id && !previous) throw new InputError('Recherche introuvable.');
        if (!previous && watches.length >= 8) throw new InputError('Vous pouvez suivre jusqu’à huit recherches.');
        if (watches.some(w => w.id !== id && (w.provider ?? 'ebay') === provider && w.term.toLocaleLowerCase('fr') === term.toLocaleLowerCase('fr') && w.max === max)) throw new InputError('Cette recherche est déjà suivie.');
        const fields = { term, category: category(), max, min, provider, city, days, radius };
        if (previous) Object.assign(previous, fields, { checked: undefined, attempted: undefined, error: false, results: [] });
        else watches.push({ id: randomUUID(), ...fields, results: [] });
      });
      await refreshWatches(user.id);
    } else if (action === 'refreshWatches') {
      await refreshWatches(user.id);
    } else if (action === 'removeWatch') {
      await removeWatch(user.id, id);
    } else if (action === 'mailSync') {
      if (!gmailConfigured(user.email)) throw new InputError('Boîte d’alertes non configurée.');
      await syncMailbox(user.id, user.email);
      const state = await readWorkspace(user.id);
      if (state.mailbox?.error) throw new InputError('Synchronisation partielle ou indisponible. Réessayez dans une minute.');
    } else if (action === 'quickImport') {
      const text = required('text', 10000);
      const extracted = confirmExtractedPrices(await extractListings(text), text);
      const origin = z.enum(['manual', 'alert', 'capture']).parse(field('origin') || 'manual');
      let imported = 0;
      let updated = 0;
      await updateWorkspace(user.id, data => {
        const requested = field('watch');
        const watch = requested ? data.watches?.find(w => w.id === requested) : undefined;
        if (requested && !watch) throw new InputError('Recherche introuvable.');
        const relevant = watch ? extracted.filter(entry => {
          try { return normalizeListing(entry.url).provider === (watch.provider ?? 'ebay'); } catch { return false; }
        }) : extracted;
        const result = ingestListings(data, relevant, origin, now, watch?.id);
        imported = result.inserted.length;
        updated = result.updated;
        if (!watch && origin === 'alert') {
          for (const saved of data.watches ?? []) {
            const matches = filterCandidates(relevant.filter(entry => {
              try { return normalizeListing(entry.url).provider === (saved.provider ?? 'ebay'); } catch { return false; }
            }), saved);
            ingestListings(data, matches, 'alert', now, saved.id);
          }
        }
      });
      if (!extracted.length) throw new InputError('Aucune annonce avec un lien et un prix explicites. Vérifiez le texte ou utilisez la saisie manuelle.');
      revalidatePath('/', 'layout');
      return { ok: imported + ' ajoutée(s), ' + updated + ' prix mis à jour. Les doublons sont conservés sans copie.' };
    } else if (action === 'analyze' || action === 'aiDraft') {
      const data = await readWorkspace(user.id);
      const current = data.listings.find(item => item.id === id);
      if (!current) throw new InputError('Annonce introuvable.');
      try {
        const analysis = action === 'analyze' ? await analyzeListing(current) : null;
        if (action === 'aiDraft' && (isClosed(stageOf(current)) || stageOf(current) === 'agreement')) throw new InputError('Cette négociation est terminée ou en attente d’achat.');
        const draft = action === 'aiDraft' ? await analyzeNegotiation(withMarketComparables(current, data.listings)) : null;
        await updateWorkspace(user.id, data => {
          const listing = data.listings.find(item => item.id === id);
          if (!listing || JSON.stringify(listing) !== JSON.stringify(current)) throw new InputError('Annonce modifiée. Relancez l’analyse.');
          if (analysis) listing.ai = analysis;
          if (draft) {
            if (/\d|€|euros?\b/i.test(draft.approach)) throw new InputError('Le brouillon contient un montant inattendu. Réessayez.');
            listing.messages.push({ kind: 'draft', text: draftMessage(withMarketComparables(listing, data.listings), draft.approach), at: now });
            listing.negotiation = { stage: stageOf(listing), ...listing.negotiation, updated: now, summary: draft.summary };
            listing.next = draft.next;
            listing.flags = draft.flags;
          }
        });
      } catch (error) {
        if (error instanceof InputError) throw error;
        throw new InputError('Assistant IA indisponible. Vérifiez la configuration ou réessayez.');
      }
    } else await updateWorkspace(user.id, data => {
      const listing = data.listings.find(item => item.id === id);
      const part = data.parts.find(item => item.id === id);
      const build = data.builds.find(item => item.id === id);
      const existing = (listingId: string) => data.parts.some(p => p.listingId === listingId);

      switch (action) {
        case 'saveWatchDeal': {
          const watch = data.watches?.find(w => w.id === id);
          const deal = watch?.results.find(d => d.id === field('item'));
          if (!watch || !deal) throw new InputError('Annonce introuvable. Actualisez la veille.');
          const link = normalizeListing(deal.url);
          if (data.listings.some(l => normalizeListing(l.url).key === link.key)) throw new InputError('Cette annonce est déjà enregistrée.');
          ingestListings(data, [{ ...deal, category: watch.category, ask: deal.ask ?? deal.total }], 'provider', now, watch.id);
          break;
        }
        case 'disposition': {
          if (!listing) throw new InputError('Annonce introuvable.');
          const value = z.enum(['saved', 'ignored', 'active']).parse(field('value'));
          listing.disposition = value === 'active' ? undefined : value;
          break;
        }
        case 'pricing': {
          if (!listing) throw new InputError('Annonce introuvable.');
          listing.costs = {
            shipping: field('shipping') ? money('shipping') : undefined,
            travel: field('travel') ? money('travel') : undefined,
            resale: field('resale') ? money('resale') : undefined,
            assumedValue: field('assumedValue') ? money('assumedValue') : undefined,
          };
          break;
        }
        case 'stage': {
          if (!listing || existing(listing.id)) throw new InputError('Négociation indisponible.');
          const stage = z.enum(stages).parse(field('stage'));
          const agreed = stage === 'agreement' ? money('agreed') : undefined;
          const { ceiling } = assess(withMarketComparables(listing, data.listings));
          if (agreed !== undefined && (ceiling === null || agreed > ceiling)) throw new InputError('Fixez un plafond et vérifiez que le prix convenu le respecte.');
          if (!transition(listing, stage, now, agreed)) throw new InputError('Transition indisponible pour cette négociation.');
          break;
        }
        case 'followup': {
          if (!listing || isClosed(stageOf(listing)) || existing(listing.id)) throw new InputError('Négociation indisponible.');
          const sellerUrl = field('sellerUrl') ? url('sellerUrl') : undefined;
          if (sellerUrl && normalizeListing(sellerUrl).provider !== listing.provider) throw new InputError('Utilisez un lien du même site que l’annonce.');
          listing.negotiation = { stage: stageOf(listing), updated: now, ...listing.negotiation,
            followUp: field('followUp') ? date('followUp') : undefined, seller: optional('seller', 150), sellerUrl };
          break;
        }
        case 'import': {
          const item = normalizeListing(url('url'));
          if (data.listings.some(l => normalizeListing(l.url).key === item.key)) throw new InputError('Cette annonce est déjà enregistrée.');
          const coordinate = (name: string, limit: number) => z.coerce.number().finite().min(-limit).max(limit).parse(required(name, 20).replace(',', '.'));
          const coordinates = field('latitude') || field('longitude')
            ? { latitude: coordinate('latitude', 90), longitude: coordinate('longitude', 180) }
            : undefined;
          ingestListings(data, [{
            title: required('title'), url: item.url, category: category(),
            ask: money('ask'), description: optional('description'), city: optional('city', 100), coordinates,
            published: field('published') ? date('published') : '', image: field('image') ? url('image') : '',
          }], 'manual', now);
          break;
        }
        case 'quote': {
          if (!listing) throw new InputError('Annonce introuvable.');
          const link = normalizeListing(url('url'));
          if (link.key === normalizeListing(listing.url).key || listing.quotes.some(q => normalizeListing(q.url).key === link.key)) throw new InputError('Ce lien figure déjà dans l’analyse.');
          listing.quotes.push({ url: link.url, cents: money('price'), sold: field('sold') === 'on' });
          break;
        }
        case 'budget':
        case 'draft':
        case 'message': {
          if (!listing) throw new InputError('Annonce introuvable.');
          if (action === 'budget') listing.budget = field('budget') ? money('budget') : null;
          else {
            const stage = stageOf(listing);
            const view = withMarketComparables(listing, data.listings);
            if (isClosed(stage) || existing(listing.id)) throw new InputError('Négociation terminée.');
            if (action === 'message') {
              const kind = z.enum(['seller', 'draft', 'recorded']).parse(field('kind'));
              const text = required('text', 4000);
              const ceiling = assess(view).ceiling;
              if (kind === 'draft' && !allowsDraft(text, ceiling)) {
                throw new InputError('Le montant du brouillon doit respecter le plafond d’achat.');
              }
              listing.messages.push({ kind, text, at: now });
              if (kind !== 'draft') {
                const next = stage === 'agreement' ? stage : kind === 'seller' ? 'negotiating' : 'waiting';
                listing.negotiation = { ...listing.negotiation, stage: next, updated: now,
                  followUp: next === 'waiting' ? addDays(now, 2) : undefined };
              }
            } else {
              listing.messages.push({ kind: 'draft', text: draftMessage(view), at: now });
            }
          }
          break;
        }
        case 'purchase':
        case 'part': {
          if (action === 'purchase' && (!listing || existing(listing.id))) throw new InputError('Annonce introuvable ou achat déjà enregistré.');
          const bought = date('date');
          if (bought > today()) throw new InputError('La date d’achat doit être passée ou actuelle.');
          const cost = money('cost');
          data.parts.unshift({
            id: randomUUID(), listingId: listing?.id, title: listing?.title ?? required('title'), category: listing?.category ?? category(),
            cost, value: field('value') ? money('value') : (listing ? assess(withMarketComparables(listing, data.listings)).value ?? cost : cost), date: bought,
            source: optional('source', 180) || listing?.provider || '', condition: optional('condition', 180), tests: '', warranty: '', status: 'stock',
            specs: { socket: '', ram: '', format: '', watts: 0, length: 0, height: 0 },
          });
          if (listing) listing.negotiation = { ...listing.negotiation, stage: 'purchased', updated: now, followUp: undefined };
          break;
        }
        case 'editPart': {
          if (!part || data.builds.some(b => b.id === part.buildId && b.sale)) throw new InputError('Composant indisponible.');
          part.value = money('value');
          part.condition = optional('condition', 180);
          part.tests = optional('tests');
          part.warranty = optional('warranty', 180);
          part.status = z.enum(['stock', 'testing', 'repair']).parse(field('status'));
          part.specs = { socket: optional('socket', 120), ram: optional('ram', 120), format: optional('format', 120), watts: quantity('watts'), length: quantity('length'), height: quantity('height') };
          break;
        }
        case 'build': {
          createdBuildId = randomUUID();
          data.builds.unshift({ id: createdBuildId, name: required('name'), expenses: 0, estimate: 0 });
          break;
        }
        case 'builderDraft': {
          if (!build || build.sale) throw new InputError('Configuration indisponible.');
          const draft = builderDraftSchema.parse(parseDraft(optional('draft', 4000)));
          const parts = new Map([...catalog, ...stockForBuilder(data.parts, build.id)].map(item => [item.id, item.category]));
          if (draft.custom) parts.set('my-gpu', 'GPU');
          const selected = draft.ids.map(key => parts.get(key));
          if (selected.some(category => !category) || new Set(selected).size !== selected.length ||
            Object.keys(draft.prices ?? {}).some(key => !draft.ids.includes(key))) {
            throw new InputError('Un composant n’est plus disponible. Rechargez la configuration.');
          }
          build.builder = draft;
          break;
        }
        case 'editBuild': {
          if (!build || build.sale) throw new InputError('Configuration indisponible.');
          Object.assign(build, { name: required('name'), expenses: money('expenses'), estimate: money('estimate') });
          break;
        }
        case 'assign': {
          const selected = data.parts.find(p => p.id === field('part'));
          if (!build || build.sale || !selected || (selected.buildId && selected.buildId !== build.id)) throw new InputError('Ce composant est indisponible.');
          if (selected.buildId === build.id) delete selected.buildId;
          else {
            if (selected.status !== 'stock') throw new InputError('Ce composant doit être disponible en stock.');
            const installed = data.parts.filter(p => p.buildId === build.id);
            if (installed.length && (selected.category === 'PC complet' || installed.some(p => p.category === 'PC complet'))) {
              throw new InputError('Une configuration avec un PC complet ne peut pas contenir d’autres composants.');
            }
            if (!['RAM', 'Stockage'].includes(selected.category) && data.parts.some(p => p.buildId === build.id && p.category === selected.category)) throw new InputError('Ce type de composant est déjà installé.');
            selected.buildId = build.id;
          }
          break;
        }
        case 'sale': {
          if (!build || build.sale) throw new InputError('Configuration indisponible ou déjà vendue.');
          const parts = data.parts.filter(p => p.buildId === build.id);
          const sold = date('date');
          if (!parts.length || parts.some(p => p.date > sold) || sold > today()) throw new InputError('Ajoutez un composant et vérifiez la date de vente.');
          build.sale = { revenue: money('revenue'), fees: money('fees'), date: sold };
          break;
        }
        default: throw new InputError('Action inconnue.');
      }
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath('/', 'layout');
  if (createdBuildId) redirect('/configurations/' + createdBuildId);
  return { ok: 'Enregistré.' };
}

function parseDraft(text: string): unknown {
  try { return JSON.parse(text); }
  catch { throw new InputError('Le brouillon est invalide.'); }
}

function draftMessage(listing: Listing, approach?: string) {
  const { offer, ceiling } = assess(listing);
  const plan = replyPlan(listing, offer, ceiling);
  const body = plan.stop ? draftOpening(listing, true) : approach?.trim() || draftOpening(listing, false);
  return !plan.stop && plan.amount !== null ? body + ' Je peux vous proposer ' + euro(plan.amount) + '. Merci !' : body;
}
