import { createHash, timingSafeEqual } from 'node:crypto';
import { runScheduledWatch } from '@/lib/watch';
import { syncConfiguredMailbox } from '@/lib/gmail-alerts';
import { runDailyRadar } from '@/lib/radar';

export const maxDuration = 90;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (!secret || !timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest('Bearer ' + secret))) {
    return new Response(null, { status: 401 });
  }
  const [checked, importedAlerts] = await Promise.all([runScheduledWatch(), syncConfiguredMailbox()]);
  const radar = await runDailyRadar();
  return Response.json({ checked, importedAlerts, radar });
}
