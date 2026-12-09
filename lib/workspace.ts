import { eq } from 'drizzle-orm';
import { database } from './db';
import { emptyWorkspace, type Workspace } from './domain';
import { workspaces } from './schema';

export async function readWorkspace(userId: string) {
  const [row] = await database().select().from(workspaces).where(eq(workspaces.userId, userId));
  return row?.data ?? emptyWorkspace();
}

export async function updateWorkspace(userId: string, change: (data: Workspace) => void) {
  await database().transaction(async tx => {
    await tx.insert(workspaces).values({ userId, data: emptyWorkspace() }).onConflictDoNothing();
    const [row] = await tx.select().from(workspaces).where(eq(workspaces.userId, userId)).for('update');
    change(row.data);
    await tx.update(workspaces).set({ data: row.data }).where(eq(workspaces.userId, userId));
  });
}
