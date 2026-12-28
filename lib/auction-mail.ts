import { z } from 'zod';
import { settings, gmailHeaders } from './mail-access';
import { fetchProvider } from './marketplace-connectors';
import { readWorkspace, updateWorkspace } from './workspace';
import {
  links,
  saveLot,
  preferences,
  type Feed,
  type Preferences,
} from './auction';
import type { Workspace } from './domain';

type Owner = { id: string; email: string };
const root = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
const sender = z
  .string()
  .trim()
  .toLowerCase()
  .max(128)
  .regex(/^[a-z0-9._+-]+@(?:[a-z0-9-]+\.)*interencheres\.com$/);
const messageId = z
  .string()
  .trim()
  .max(200)
  .regex(/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+$/);
function config(user: Owner) {
  const base = settings(),
    label = process.env.GMAIL_AUCTION_LABEL_ID;
  return base &&
    base.owner === user.email.toLowerCase() &&
    label &&
    /^Label_\d+$/.test(label) &&
    label !== base.label
    ? { ...base, label }
    : null;
}
export function available(user: Owner) {
  return !!config(user);
}
type Part = {
  mimeType?: string;
  filename?: string;
  body?: { data?: string };
  parts?: Part[];
};
const envelope = z.object({
  internalDate: z.coerce.number().int().positive(),
  labelIds: z.array(z.string()),
  payload: z
    .object({
      headers: z.array(z.object({ name: z.string(), value: z.string() })),
    })
    .passthrough(),
});
function validate(
  input: unknown,
  label: string,
  address: string,
  sample?: string,
) {
  const m = envelope.parse(input);
  const header = (name: string) =>
    m.payload.headers
      .filter((h) => h.name.toLowerCase() === name)
      .map((h) => h.value.trim());
  const from = header('from');
  const auth = header('authentication-results')[0] ?? '';
  const domain = address.split('@')[1];
  const aligned = auth
    .split(';')
    .some(
      (s) =>
        /^\s*dmarc=pass\b/i.test(s) &&
        s.match(/\bheader\.from=([\w.-]+)/i)?.[1].toLowerCase() === domain,
    );
  if (
    !m.labelIds.includes(label) ||
    from.length !== 1 ||
    (from[0].match(/<([^<>]+)>$/)?.[1] ?? from[0]).toLowerCase() !== address ||
    !/^mx\.google\.com;/i.test(auth) ||
    !aligned ||
    !/(?:^|\s)alertes?\b/i.test(header('subject')[0] ?? '') ||
    (sample && header('message-id')[0]?.replace(/^<|>$/g, '') !== sample)
  )
    throw Error('metadata');
  return m;
}
export function candidates(payload: Part, keywords: string) {
  const queue = [payload],
    out = new Map<string, string>();
  let bytes = 0,
    visited = 0,
    recognized = false;
  const terms = keywords
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  while (queue.length) {
    if (++visited > 40) throw Error('size');
    const p = queue.shift()!;
    if (p.filename) continue;
    if (p.parts?.length) {
      if (p.parts.length > 40) throw Error('size');
      queue.push(...p.parts);
    }
    if (
      !p.body?.data ||
      !['text/html', 'text/plain'].includes(p.mimeType ?? '')
    )
      continue;
    bytes += p.body.data.length;
    if (bytes > 400000) throw Error('size');
    const text = Buffer.from(p.body.data, 'base64url').toString('utf8');
    for (const match of text.matchAll(
      /https:\/\/(?:www\.)?interencheres\.com\/[^\s<>"']{1,800}/gi,
    )) {
      const url = links(match[0])[0];
      const id = url?.match(
        /(?:\/lot\/|\/lot-|\/[^/]+-lot-)(\d+)(?:\.html)?$/i,
      )?.[1];
      if (!id) continue;
      recognized = true;
      const offset = match.index!;
      const context =
        text.slice(
          Math.max(text.lastIndexOf('\n', offset) + 1, offset - 100),
          offset,
        ) +
        text
          .slice(offset, offset + match[0].length + 140)
          .split(/\n|<\/a>/i)[0];
      const keyword = terms.find((t) =>
        context.toLowerCase().includes(t.toLowerCase()),
      );
      if (terms.length && !keyword) continue;
      out.set(url, (keyword ?? 'Lot') + ' · ' + id);
      if (out.size > 30) throw Error('size');
    }
  }
  if (!recognized) throw Error('links');
  return Array.from(out, ([url, title]) => ({ url, title }));
}
type Batch = {
  id: string;
  received: string;
  lots: ReturnType<typeof candidates>;
};
async function collect(user: Owner, feed: Feed, sample?: string) {
  const c = config(user);
  if (!c || feed.label !== c.label) throw Error('owner');
  const address = sender.parse(feed.sender);
  const headers = await gmailHeaders(c);
  const q =
    'from:' +
    address +
    ' subject:alerte newer_than:14d -in:trash -in:spam' +
    (sample ? ' rfc822msgid:' + messageId.parse(sample) : '');
  const query = new URLSearchParams({ q, labelIds: c.label, maxResults: '50' });
  const list = z
    .object({
      messages: z
        .array(z.object({ id: z.string().regex(/^[\w-]+$/) }))
        .max(50)
        .optional(),
      nextPageToken: z.string().optional(),
    })
    .parse(await (await fetchProvider(root + '?' + query, { headers })).json());
  const ids = (list.messages ?? []).filter((m) => !feed.seen.includes(m.id));
  if (sample && ids.length !== 1) throw Error('sample');
  const results = await Promise.allSettled(
    ids.slice(0, 5).map(async ({ id }) => {
      const get = async (format: string) =>
        validate(
          await (
            await fetchProvider(root + '/' + id + '?format=' + format, {
              headers,
            })
          ).json(),
          c.label,
          address,
          sample,
        );
      await get('metadata');
      const m = await get('full');
      return {
        id,
        received: new Date(m.internalDate).toISOString(),
        lots: candidates(m.payload as Part, feed.keywords),
      };
    }),
  );
  return {
    batches: results.flatMap((r) =>
      r.status === 'fulfilled' ? [r.value] : [],
    ),
    issue: results.some((r) => r.status === 'rejected')
      ? 'Alerte refusée ou format non reconnu. Vérifiez le libellé et les liens directs.'
      : ids.length > 5 || list.nextPageToken
        ? 'Relevé partiel · 5 messages par passage, 50 derniers maximum.'
        : '',
  };
}
export function importBatch(w: Workspace, b: Batch, p: Preferences) {
  let added = 0;
  for (const lot of b.lots) {
    const error = saveLot(
      w,
      {
        ...lot,
        city: '',
        date: '',
        house: '',
        pickup: '',
        items: [
          {
            name: 'Modèle à préciser',
            category: 'PC complet',
            value: null,
            evidence: '',
          },
        ],
        status: 'study',
        target: p.target,
        revision: 0,
        hammer: null,
        actual: null,
        houseFee: null,
        online: null,
        transport: null,
        commission: null,
        repair: null,
        reserve: null,
      },
      false,
    );
    if (!error) {
      w.auctions![0].received = b.received;
      added++;
    }
  }
  return added;
}
export async function pollAlerts(user: Owner) {
  let added = 0,
    issue = '';
  const c = config(user);
  if (!c) return { added, issue: 'Configuration propriétaire indisponible.' };
  const now = new Date().toISOString();
  let claim: Feed | undefined;
  await updateWorkspace(user.id, (w) => {
    const f = w.auctionFeed;
    if (!f?.enabled || !f.verified || f.label !== c.label) {
      issue = 'Connexion désactivée ou à revalider.';
      return;
    }
    if (f.attempt && Date.now() - Date.parse(f.attempt) < 60000) {
      issue = 'Attendez une minute entre deux relevés.';
      return;
    }
    f.attempt = now;
    claim = { ...f };
  });
  if (!claim) return { added, issue };
  const result = await collect(user, claim).catch(() => ({
    batches: [],
    issue: 'Relevé impossible. Vérifiez OAuth et le libellé Gmail.',
  }));
  await updateWorkspace(user.id, (w) => {
    const f = w.auctionFeed;
    if (!f?.enabled || f.attempt !== now || f.verified !== claim?.verified) {
      issue = 'Relevé annulé.';
      return;
    }
    for (const b of result.batches) {
      if (f.seen.includes(b.id)) continue;
      added += importBatch(w, b, f);
      f.seen.push(b.id);
    }
    f.seen = f.seen.slice(-150);
    f.issue = issue = result.issue;
    if (!issue || result.batches.length) f.checked = now;
  });
  return { added, issue };
}
export async function configure(user: Owner, action: string, raw: unknown) {
  const c = config(user);
  if (action === 'disable') {
    await updateWorkspace(user.id, (w) => {
      delete w.auctionFeed;
    });
    return 'Veille désactivée. Lots conservés.';
  }
  if (!c)
    return 'Configuration AppHaven absente ou accès réservé au propriétaire.';
  if (action === 'test') {
    const input = preferences.extend({ sender, sample: messageId }).parse(raw);
    const f: Feed = {
      ...preferences.parse(input),
      label: c.label,
      sender: input.sender,
      enabled: false,
      seen: [],
    };
    const start = await readWorkspace(user.id);
    if (start.auctionFeed?.enabled)
      return 'Désactivez la veille avant de modifier les critères.';
    const result = await collect(user, f, input.sample);
    if (result.issue || !result.batches[0]?.lots.length)
      return result.issue || 'Aucun lot direct correspondant aux mots clés.';
    f.sample = result.batches[0].lots.length;
    f.verified = new Date().toISOString();
    await updateWorkspace(user.id, (w) => {
      if (
        w.auctionFeed?.enabled ||
        w.auctionFeed?.verified !== start.auctionFeed?.verified
      )
        throw Error('changed');
      w.auctionFeed = f;
    });
    return 'Alerte authentifiée. Vérifiez les réglages avant activation.';
  }
  if (action === 'enable')
    await updateWorkspace(user.id, (w) => {
      const f = w.auctionFeed;
      if (
        !f?.verified ||
        f.verified !== raw ||
        f.label !== c.label ||
        f.enabled
      )
        throw Error('verify');
      f.enabled = true;
    });
  if (action !== 'enable' && action !== 'refresh') throw Error('action');
  const r = await pollAlerts(user);
  return [r.added + ' nouveau(x) lot(s)', r.issue].filter(Boolean).join(' · ');
}
