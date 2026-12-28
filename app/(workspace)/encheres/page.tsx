import Auctions from '@/components/auctions';
import { requireUser } from '@/lib/auth';
import { readWorkspace } from '@/lib/workspace';
import { available } from '@/lib/auction-mail';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lot?: string }>;
}) {
  const user = await requireUser();
  const w = await readWorkspace(user.id);
  const f = w.auctionFeed;
  const feed = f && {
    enabled: f.enabled,
    verified: f.verified,
    sample: f.sample,
    sender: f.sender,
    keywords: f.keywords,
    radius: f.radius,
    budget: f.budget,
    target: f.target,
    checked: f.checked,
    issue: f.issue,
  };
  return (
    <Auctions
      lots={w.auctions ?? []}
      feed={feed}
      ready={available(user)}
      selectedId={(await searchParams).lot}
    />
  );
}
