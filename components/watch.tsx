import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ebayReady } from '@/lib/watch';
import { euro, type Workspace } from '@/lib/domain';
import { Form } from './form';
import { CategoryField, Field, Heading, Panel } from './view';

export function Watchboard({ workspace }: { workspace: Workspace }) {
  const connected = ebayReady();
  const watches = workspace.watches ?? [];
  return <>
    <Heading title="Bons plans" description="Choisissez un composant et un prix maximum, livraison comprise. La veille remonte les annonces d’occasion qui respectent votre budget." />
    {!connected && <Panel title="Veille eBay en attente de connexion" description="L’accès API eBay doit être configuré pour lancer la recherche automatique. Vous pouvez déjà enregistrer vos recherches."><Link className="text-link" href="/opportunites?import=1">Importer une annonce ou une alerte Leboncoin <ArrowUpRight size={14} /></Link></Panel>}
    <Panel title="Ajouter une recherche">
      <Form action="saveWatch" label="Suivre cette recherche"><div className="fields">
        <Field label="Composant recherché" name="term" placeholder="RTX 3060 12 Go" required />
        <CategoryField value="GPU" />
        <Field label="Prix maximum, livraison incluse (€)" name="max" type="number" required />
      </div></Form>
      {connected && watches.length > 0 && <div className="link-row"><Form action="refreshWatches" label="Actualiser maintenant" compact /></div>}
    </Panel>
    {watches.map(watch => <Panel key={watch.id} title={watch.term} description={'Budget : ' + euro(watch.max) + ' · ' + (watch.checked ? 'Vérifié le ' + new Date(watch.checked).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) : 'Recherche en attente')}>
      {watch.error && <p className="error">La dernière recherche eBay a échoué. Les résultats précédents restent affichés.</p>}
      {watch.results.length ? <div className="stack">{watch.results.map(deal => <div className="mini-row" key={deal.id}>
        <a className="text-link" href={deal.url} target="_blank" rel="noreferrer">{deal.title} <ArrowUpRight size={14} /></a><span><strong>{euro(deal.total)}</strong><small>{euro(watch.max - deal.total)} sous le budget</small></span>
        <Form action="saveWatchDeal" id={watch.id} label="Enregistrer" compact><input name="item" type="hidden" value={deal.id} /></Form>
      </div>)}</div> : <p>{watch.checked ? 'Aucune annonce d’occasion dans ce budget.' : 'Les annonces apparaîtront après la première recherche.'}</p>}
      <div className="link-row"><a className="text-link" href={"https://www.ebay.fr/sch/i.html?" + new URLSearchParams({ _nkw: watch.term, _udhi: String(watch.max / 100), LH_ItemCondition: "3000" })} target="_blank" rel="noreferrer">Ouvrir cette recherche sur eBay <ArrowUpRight size={14} /></a><Form action="removeWatch" id={watch.id} label="Arrêter la veille" compact /></div>
    </Panel>)}
  </>;
}
