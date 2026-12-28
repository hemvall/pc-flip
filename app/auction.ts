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

import { configure } from '@/lib/auction-mail';
export async function manageFeed(action: string, input: unknown) {
  const user = await requireUser();
  try {
    const message = await configure(user, action, input);
    revalidatePath('/', 'layout');
    return message;
  } catch {
    return 'Échec de validation. Vérifiez le propriétaire, le libellé, l’expéditeur, le Message-ID et les critères.';
  }
}
