import { z } from 'zod';
import { fetchProvider } from './marketplace-connectors';
export function settings() {
  const {
    GMAIL_MARKETPLACE_OWNER: owner,
    GMAIL_ALERT_LABEL_ID: label,
    GMAIL_CLIENT_ID: id,
    GMAIL_CLIENT_SECRET: secret,
    GMAIL_REFRESH_TOKEN: refresh,
  } = process.env;
  return owner && label && /^Label_\d+$/.test(label) && id && secret && refresh
    ? { owner: owner.toLowerCase(), label, id, secret, refresh }
    : null;
}

export function gmailConfigured(email: string) {
  return settings()?.owner === email.toLowerCase();
}

export async function gmailHeaders(
  config: NonNullable<ReturnType<typeof settings>>,
) {
  const response = await fetchProvider('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: config.id,
      client_secret: config.secret,
      refresh_token: config.refresh,
    }),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
  });
  const auth = z
    .object({ access_token: z.string().min(1) })
    .parse(await response.json());
  const headers = { authorization: 'Bearer ' + auth.access_token };
  return headers;
}
