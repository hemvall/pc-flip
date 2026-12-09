import { createHash, timingSafeEqual } from 'node:crypto';
import { runScheduledWatch } from '@/lib/watch';

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (!secret || !timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest('Bearer ' + secret))) {
    return new Response(null, { status: 401 });
  }
  return Response.json({ checked: await runScheduledWatch() });
}
