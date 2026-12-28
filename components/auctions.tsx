'use client';
import { useState, useTransition } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Hardware } from './hardware';
import { record } from '@/app/auction';
import {
  needsReview,
  cents,
  links,
  estimate,
  type Draft,
  type Lot,
} from '@/lib/auction';
import { euro, categories, moneyInput } from '@/lib/domain';
import { Button } from './ui/button';

const item: Draft['items'][number] = {
  name: '',
  category: 'PC complet',
  value: null,
  evidence: '',
};
const blank: Draft = {
  revision: 0,
  url: '',
  title: '',
  house: '',
  city: '',
  pickup: '',
  slot: '',
  condition: '',
  saleTime: '',
  date: '',
  status: 'study',
  items: [item],
  hammer: null,
  actual: null,
  houseFee: null,
  online: null,
  transport: null,
  commission: null,
  reserve: null,
  repair: null,
  target: 2500,
};
const stages = {
  study: 'À étudier',
  observe: 'Observation',
  won: 'Gagné',
  lost: 'Perdu',
  stock: 'En stock',
};
const stage = (l: Lot) => (l.confirmed ? 'stock' : l.status);
const price = (v: number | null) => (v === null ? 'Inconnu' : euro(v));
const timestamp = (s: string) =>
  new Date(s).toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    dateStyle: 'short',
    timeStyle: 'short',
  });
function Money({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        required={label.includes('cible')}
        step=".01"
        min="0"
        max={label.includes('%') ? 100 : 999999.99}
        placeholder="Inconnu"
        defaultValue={moneyInput(value)}
        onChange={(e) => {
          try {
            onChange(cents(e.target.value));
            e.target.setCustomValidity('');
          } catch {
            onChange(null);
            e.target.setCustomValidity('Deux décimales maximum');
          }
        }}
      />
    </label>
  );
}
function Summary({ data }: { data: Draft }) {
  const { revenue, cost, profit, cap, hammer } = estimate(data);
  const ratio = (base: number | null) =>
    profit === null || !base ? '—' : ((100 * profit) / base).toFixed(1) + ' %';
  const unsafe =
    cap !== null && (cap <= 0 || (hammer !== null && hammer > cap));
  return (
    <section className="panel bid">
      <small>PLAFOND MARTEAU · {data.target / 100} % DE MARGE</small>
      <h2>{cap !== null && cap <= 0 ? 'Aucune mise' : price(cap)}</h2>
      <p className={unsafe ? 'error' : ''}>
        {unsafe
          ? 'Risque élevé · objectif compromis'
          : cap === null
            ? 'Dossier incomplet · vérifiez frais et références'
            : hammer === null
              ? 'Marteau à renseigner'
              : 'Simulation sous plafond ou à la limite'}
      </p>
      {needsReview(data) && (
        <p className="error">
          À vérifier avant toute mise · horaires, retrait, état et frais
        </p>
      )}
      {data.status === 'observe' && (
        <p>
          Observation sans achat · laissez le marteau réel vide si le résultat
          est inconnu.
        </p>
      )}
      <div className="lot-grid">
        {Object.entries({
          Revente: price(revenue),
          'Coût total': price(cost),
          'Gain théorique': price(profit),
          'Marge / CA': ratio(revenue),
          'ROI / coût': ratio(cost),
        }).map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <br />
            <strong>{v}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}
function Editor({ initial, close }: { initial: Draft; close: () => void }) {
  const [d, set] = useState(initial);
  const [error, fail] = useState('');
  const [pending, start] = useTransition();
  const patch = (p: Partial<Draft>) => set((prev) => ({ ...prev, ...p }));
  const locked = 'confirmed' in initial && !!initial.confirmed;
  const money = (
    key:
      | 'hammer'
      | 'actual'
      | 'houseFee'
      | 'online'
      | 'transport'
      | 'commission'
      | 'repair'
      | 'reserve'
      | 'target',
    label: string,
  ) => (
    <Money
      key={key + (['houseFee', 'online'].includes(key) ? preset : '')}
      label={label}
      value={d[key]}
      onChange={(n) => patch({ [key]: n })}
    />
  );
  const [preset, bump] = useState(0);
  return (
    <form
      className="lot-form"
      onSubmit={(e) => {
        e.preventDefault();
        const confirm =
          (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ===
          'stock';
        if (
          confirm &&
          !window.confirm(
            'Achat payé et vérifié ? Les articles seront ajoutés à l’inventaire et le lot sera verrouillé.',
          )
        )
          return;
        start(async () => {
          try {
            const message = await record(d, confirm);
            if (message) fail(message);
            else close();
          } catch {
            fail('Connexion interrompue. Vérifiez le lot avant de réessayer.');
          }
        });
      }}
    >
      <fieldset disabled={locked || pending} className="panel">
        <h2>{d.revision ? d.title || 'Fiche du lot' : 'Prévisualisation'}</h2>
        <details open={!d.revision}>
          <summary>
            {d.revision
              ? locked
                ? 'En stock · Voir la fiche'
                : stages[d.status] + ' · Modifier la fiche'
              : 'Identification et suivi'}
          </summary>
          <label>
            Lien direct du lot Interencheres
            <input
              required
              type="url"
              readOnly={!!d.revision}
              value={d.url}
              onChange={(e) => patch({ url: e.target.value })}
            />
          </label>
          <div className="lot-grid">
            {(['title', 'house', 'city', 'date'] as const).map((k, i) => (
              <label key={k}>
                {
                  [
                    'Nom personnel',
                    'Maison',
                    'Ville et code postal',
                    'Date de vente',
                  ][i]
                }
                <input
                  maxLength={200}
                  required={!i}
                  type={k === 'date' ? 'date' : 'text'}
                  value={d[k]}
                  onChange={(e) => patch({ [k]: e.target.value })}
                />
              </label>
            ))}
            <label>
              Suivi
              <select
                value={d.status}
                onChange={(e) =>
                  patch({ status: e.target.value as Draft['status'] })
                }
              >
                {(['study', 'observe', 'won', 'lost'] as const).map((k) => (
                  <option key={k} value={k}>
                    {stages[k]}
                  </option>
                ))}
              </select>
            </label>
            {money('hammer', 'Marteau estimé (€)')}
            {d.status !== 'study' && money('actual', 'Marteau réel (€)')}
            {money('target', 'Marge cible (%)')}
          </div>
        </details>
        <details>
          <summary>Horaires, retrait et état</summary>
          <div className="lot-grid">
            {(['saleTime', 'pickup', 'slot', 'condition'] as const).map(
              (key, i) => (
                <label key={key}>
                  {
                    [
                      'Heure de vente',
                      'Adresse de retrait',
                      'Date et créneau de retrait',
                      'État vérifié',
                    ][i]
                  }
                  <input
                    maxLength={200}
                    value={d[key] ?? ''}
                    onChange={(e) => patch({ [key]: e.target.value })}
                  />
                </label>
              ),
            )}
          </div>
        </details>
        <details open={!d.revision}>
          <summary>Articles et revente · {d.items.length}</summary>
          {d.items.map((a, i) => {
            function edit(p: Partial<typeof a>) {
              patch({
                items: d.items.map((v, j) => (j === i ? { ...v, ...p } : v)),
              });
            }
            return (
              <div className="lot-grid" key={i + '-' + d.items.length}>
                <label>
                  Article {i + 1}
                  <input
                    required
                    maxLength={200}
                    value={a.name}
                    onChange={(e) => edit({ name: e.target.value })}
                  />
                </label>
                <label>
                  Catégorie
                  <select
                    value={a.category}
                    onChange={(e) =>
                      edit({ category: e.target.value as typeof a.category })
                    }
                  >
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <Money
                  label="Revente prudente (€)"
                  value={a.value}
                  onChange={(value) => edit({ value })}
                />
                <label>
                  Référence et date
                  <input
                    maxLength={200}
                    placeholder="Vente, annonce ou hypothèse"
                    value={a.evidence}
                    onChange={(e) => edit({ evidence: e.target.value })}
                  />
                </label>
                {d.items.length > 1 && (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() =>
                      patch({ items: d.items.filter((_, j) => j !== i) })
                    }
                  >
                    Retirer
                  </Button>
                )}
              </div>
            );
          })}
          <Button
            type="button"
            variant="outline"
            disabled={d.items.length >= 40}
            onClick={() => patch({ items: [...d.items, item] })}
          >
            + Article
          </Button>
        </details>
        <details>
          <summary>Frais et logistique</summary>
          <p>
            Repères TTC à vérifier dans les conditions de vente. Internet à 1,8
            % seulement si refacturé. Saisissez 0 pour les frais absents.
          </p>
          <div className="lot-actions">
            {[1428, 2500].map((r, i) => (
              <Button
                type="button"
                key={r}
                variant="outline"
                onClick={() => {
                  patch({ houseFee: r, online: 180 });
                  bump(preset + 1);
                }}
              >
                {i ? 'Volontaire · 25 %' : 'Judiciaire · 14,28 %'} + 1,8 %
              </Button>
            ))}
          </div>
          <div className="lot-grid">
            {money('houseFee', 'Maison (%)')}
            {money('online', 'Internet (%)')}
            {money('transport', 'Transport (€)')}
            {money('repair', 'Remise en état (€)')}
            {money('commission', 'Commission revente (€)')}
            {money('reserve', 'Imprévus (€)')}
          </div>
        </details>
      </fieldset>
      <div>
        <Summary data={d} />
        {initial.revision > 0 && (
          <details className="panel">
            <summary>Historique · heure de Paris</summary>
            {(initial as Lot).history.map((h, i) => (
              <p key={i}>
                {timestamp(h.at)} · {stages[h.status as keyof typeof stages]} ·{' '}
                Marteau {price(h.hammer)} · Plafond{' '}
                {h.cap !== null && h.cap <= 0 ? 'Aucune mise' : price(h.cap)}
              </p>
            ))}
          </details>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {initial.status === 'won' && d.status === 'won' && !locked && (
          <p>
            Vérifiez tous les coûts réels. Le coût total sera réparti à parts
            égales en stock.
          </p>
        )}
        <div className="lot-actions">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={close}
          >
            Retour
          </Button>
          {!locked && <Button disabled={pending}>Enregistrer</Button>}
          {!locked && initial.status === 'won' && d.status === 'won' && (
            <Button disabled={pending} value="stock">
              Confirmer l’achat
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
export default function Auctions({ lots }: { lots: Lot[] }) {
  const [selected, select] = useState<Draft | null>(null);
  const [text, set] = useState('');
  const [area, filter] = useState('');
  const [status, choose] = useState('');
  const urls = links(text);
  const visible = lots.filter(
    (l) =>
      (!status || stage(l) === status) &&
      (!area ||
        (area === 'Lille' ? /\blille\b/i : /\b(59\d{3}|nord|lille)\b/i).test(
          l.city,
        )),
  );
  return (
    <div className="auctions">
      <header className="auction-heading">
        <div>
          <small>INTERENCHERES</small>
          <h1>Veille enchères</h1>
        </div>
        <Hardware kind="auction" />
      </header>
      {selected ? (
        <Editor initial={selected} close={() => select(null)} />
      ) : (
        <>
          <section className="panel">
            <h2>Importer un lot</h2>
            <p>
              <a
                target="_blank"
                rel="noreferrer"
                href="https://help.interencheres.com/hc/fr/articles/13224836473105-Qu-est-ce-qu-une-alerte-Comment-cr%C3%A9er-une-alerte"
              >
                Créer une alerte gratuite ↗
              </a>{' '}
              · Import manuel, sans synchronisation.
            </p>
            <textarea
              rows={2}
              aria-label="Lien ou alerte"
              placeholder="Lien direct ou texte de votre alerte"
              value={text}
              onChange={(e) => set(e.target.value)}
            />
            {text && !urls.length && (
              <p role="alert" className="error">
                {text.length > 16000
                  ? 'Alerte trop longue'
                  : 'Aucun lien direct reconnu. Copiez le lien HTTPS du lot.'}
              </p>
            )}
            {urls.map((url) => (
              <button
                className="lot-row"
                key={url}
                onClick={() => {
                  select({ ...blank, url });
                  set('');
                }}
              >
                Vérifier · {url}
                <ArrowUpRight />
              </button>
            ))}
            <Button variant="outline" onClick={() => select(blank)}>
              Saisie manuelle
            </Button>
          </section>
          <div className="lot-actions">
            <strong>{visible.length} lot(s)</strong>
            <select
              aria-label="Zone"
              value={area}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">Tous les lieux</option>
              <option>Lille</option>
              <option>Nord</option>
            </select>
            <select
              aria-label="État"
              value={status}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Tous les états</option>
              {Object.entries(stages).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          {visible.map((l) => {
            const { cap } = estimate(l);
            return (
              <article className="panel lot-actions" key={l.url}>
                <Hardware kind="auction" />
                <button className="lot-row" onClick={() => select(l)}>
                  <strong>
                    {l.title} · {stages[stage(l)]}
                  </strong>
                  <small>
                    {l.city || 'Lieu inconnu'} · {l.date || 'Date inconnue'} ·
                    Maj {timestamp(l.updated)}
                  </small>
                </button>
                <span>
                  Plafond ·{' '}
                  {cap !== null && cap <= 0 ? 'Aucune mise' : price(cap)}
                </span>
                <a href={l.url} target="_blank" rel="noreferrer">
                  Source ↗
                </a>
              </article>
            );
          })}
        </>
      )}
    </div>
  );
}
