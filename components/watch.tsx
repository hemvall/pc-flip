import { AuctionRadar } from './auction-radar';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, Plus, Settings2 } from 'lucide-react';
import { connectedFor, type Watch } from '@/lib/watch';
import { gmailConfigured } from '@/lib/gmail-alerts';
import { sourceSearchLink, watchProviders } from '@/lib/marketplace-connectors';
import { assess, euro, moneyInput, today, type Workspace } from '@/lib/domain';
import { normalizeListing, providerNames } from '@/lib/providers';
import { latestPriceDrop, withMarketComparables } from '@/lib/pricing';
import { isClosed, stageOf } from '@/lib/negotiation';
import { Form } from './form';
import { RadarPanel } from './radar';
import { CategoryField, Field, Heading, Panel } from './view';

export function sourceHealth(workspace: Workspace, provider: typeof watchProviders[number]) {
  const watches = (workspace.watches ?? []).filter(w => (w.provider ?? 'ebay') === provider);
  if (!connectedFor(provider)) return provider === 'ebay' ? 'Configuration requise' : 'Import assisté · accès direct indisponible';
  const recent = watches.filter(w => w.attempted).sort((a, b) => (b.attempted ?? '').localeCompare(a.attempted ?? ''))[0];
  return recent?.error ? 'Erreur de synchronisation' : recent?.checked ? 'Connecté' : 'Configuré · synchronisation à tester';
}

function SearchFields({ watch }: { watch?: Watch }) {
  return <div className="fields">
    <Field label="Composant recherché" name="term" placeholder="RTX 3060 12 Go" value={watch?.term} required />
    <label>Source<select name="provider" defaultValue={watch?.provider ?? 'leboncoin'}>{watchProviders.map(provider => <option value={provider} key={provider}>{providerNames[provider]}</option>)}</select></label>
    <CategoryField value={watch?.category ?? 'GPU'} />
    <Field label="Budget livraison comprise (€)" name="max" type="number" value={moneyInput(watch?.max ?? null)} required />
    <details className="wide"><summary>Prix minimum, zone et ancienneté</summary><div className="fields">
      <Field label="Prix minimum (€)" name="min" type="number" value={moneyInput(watch?.min ?? null)} />
      <Field label="Ville" name="city" value={watch?.city} />
      <Field label="Publication depuis (jours)" name="days" type="number" value={watch?.days} />
      <Field label="Rayon (km, flux avec coordonnées)" name="radius" type="number" value={watch?.radius?.km} />
      <Field label="Latitude du centre" name="latitude" value={watch?.radius?.center.latitude} />
      <Field label="Longitude du centre" name="longitude" value={watch?.radius?.center.longitude} />
    </div></details>
  </div>;
}

export function Watchboard({ workspace, email }: { workspace: Workspace; email: string }) {
  const watches = workspace.watches ?? [];
  const listings = new Map(workspace.listings.map(listing => [normalizeListing(listing.url).key, listing]));
  const reminders = workspace.listings.filter(l => l.negotiation?.followUp && l.negotiation.followUp <= today() && !isClosed(stageOf(l))).length;
  const useful = workspace.listings.filter(item => item.source && item.source !== 'manual' && item.disposition !== 'ignored' && !isClosed(stageOf(item)))
    .map(item => ({ item, drop: latestPriceDrop(item), result: assess(withMarketComparables(item, workspace.listings)) }))
    .filter(({ item, drop, result }) => drop >= Math.max(1000, Math.round(item.ask * .05)) || (result.score ?? 0) >= 55 && (result.resaleMargin ?? 0) >= 1500)
    .sort((a, b) => b.drop - a.drop || (b.result.score ?? 0) - (a.result.score ?? 0)).slice(0, 5);
  return <>
    <Heading title="Bons plans" description="Promotions et pièces à surveiller." />
    <AuctionRadar workspace={workspace} />
    {reminders > 0 && <Panel title={reminders + ' relance(s) à faire'}><Link className="text-link" href="/negociations?statut=relance">Voir les relances <ArrowUpRight size={14} /></Link></Panel>}
    {useful.length > 0 && <Panel title="À examiner">{useful.map(({ item, drop, result }) => <div className="mini-row" key={item.id}>
      <Link className="text-link" href={'/opportunites/' + item.id}>{item.title} <ArrowUpRight size={14} /></Link>
      <strong>{drop > 0 ? 'Baisse de ' + euro(drop) : 'Marge estimée ' + euro(result.resaleMargin ?? 0)}</strong>
    </div>)}</Panel>}
    <RadarPanel workspace={workspace} />
    <details className="market-settings market-disclosure">
      <summary><Settings2 size={17} /> Sources <ChevronDown size={15} /></summary>
      {watchProviders.map(provider => <div key={provider} className="mini-row"><strong>{providerNames[provider]}</strong><span>{sourceHealth(workspace, provider)}</span></div>)}
      <div className="link-row"><Link className="text-link" href="/parametres">Configurer les sources</Link><Link className="text-link" href="/opportunites?import=1">Importer une alerte ou une sélection</Link></div>
      <div className="link-row">
        {watches.some(w => connectedFor(w.provider ?? 'ebay')) && <Form action="refreshWatches" label="Actualiser les recherches" compact />}
        {gmailConfigured(email) && <Form action="mailSync" label="Importer les alertes Gmail" compact />}
      </div>
    </details>
    <details className="market-settings market-disclosure">
      <summary><Plus size={17} /> Ajouter une recherche <ChevronDown size={15} /></summary>
      <Form action="saveWatch" label="Suivre cette recherche"><SearchFields /></Form>
    </details>
    {watches.map(watch => {
      const provider = watch.provider ?? 'ebay';
      const imported = workspace.listings.filter(item => item.searchIds?.includes(watch.id));
      return <Panel key={watch.id} title={watch.term} description={providerNames[provider] + ' · ' + euro(watch.max) + ' max · ' + (watch.checked ? 'Vérifié le ' + new Date(watch.checked).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) : sourceHealth(workspace, provider))}>
        {watch.error && <p className="error">La dernière recherche a échoué. Les résultats précédents restent disponibles.</p>}
        {watch.results.length ? <div className="stack">{watch.results.map(deal => {
          const saved = listings.get(normalizeListing(deal.url).key);
          return <div className="mini-row" key={deal.id}>
            <a className="text-link" href={deal.url} target="_blank" rel="noreferrer">{deal.title} <ArrowUpRight size={14} /></a><strong>{euro(deal.total)}</strong>
            {saved ? <Link className="text-link" href={'/opportunites/' + saved.id}>Analyser</Link> : <Form action="saveWatchDeal" id={watch.id} label="Importer" compact><input name="item" type="hidden" value={deal.id} /></Form>}
          </div>;
        })}</div> : <p>{watch.checked ? 'Aucune annonce correspondant à la recherche.' : 'La recherche est enregistrée. Ouvrez-la chez le fournisseur ou importez les alertes.'}</p>}
        <div className="link-row">
          <a className="text-link" href={sourceSearchLink(provider, watch.term, watch.max)} target="_blank" rel="noreferrer">Ouvrir chez {providerNames[provider]} <ArrowUpRight size={14} /></a>
          <Link className="text-link" href={'/opportunites?import=1&veille=' + watch.id}>Importer pour cette recherche</Link>
          {imported.length > 0 && <Link className="text-link" href={'/opportunites?veille=' + watch.id}>Voir les {imported.length} opportunités</Link>}
        </div>
        <details><summary>Modifier la recherche</summary><Form action="saveWatch" id={watch.id} label="Enregistrer les modifications"><SearchFields watch={watch} /></Form><Form action="removeWatch" id={watch.id} label="Arrêter la veille" compact /></details>
      </Panel>;
    })}
  </>;
}
