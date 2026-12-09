import { createHash, timingSafeEqual } from 'node:crypto';
import { runScheduledWatch } from '@/lib/watch';
import { syncConfiguredMailbox } from '@/lib/gmail-alerts';

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (!secret || !timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest('Bearer ' + secret))) {
    return new Response(null, { status: 401 });
  }
  const [checked, importedAlerts] = await Promise.all([runScheduledWatch(), syncConfiguredMailbox()]);
  return Response.json({ checked, importedAlerts });
}
