import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Form } from '@/components/form';
import { Field } from '@/components/view';
import { accessCode, signupEnabled, viewer } from '@/lib/auth';

export default async function Login({ searchParams }: { searchParams: Promise<{ inscription?: string }> }) {
  if (await viewer()) redirect('/');
  const codeEnabled = Boolean(accessCode());
  const enabled = !codeEnabled && signupEnabled();
  const signup = enabled && (await searchParams).inscription === '1';
  return <main className="min-h-dvh grid place-items-center p-5"><section className="panel login-panel" aria-label="Connexion PC Flip">
      <h2>{signup ? 'Créer un compte' : 'Connexion'}</h2>
      {codeEnabled ? <Form mode="code" label="Ouvrir PC Flip">
        <label>Code d’accès<input name="code" type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus /></label>
      </Form> : <Form mode={signup ? 'signup' : 'login'} label={signup ? 'Créer mon compte' : 'Se connecter'}>
        <Field name="email" label="Adresse e-mail" type="email" required />
        <label>Mot de passe<input name="password" type="password" minLength={12} maxLength={128} autoComplete={signup ? 'new-password' : 'current-password'} required /></label>
        {signup && <small>12 caractères minimum.</small>}
      </Form>}
      {enabled && <Link className="text-link" href={signup ? '/connexion' : '/connexion?inscription=1'}>{signup ? 'Revenir à la connexion' : 'Créer un compte'}</Link>}
    </section>
  </main>;
}
