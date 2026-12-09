'use client';
import { useActionState, useState, type ReactNode } from 'react';
import { Check, Copy, LoaderCircle } from 'lucide-react';
import { authenticate, mutate, type State } from '@/app/actions';
import { allowsDraft } from '@/lib/negotiation';
import { Button } from './ui/button';

export function Form({ action, id, label, children, compact, mode, icon, iconOnly }: { action?: string; id?: string; label: string; children?: ReactNode; compact?: boolean; icon?: ReactNode; iconOnly?: boolean; mode?: 'signup' | 'login' | 'code' }) {
  const [state, dispatch, pending] = useActionState<State, FormData>(mode ? authenticate : mutate, {});
  return <form action={dispatch} className={compact ? 'compact-form' : 'entry-form'}>
    {action && <input type="hidden" name="action" value={action} />}
    {id && <input type="hidden" name="id" value={id} />}
    {mode && <input type="hidden" name="mode" value={mode} />}
    <fieldset disabled={pending}>
      {children}
            <Button type="submit" variant={compact ? 'outline' : 'default'} disabled={pending}
        aria-label={iconOnly ? label : undefined} title={iconOnly ? label : undefined} className={iconOnly ? 'market-icon-button' : undefined}>
        {pending ? <LoaderCircle className="spin" size={15} /> : icon}{!iconOnly && label}
      </Button>
    </fieldset>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.ok && <p className="success" role="status">{state.ok}</p>}
  </form>;
}

export function CopyDraft({ text, ceiling }: { text: string; ceiling: number | null }) {
  const [status, set] = useState('');
  return <div className="copy-draft">
    <Button type="button" variant="outline" onClick={async event => {
      const field = event.currentTarget.closest('article')?.querySelector('textarea');
      const value = field?.value ?? text;
      if (!allowsDraft(value, ceiling)) { set('Le montant du brouillon doit respecter le plafond d’achat.'); return; }
      try { await navigator.clipboard.writeText(value); set('Copié'); }
      catch { field?.select(); set('Sélectionnez puis copiez le texte.'); }
    }}>{status === 'Copié' ? <Check size={15} /> : <Copy size={15} />} Copier</Button>
    {status && <span role="status">{status}</span>}
  </div>;
}
