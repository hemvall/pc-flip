import { Overview } from '@/components/view';
import { requireUser } from '@/lib/auth';
import { readWorkspace } from '@/lib/workspace';
export default async function Home() {
  const user = await requireUser();
  return <Overview workspace={await readWorkspace(user.id)} />;
}
