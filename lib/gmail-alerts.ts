import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { database } from './db';
import { users } from './schema';
import { extractListings } from './ai';
import { confirmExtractedPrices, ingestListings } from './ingestion';
import { fetchProvider, filterCandidates } from './marketplace-connectors';
import { normalizeListing } from './providers';
import { readWorkspace, updateWorkspace } from './workspace';

const headers = z.array(z.object({ name: z.string(), value: z.string() }));
type Mime = { mimeType?: string; headers?: z.infer<typeof headers>; body?: { data?: string }; parts?: Mime[] };
const mime: z.ZodType<Mime> = z.object({
  mimeType: z.string().optional(), headers: headers.optional(), body: z.object({ data: z.string().optional() }).optional(),
  parts: z.array(z.lazy(() => mime)).optional(),
});
const official = /^(?:[a-z0-9._+-]+)@(?:leboncoin\.fr|news\.leboncoin\.fr|messagerie\.leboncoin\.fr)$/i;

export function eligibleMessage(payload: Mime) {
  const from = payload.headers?.find(h => h.name.toLowerCase() === 'from')?.value.trim() ?? '';
  const address = from.match(/<([^<>]+)>$/)?.[1] ?? from;
  const results = payload.headers?.find(h => h.name.toLowerCase() === 'authentication-results')?.value ?? '';
  return official.test(address) && /^mx\.google\.com;/i.test(results) &&
    /dmarc=pass[^;]*header\.from=(?:[a-z0-9-]+\.)?leboncoin\.fr(?:\s|;|$)/i.test(results);
}

export function extractMimeText(payload: Mime, depth = 0): string {
  if (depth >= 8) return '';
  const data = payload.body?.data;
  if (data && ['text/plain', 'text/html'].includes(payload.mimeType ?? '')) {
    const source = Buffer.from(data.slice(0, 160000), 'base64url').toString('utf8');
    if (payload.mimeType === 'text/plain') return source;
    return source.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<a\b[^>]*href=["'](https:\/\/(?:www\.)?leboncoin\.fr\/ad\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '$2 $1 ')
      .replace(/<[^>]+>/g, ' ').replace(/&(?:nbsp|#160);/gi, ' ').replace(/&(?:euro|#8364);/gi, '€').replace(/&amp;/gi, '&');
  }
  return (payload.parts ?? []).slice(0, 12).map(part => extractMimeText(part, depth + 1)).join('\n');
}

function settings() {
  const { GMAIL_MARKETPLACE_OWNER: owner, GMAIL_ALERT_LABEL_ID: label, GMAIL_CLIENT_ID: id, GMAIL_CLIENT_SECRET: secret, GMAIL_REFRESH_TOKEN: refresh } = process.env;
  return owner && label && /^Label_\d+$/.test(label) && id && secret && refresh ? { owner: owner.toLowerCase(), label, id, secret, refresh } : null;
}

export function gmailConfigured(email: string) {
  return settings()?.owner === email.toLowerCase();
}

export async function syncMailbox(userId: string, email: string) {
  const config = settings();
  if (!config || config.owner !== email.toLowerCase()) return 0;
  const state = await readWorkspace(userId);
  const started = new Date();
  const last = state.mailbox?.attempted;
  if (last && +started - Date.parse(last) < 60_000) return 0;
  const at = started.toISOString();
  let claimed = false;
  await updateWorkspace(userId, data => {
    if (data.mailbox?.attempted && +started - Date.parse(data.mailbox.attempted) < 60_000) return;
    data.mailbox = { ...data.mailbox, attempted: at, seen: data.mailbox?.seen ?? [] };
    claimed = true;
  });
  if (!claimed) return 0;
  let imported = 0;
  try {
    const response = await fetchProvider('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'refresh_token', client_id: config.id, client_secret: config.secret, refresh_token: config.refresh }),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    const auth = z.object({ access_token: z.string().min(1) }).parse(await response.json());
    const headers = { authorization: 'Bearer ' + auth.access_token };
    const root = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
    const query = new URLSearchParams({ labelIds: config.label, q: 'newer_than:14d -in:trash -in:spam', maxResults: '20' });
    const list = await fetchProvider(root + '?' + query, { headers });
    const messages = z.object({ messages: z.array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]+$/) })).optional() }).parse(await list.json()).messages ?? [];
    const pending = messages.filter(message => !state.mailbox?.seen.includes(message.id)).slice(0, 5);
    const results = await Promise.allSettled(pending.map(async ({ id }) => {
      const response = await fetchProvider(root + '/' + id + '?format=full', { headers });
      const { payload, internalDate } = z.object({ payload: mime, internalDate: z.coerce.number().int().positive() }).parse(await response.json());
      const text = eligibleMessage(payload) ? extractMimeText(payload).slice(0, 10000) : '';
      const entries = text.includes('leboncoin.fr/ad/') ? confirmExtractedPrices(await extractListings(text), text).filter(entry => {
        try { return normalizeListing(entry.url).key.startsWith('leboncoin:'); } catch { return false; }
      }) : [];
      return { id, entries, observed: new Date(internalDate).toISOString() };
    }));
    await updateWorkspace(userId, data => {
      const mailbox = data.mailbox!;
      for (const result of results) {
        if (result.status !== 'fulfilled') continue;
        const { id, entries, observed } = result.value;
        if (mailbox.seen.includes(id)) continue;
        imported += ingestListings(data, entries, 'alert', observed).inserted.length;
        for (const watch of data.watches ?? []) if (watch.provider === 'leboncoin') {
          ingestListings(data, filterCandidates(entries, watch), 'alert', observed, watch.id);
        }
        mailbox.seen.push(id);
      }
      mailbox.seen = mailbox.seen.slice(-150);
      mailbox.checked = at;
      mailbox.error = results.some(result => result.status === 'rejected');
    });
  } catch {
    await updateWorkspace(userId, data => { if (data.mailbox) data.mailbox.error = true; });
  }
  return imported;
}

export async function syncConfiguredMailbox() {
  const configured = settings();
  if (!configured) return 0;
  const [user] = await database().select({ id: users.id, email: users.email }).from(users).where(eq(users.email, configured.owner));
  return user ? syncMailbox(user.id, user.email) : 0;
}
