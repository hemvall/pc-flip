import Auctions from '@/components/auctions';
import { requireUser } from '@/lib/auth';
import { readWorkspace } from '@/lib/workspace';
export default async function Page() {
  const user = await requireUser();
  return <Auctions lots={(await readWorkspace(user.id)).auctions ?? []} />;
}
