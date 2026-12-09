import { viewer } from '@/lib/auth';
import { opportunitiesCsv } from '@/lib/exports';
import { today } from '@/lib/domain';
import { readWorkspace } from '@/lib/workspace';

export async function GET() {
  const user = await viewer();
  if (!user) return new Response(null, { status: 401 });
  const workspace = await readWorkspace(user.id);
  const daily = workspace.radar?.export;
  const day = daily?.at.slice(0, 10) ?? today();
  return new Response(daily?.csv ?? opportunitiesCsv(workspace), { headers: {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': 'attachment; filename="pc-flip-opportunites-' + day + '.csv"',
    'cache-control': 'private, no-store',
  } });
}
