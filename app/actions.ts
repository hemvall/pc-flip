'use server';

import { randomUUID } from 'node:crypto';
import { eq, lt } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { analyzeListing, analyzeNegotiation, extractListings } from '@/lib/ai';
import { accessCode, signInWithCode, makePassword, requireUser, signupEnabled, startSession, stopSession, verifyPassword } from '@/lib/auth';
import { database } from '@/lib/db';
import { assess, categories, euro, today, type Listing } from '@/lib/domain';
import { normalizeListing, webUrl } from '@/lib/providers';
import { sessions, users } from '@/lib/schema';
import { readWorkspace, updateWorkspace } from '@/lib/workspace';
import { refreshWatches, removeWatch } from '@/lib/watch';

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
  try {
    if (action === 'saveWatch') {
      const term = required('term', 100);
      const max = money('max');
      if (max < 100) throw new InputError('Le budget doit être d’au moins 1 €.');
      await updateWorkspace(user.id, data => {
        const watches = data.watches ??= [];
        if (watches.length >= 3) throw new InputError('Vous pouvez suivre jusqu’à trois recherches.');
        if (watches.some(w => w.term.toLocaleLowerCase('fr') === term.toLocaleLowerCase('fr') && w.max === max)) throw new InputError('Cette recherche est déjà suivie.');
        watches.push({ id: randomUUID(), term, category: category(), max, results: [] });
      });
      await refreshWatches(user.id);
    } else if (action === 'refreshWatches') {
      await refreshWatches(user.id);
    } else if (action === 'removeWatch') {
      await removeWatch(user.id, id);
    } else if (action === 'quickImport') {
      const text = required('text', 10000);
      const extracted = await extractListings(text);
      let imported = 0;
      await updateWorkspace(user.id, data => {
        for (const entry of extracted) {
          let link: ReturnType<typeof normalizeListing>;
          try { link = normalizeListing(entry.url); } catch { continue; }
          const explicitPrices = [...text.matchAll(/(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:€|EUR)/gi)];
          if (!explicitPrices.some(match => Math.round(Number(match[1].replace(',', '.')) * 100) === entry.ask)) continue;
          if (data.listings.some(l => normalizeListing(l.url).key === link.key)) continue;
          data.listings.unshift({ ...entry, id: randomUUID(), url: link.url, provider: link.provider,
            description: '', published: '', image: '', budget: null, quotes: [], messages: [] });
          imported++;
        }
      });
      if (!imported) throw new InputError('Aucune nouvelle annonce avec lien et prix explicites. Vérifiez le texte ou utilisez la saisie manuelle.');
      revalidatePath('/', 'layout');
      return { ok: imported + (imported === 1 ? ' annonce importée.' : ' annonces importées.') };
    } else if (action === 'analyze' || action === 'aiDraft') {
      const current = (await readWorkspace(user.id)).listings.find(item => item.id === id);
      if (!current) throw new InputError('Annonce introuvable.');
      try {
        const analysis = action === 'analyze' ? await analyzeListing(current) : null;
        const draft = action === 'aiDraft' ? await analyzeNegotiation(current) : null;
        await updateWorkspace(user.id, data => {
          const listing = data.listings.find(item => item.id === id);
          if (!listing || JSON.stringify(listing) !== JSON.stringify(current)) throw new InputError('Annonce modifiée. Relancez l’analyse.');
          if (analysis) listing.ai = analysis;
          if (draft) {
            if (/\d|€|euros?\b/i.test(draft.approach)) throw new InputError('Le brouillon contient un montant inattendu. Réessayez.');
            listing.messages.push({ kind: 'draft', text: draft.approach + offerLine(listing), at: now });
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
          data.listings.unshift({ id: randomUUID(), title: deal.title, category: watch.category, url: link.url, provider: 'ebay',
            ask: deal.total, description: 'Prix relevé avec le coût de livraison indiqué par eBay.', city: '',
            published: '', image: deal.image, budget: watch?.max ?? null, quotes: [], messages: [] });
          break;
        }
        case 'import': {
          const item = normalizeListing(url('url'));
          if (data.listings.some(l => normalizeListing(l.url).key === item.key)) throw new InputError('Cette annonce est déjà enregistrée.');
          const coordinate = (name: string, limit: number) => z.coerce.number().finite().min(-limit).max(limit).parse(required(name, 20).replace(',', '.'));
          const coordinates = field('latitude') || field('longitude')
            ? { latitude: coordinate('latitude', 90), longitude: coordinate('longitude', 180) }
            : undefined;
          data.listings.unshift({
            id: randomUUID(), title: required('title'), url: item.url, provider: item.provider, category: category(),
            ask: money('ask'), description: optional('description'), city: optional('city', 100), coordinates,
            published: field('published') ? date('published') : '', image: field('image') ? url('image') : '',
            budget: null, quotes: [], messages: [],
          });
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
          else if (action === 'message') listing.messages.push({ kind: z.enum(['seller', 'draft', 'recorded']).parse(field('kind')), text: required('text', 4000), at: now });
          else {
            const prefix = listing.messages.some(m => m.kind === 'seller')
              ? 'Bonjour, merci pour votre réponse. Le composant est-il toujours disponible\u00a0?'
              : 'Bonjour, votre annonce m’intéresse. Serait-il possible de voir le composant fonctionner\u00a0?';
            listing.messages.push({ kind: 'draft', text: prefix + offerLine(listing), at: now });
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
            cost, value: field('value') ? money('value') : (listing ? assess(listing).value ?? cost : cost), date: bought,
            source: optional('source', 180) || listing?.provider || '', condition: optional('condition', 180), tests: '', warranty: '', status: 'stock',
            specs: { socket: '', ram: '', format: '', watts: 0, length: 0, height: 0 },
          });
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
          data.builds.unshift({ id: randomUUID(), name: required('name'), expenses: money('expenses'), estimate: money('estimate') });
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
  return { ok: 'Enregistré.' };
}

function offerLine(listing: Listing) {
  const { offer } = assess(listing);
  return offer > 0 ? ' Je peux vous proposer ' + euro(offer) + '. Merci !' : ' Merci !';
}
