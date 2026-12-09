import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { readWorkspace } from '@/lib/workspace';
import { Watchboard } from '@/components/watch';
import { Overview } from '@/components/view';
import { Deal, Inbox, Opportunities, Settings } from '@/components/opportunities';
import { Builds, BuildDetail, Inventory } from '@/components/inventory';

export default async function WorkspacePage({ params, searchParams }: { params: Promise<{ section: string; detail?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { section, detail = [] } = await params;
  if (detail.length > 1) notFound();
  const [id] = detail;
  const user = await requireUser();
  const workspace = await readWorkspace(user.id);
  if (section === 'bons-plans' && !id) return <Watchboard workspace={workspace} />;
  if (section === 'opportunites' && !id) return <Opportunities workspace={workspace} query={await searchParams} />;
  if (section === 'opportunites') {
    const listing = workspace.listings.find(l => l.id === id);
    if (listing) return <Deal listing={listing} bought={workspace.parts.some(p => p.listingId === id)} />;
  }
  if (section === 'negociations') {
    const listing = workspace.listings.find(l => l.id === id);
    if (!id || listing) return <Inbox workspace={workspace} listing={listing} />;
  }
  if (section === 'inventaire' && !id) return <Inventory workspace={workspace} />;
  if (section === 'configurations' && !id) return <Builds workspace={workspace} />;
  if (section === 'configurations' && id && workspace.builds.some(b => b.id === id)) return <BuildDetail workspace={workspace} id={id} />;
  if (section === 'analyses' && !id) return <Overview workspace={workspace} analytics />;
  if (section === 'parametres' && !id) return <Settings email={user.email} />;
  notFound();
}
