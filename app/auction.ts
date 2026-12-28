'use server';
import { requireUser } from '@/lib/auth';
import { updateWorkspace } from '@/lib/workspace';
import { saveLot } from '@/lib/auction';
import { revalidatePath } from 'next/cache';
export async function record(input: unknown, confirmPurchase: boolean) {
  const user = await requireUser();
  let error = '';
  try {
    await updateWorkspace(user.id, (w) => {
      error = saveLot(w, input, confirmPurchase === true);
    });
  } catch {
    return 'Échec de l’enregistrement. Vérifiez le lien, les noms et montants ou réessayez.';
  }
  if (!error) revalidatePath('/', 'layout');
  return error;
}
