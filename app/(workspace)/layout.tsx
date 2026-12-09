import { Frame } from '@/components/frame';
import { requireUser } from '@/lib/auth';
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return <Frame email={user.email}>{children}</Frame>;
}
