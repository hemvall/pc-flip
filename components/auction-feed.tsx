'use client';
import { useState, useTransition } from 'react';
import { Radio, RefreshCw } from 'lucide-react';
import { manageFeed } from '@/app/auction';
import { cents, type Feed } from '@/lib/auction';
import { euro, moneyInput } from '@/lib/domain';
import { Button } from './ui/button';

export function FeedPanel({
  feed,
  ready,
}: {
  feed?: Omit<Feed, 'seen' | 'label'>;
  ready: boolean;
}) {
  const [pending, start] = useTransition();
  const [message, set] = useState('');
  function run(action: string, input?: unknown) {
    start(async () => {
      try {
        set(await manageFeed(action, input));
      } catch {
        set('Serveur indisponible. Vérifiez le dernier relevé.');
      }
    });
  }
  return (
    <section className="panel feed-box">
      <h2>
        <Radio size={19} /> Alertes e-mail ·{' '}
        {ready && feed?.enabled ? 'activées' : 'désactivées'}
      </h2>
      {!ready && (
        <p>
          Connexion réservée au propriétaire. Vérifiez la configuration Gmail et
          le libellé dédié sur AppHaven.
        </p>
      )}
      {feed && (
        <>
          <small>
            {feed.sender} · {feed.keywords || 'Tous les mots'} ·{' '}
            {feed.radius ? feed.radius + ' km de Lille' : 'Tous lieux'} ·{' '}
            {feed.budget !== null ? euro(feed.budget) : 'Budget libre'} ·{' '}
            {feed.target / 100} %
          </small>
          <p>
            Dernier relevé ·{' '}
            {feed.checked
              ? new Date(feed.checked).toLocaleString('fr-FR', {
                  timeZone: 'Europe/Paris',
                })
              : 'Aucun'}
          </p>
          {feed.issue && <p className="error">{feed.issue}</p>}
          <div className="lot-actions">
            {ready &&
              (feed.enabled ? (
                <Button disabled={pending} onClick={() => run('refresh')}>
                  <RefreshCw size={16} />
                  Actualiser
                </Button>
              ) : (
                <Button
                  disabled={pending}
                  onClick={() => run('enable', feed.verified)}
                >
                  Activer après test · {feed.sample} lien(s)
                </Button>
              ))}
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run('disable')}
            >
              {feed.enabled ? 'Désactiver' : 'Annuler le test'}
            </Button>
          </div>
        </>
      )}
      {ready && !feed && (
        <details>
          <summary>Tester une alerte choisie</summary>
          <p>
            Placez une alerte récente dans le libellé dédié. Dans Gmail, ouvrez
            « Afficher l’original ». Le test vérifie ce seul message avant
            activation.
          </p>
          <form
            className="lot-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const val = (k: string) => String(form.get(k) ?? '').trim();
              try {
                run('test', {
                  sender: val('sender'),
                  sample: val('sample').replace(/^<|>$/g, ''),
                  keywords: val('keywords'),
                  budget: cents(val('budget')),
                  radius: val('radius') ? Number(val('radius')) : null,
                  target: cents(val('target')),
                });
              } catch {
                set('Montants invalides.');
              }
            }}
          >
            <label>
              Expéditeur exact
              <input required type="email" name="sender" />
            </label>
            <label>
              Message-ID
              <input required name="sample" />
            </label>
            <label>
              Mots clés séparés par virgule
              <input name="keywords" maxLength={100} />
            </label>
            <label>
              Rayon de Lille (km)
              <input type="number" min="1" name="radius" />
            </label>
            <label>
              Budget total (€)
              <input name="budget" type="number" min="0.01" step=".01" />
            </label>
            <label>
              Marge cible (%)
              <input
                name="target"
                type="number"
                min="0"
                max="99.99"
                step=".01"
                required
                defaultValue={moneyInput(2500)}
              />
            </label>
            <Button disabled={pending}>Tester sans activer</Button>
          </form>
        </details>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
