import { AuctionRadar } from './auction-radar';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Bookmark, ChevronDown, ExternalLink, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { aiEnabled } from '@/lib/ai';
import { identifyHardware } from '@/lib/components-id';
import { assess, categories, euro, moneyInput, today, type Listing, type Provider, type Workspace } from '@/lib/domain';
import { gmailConfigured } from '@/lib/gmail-alerts';
import { watchProviders } from '@/lib/marketplace-connectors';
import { stageOf } from '@/lib/negotiation';
import { latestPriceDrop, withMarketComparables } from '@/lib/pricing';
import { adapters, providerNames, type Search as Filters } from '@/lib/providers';
import { Form } from './form';
import { PartVisual } from './part-visual';
import { Button } from './ui/button';
import { CategoryField, Empty, Field, Heading, longDate, Panel } from './view';
import { sourceHealth } from './watch';

const providers = Object.keys(providerNames) as Provider[];
const sourceLink = (url: string, label: string) => <a className="text-link" href={url} target="_blank" rel="noreferrer">{label} <ExternalLink size={14} /></a>;
const views = { recent: 'Nouvelles annonces', best: 'Meilleures affaires', drops: 'Baisses de prix', risk: 'Risque faible', potential: 'Potentiel élevé', saved: 'Enregistrées', contacted: 'Contactées', ignored: 'Ignorées' };

function ImportCards({ workspace, searchId }: { workspace: Workspace; searchId: string }) {
  return <>
    {aiEnabled() && <Panel title="Import rapide" description="Collez le texte d’une annonce ou d’une alerte avec les liens et les prix. PC Flip remplit les champs.">
      <Form action="quickImport" label="Importer automatiquement">
        <label>Annonce ou alerte<textarea name="text" rows={5} required maxLength={10000} /></label>
        <div className="fields"><label>Origine<select name="origin"><option value="manual">Texte copié</option><option value="alert">Alerte officielle</option><option value="capture">Sélection de l’extension</option></select></label>
        <label>Associer à une recherche<select name="watch" defaultValue={searchId}><option value="">Aucune</option>{workspace.watches?.map(w => <option value={w.id} key={w.id}>{w.term} · {providerNames[w.provider ?? 'ebay']}</option>)}</select></label></div>
      </Form>
    </Panel>}
    <Panel title="Importer une annonce" description="Pour une annonce sans texte à copier, renseignez le lien et les informations essentielles.">
      <Form action="import" label="Enregistrer l’annonce"><div className="fields">
        <Field label="URL de l’annonce" name="url" type="url" required />
        <Field label="Titre" name="title" required />
        <CategoryField /><Field label="Prix demandé (€)" name="ask" type="number" required />
        <Field label="Ville" name="city" /><Field label="Date de publication" name="published" type="date" />
        <Field label="URL de la photo" name="image" type="url" />
        <details className="wide"><summary>Coordonnées approximatives (facultatif)</summary><div className="fields">
          <Field label="Latitude" name="latitude" placeholder="48.8566" /><Field label="Longitude" name="longitude" placeholder="2.3522" />
        </div></details>
        <label className="wide">Description<textarea name="description" rows={3} /></label>
      </div></Form>
    </Panel>
  </>;
}

export function Opportunities({ workspace, query }: { workspace: Workspace; query: Record<string, string | string[] | undefined> }) {
  const filter = (key: string) => typeof query[key] === 'string' ? query[key] as string : '';
  const provider = providers.find(p => p === filter('source'));
  const category = categories.find(c => c === filter('categorie'));
  const max = Number(filter('max'));
  const latitude = Number(filter('lat').replace(',', '.'));
  const longitude = Number(filter('lon').replace(',', '.'));
  const km = Number(filter('km').replace(',', '.'));
  const radiusRequested = Boolean(filter('km') || filter('lat') || filter('lon'));
  const radius = filter('lat') && filter('lon') && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && km > 0 && km <= 20000
    ? { center: { latitude, longitude }, km } : undefined;
  const search: Filters = { term: filter('q'), category, city: filter('ville'), max: max > 0 ? Math.round(max * 100) : undefined, radius };
  const view = filter('vue') || 'recent';
  const searchId = filter('veille');
  const purchased = new Set(workspace.parts.flatMap(p => p.listingId ? [p.listingId] : []));
  const rows = (provider ? [provider] : providers).flatMap(p => adapters[p].search(workspace.listings, search))
    .filter(l => (!searchId || l.searchIds?.includes(searchId)) && (view === 'ignored' ? l.disposition === 'ignored' : l.disposition !== 'ignored'))
    .map(listing => ({ listing, result: assess(withMarketComparables(listing, workspace.listings)) }))
    .filter(({ listing, result }) => {
      if (view === 'saved') return listing.disposition === 'saved';
      if (view === 'contacted') return !purchased.has(listing.id) && ['contacted', 'waiting', 'negotiating', 'agreement'].includes(stageOf(listing));
      if (view === 'drops') return latestPriceDrop(listing) > 0;
      if (view === 'best') return !purchased.has(listing.id) && (result.score ?? 0) >= 55 && (result.resaleMargin ?? 0) > 0;
      if (view === 'risk') return !purchased.has(listing.id) && result.risks === 0 && ['moyenne', 'élevée'].includes(result.confidence) && (listing.ai?.missing.length ?? 1) === 0;
      if (view === 'potential') return !purchased.has(listing.id) && (result.resaleMargin ?? 0) >= 2000;
      return true;
    })
    .sort((a, b) => view === 'best' ? (b.result.score ?? 0) - (a.result.score ?? 0) :
      view === 'potential' ? (b.result.resaleMargin ?? 0) - (a.result.resaleMargin ?? 0) :
      view === 'drops' ? latestPriceDrop(b.listing) - latestPriceDrop(a.listing) :
      (b.listing.published || b.listing.seenAt || '').localeCompare(a.listing.published || a.listing.seenAt || ''));
  return <>
    <Heading title="Opportunités" description=""><Button asChild variant="outline"><Link href="/bons-plans">Ouvrir la veille <ArrowUpRight size={14} /></Link></Button></Heading>
    {!!workspace.auctions?.length && <AuctionRadar workspace={workspace} />}
    {filter('import') === '1' && <ImportCards workspace={workspace} searchId={searchId} />}
    <section className="market-section opportunities-feed">
      <form className="market-filters" action="/opportunites">
        {searchId && <input type="hidden" name="veille" value={searchId} />}
        <div className="market-searchline">
          <label className="market-search"><span className="sr-only">Rechercher</span><input name="q" type="search" defaultValue={filter('q')} autoFocus={filter('recherche') === '1'} placeholder="Rechercher un modèle…" /></label>
          <label><span className="sr-only">Vue</span><select name="vue" defaultValue={view}>{Object.entries(views).map(([v, name]) => <option value={v} key={v}>{name}</option>)}</select></label>
          <label><span className="sr-only">Source</span><select name="source" defaultValue={provider ?? ''}><option value="">Toutes les sources</option>{providers.map(p => <option value={p} key={p}>{providerNames[p]}</option>)}</select></label>
          <Button type="submit" variant="outline"><Search size={16} /> Filtrer</Button>
        </div>
        <details className="market-disclosure filter-drawer" open={Boolean(category || filter('ville') || filter('max') || radiusRequested) || undefined}>
          <summary><SlidersHorizontal size={15} /> Plus de filtres <ChevronDown size={14} /></summary>
          <div className="fields">
            <label>Catégorie<select name="categorie" defaultValue={category ?? ''}><option value="">Toutes</option>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
            <Field label="Ville" name="ville" value={filter('ville')} />
            <Field label="Prix max (€)" name="max" type="number" value={filter('max')} />
            <Field label="Rayon (km)" name="km" type="number" value={filter('km')} />
            <Field label="Latitude du centre" name="lat" value={filter('lat')} placeholder="48.8566" />
            <Field label="Longitude du centre" name="lon" value={filter('lon')} placeholder="2.3522" />
          </div>
        </details>
      </form>
      {radiusRequested && !radius && <p className="error" role="alert">Renseignez le centre et un rayon valide.</p>}
      <div className="market-results-head"><h2>Annonces</h2><small>{rows.length} {rows.length === 1 ? 'résultat' : 'résultats'}</small></div>
      {rows.length ? <div className="market-results">{rows.map(({ listing: l, result }) => {
        const drop = latestPriceDrop(l);
        const bought = purchased.has(l.id);
        const meta = [providerNames[l.provider], l.city || l.category, bought ? 'Achetée' : ''].filter(Boolean).join(' · ');
        return <article className="market-result" key={l.id}>
          <Link className="market-result-main" href={'/opportunites/' + l.id}>
            <PartVisual category={l.category} image={l.image} />
            <div className="market-result-label"><strong>{l.title}</strong><small>{meta}</small></div>
          </Link>
          <div className="market-result-figures">
            <strong>{euro(l.ask)}</strong>
            {drop > 0 ? <small className="market-price-note">−{euro(drop)}</small> :
              result.resaleMargin !== null && <small className="market-price-note">{euro(result.resaleMargin)} de marge est.</small>}
          </div>
          <div className="market-result-actions">
            {!bought && l.provider !== 'dealabs' && <Button asChild variant="outline"><Link href={'/negociations/' + l.id}>Négocier</Link></Button>}
            <Form action="disposition" id={l.id} compact iconOnly icon={<Bookmark size={17} fill={l.disposition === 'saved' ? 'currentColor' : 'none'} />} label={l.disposition === 'saved' ? 'Retirer des favoris' : l.disposition === 'ignored' ? 'Réafficher' : 'Enregistrer'}>
              <input type="hidden" name="value" value={l.disposition ? 'active' : 'saved'} />
            </Form>

          </div>
        </article>;
      })}</div> : <Empty title={workspace.listings.length ? 'Aucun résultat' : 'Aucune annonce'} text={workspace.listings.length ? 'Ajustez les filtres.' : 'La veille et les imports alimentent cette liste.'} href={workspace.listings.length ? '/opportunites' : '/bons-plans'} label={workspace.listings.length ? 'Effacer les filtres' : 'Configurer la veille'} />}
    </section>
  </>;
}

export function Deal({ listing, bought }: { listing: Listing; bought: boolean }) {
  const assessment = assess(listing);
  const hardware = identifyHardware(listing.title, listing.description);
  return <>
    <Link className="text-link back" href="/opportunites"><ArrowLeft size={15} />Opportunités</Link>
    <Heading title={listing.title} description={[listing.category, providerNames[listing.provider], listing.city, listing.published && longDate(listing.published)].filter(Boolean).join(' · ')}>
            {listing.provider === 'dealabs'
        ? <Button asChild variant="outline"><a href={listing.url} target="_blank" rel="noreferrer">Ouvrir la promotion <ArrowUpRight size={15} /></a></Button>
        : <Button asChild variant="outline"><Link href={'/negociations/' + listing.id}>Ouvrir la négociation <ArrowUpRight size={15} /></Link></Button>}
    </Heading>
    <div className="stats">
      {[['Prix demandé', euro(listing.ask)], ['Valeur estimée', assessment.value === null ? '—' : euro(assessment.value)], ['Marge nette estimée', assessment.resaleMargin === null ? '—' : euro(assessment.resaleMargin)], ['Score', assessment.score === null ? '—' : assessment.score + '/100']].map(([label, value]) => <article className="stat" key={label}><span>{label}</span><strong>{value}</strong></article>)}
    </div>
    <div className="dashboard-grid">
      <Panel title="Analyse de l’annonce" description={assessment.source + ' · confiance ' + assessment.confidence}>
        {hardware.label && <p className="analysis-note"><strong>{hardware.label}</strong>{hardware.details && ' · ' + hardware.details}</p>}
        {listing.description && <p className="preserve">{listing.description}</p>}
        <div className="link-row">{sourceLink(listing.url, 'Voir l’annonce')}{listing.image && sourceLink(listing.image, 'Voir la photo')}</div>
        <div className="stack">
          <div className="mini-row"><span>Prix cible</span><b>{assessment.ceiling === null ? 'Plafond à fixer' : euro(assessment.offer)}</b></div>
          <div className="mini-row"><span>Plafond recommandé</span><b>{assessment.ceiling === null ? '—' : euro(assessment.ceiling)}</b></div>
          <div className="mini-row"><span>Livraison et déplacement</span><b>{euro(assessment.buyCosts)}</b></div>
          <div className="mini-row"><span>Marge avant frais de revente</span><b>{assessment.margin === null ? '—' : euro(assessment.margin)}</b></div>
          <div className="mini-row"><span>Demande</span><span>{assessment.demand}</span></div>
        </div>
        {listing.ai && <div className="analysis-note"><b>{listing.ai.model}</b><h3>Risques techniques</h3><ul>{listing.ai.risks.map((v, i) => <li key={i}>{v}</li>)}</ul><h3>Informations à vérifier</h3><ul>{listing.ai.missing.map((v, i) => <li key={i}>{v}</li>)}</ul></div>}
        <div className="link-row">
          {!bought && <Form action="disposition" id={listing.id} compact label={listing.disposition === 'ignored' ? 'Réafficher' : 'Ignorer'}><input type="hidden" name="value" value={listing.disposition === 'ignored' ? 'active' : 'ignored'} /></Form>}
          {aiEnabled() ? <Form action="analyze" id={listing.id} compact label="Analyser avec l’IA" /> : <p className="muted"><Sparkles size={14} /> Assistant IA non configuré.</p>}
        </div>
      </Panel>
      <div id="achat"><Panel title="Enregistrer l’achat" description="Enregistrez le total réellement payé pour ajouter le composant à l’inventaire.">
        {bought ? <Button asChild variant="outline"><Link href="/inventaire">Voir l’inventaire</Link></Button> : <Form action="purchase" id={listing.id} label="Enregistrer l’achat">
          <Field label="Prix payé (€)" name="cost" type="number" value={moneyInput((listing.negotiation?.agreed ?? listing.ask) + assessment.buyCosts)} required />
          <Field label="Date d’achat" name="date" type="date" value={today()} required /><Field label="Vendeur ou source" name="source" value={listing.negotiation?.seller} /><Field label="État déclaré" name="condition" />
        </Form>}
      </Panel></div>
    </div>
    <Panel title="Estimation et frais" description="Le plafond réserve 20 % de la valeur estimée et déduit vos frais. Les prix affichés sont des indices. Le score est plafonné quand les données sont faibles.">
      <Form action="pricing" id={listing.id} label="Recalculer"><div className="fields">
        <Field label="Livraison (€)" name="shipping" type="number" value={moneyInput(listing.costs?.shipping ?? null)} />
        <Field label="Déplacement (€)" name="travel" type="number" value={moneyInput(listing.costs?.travel ?? null)} />
        <Field label="Frais de revente (€)" name="resale" type="number" value={moneyInput(listing.costs?.resale ?? null)} />
        <Field label="Hypothèse de revente (€)" name="assumedValue" type="number" value={moneyInput(listing.costs?.assumedValue ?? null)} />
      </div></Form>
      {listing.priceHistory && listing.priceHistory.length > 1 && <details><summary>Historique des prix</summary>{listing.priceHistory.map((price, i) => <div className="mini-row" key={i}><span>{longDate(price.at)}</span><strong>{euro(price.cents)}</strong></div>)}</details>}
    </Panel>
    <Panel title="Comparables" description="Les annonces actives proches sont rapprochées automatiquement. Vous pouvez ajouter un prix affiché ou une vente constatée.">
      {listing.quotes.map(q => <div key={q.url} className="mini-row">{sourceLink(q.url, q.provenance === 'verified-sale' ? 'Vente vérifiée' : q.sold ? 'Vente déclarée' : q.provenance === 'active' ? 'Comparaison active' : 'Prix affiché déclaré')}<b>{euro(q.cents)}</b></div>)}
      <Form action="quote" id={listing.id} label="Ajouter un comparable"><div className="fields"><Field label="URL du comparable" name="url" type="url" required /><Field label="Prix (€)" name="price" type="number" required /></div><label className="check"><input type="checkbox" name="sold" /> Vente constatée</label></Form>
    </Panel>
  </>;
}

export function Settings({ email, workspace }: { email: string; workspace: Workspace }) {
  return <>
    <Heading title="Paramètres" description="Gérez votre espace de travail et consultez l’état des intégrations." />
    <Panel title="Compte"><p>{email}</p></Panel>
    <Panel title="Sources et synchronisation" description="Les identifiants se règlent côté serveur. Les recherches sont activées dans Bons plans.">
      {watchProviders.map(provider => <div className="mini-row" key={provider}><strong>{providerNames[provider]}</strong><span>{sourceHealth(workspace, provider)}</span></div>)}
      <div className="mini-row"><strong>Dealabs Informatique</strong><span>{workspace.radar?.error ? 'Erreur de synchronisation' : workspace.radar?.checked ? 'Connecté · promotions RSS' : 'Flux RSS · collecte quotidienne'}</span></div>
      <div className="mini-row"><strong>Alertes Gmail Leboncoin</strong><span>{gmailConfigured(email) ? workspace.mailbox?.error ? 'Erreur de synchronisation' : workspace.mailbox?.checked ? 'Connecté' : 'Configuré · synchronisation à tester' : 'Configuration requise'}</span></div>
      {gmailConfigured(email) && <Form action="mailSync" label="Tester la boîte d’alertes" compact />}
      <details><summary>Configurer un accès</summary><ul className="flags">
        <li>eBay Browse API : EBAY_CLIENT_ID et EBAY_CLIENT_SECRET.</li>
        <li>Leboncoin ou Facebook : flux HTTPS dûment autorisé configuré par l’administrateur.</li>
        <li>Gmail : autorisation OAuth en lecture seule et libellé réservé aux notifications de recherche Leboncoin.</li>
      </ul></details>
      <Link className="text-link" href="/bons-plans">Gérer les recherches <ArrowUpRight size={14} /></Link>
    </Panel>
    <Panel title="Assistant IA" description={aiEnabled() ? 'Configuration serveur détectée.' : 'Non configuré. Renseignez GROQ_API_KEY sur le serveur.'}><p>Groq prépare l’analyse et les brouillons à partir des informations que vous importez.</p></Panel>
    <Panel title="Raccourcis"><div className="mini-row"><span>Importer une annonce</span><kbd>N</kbd></div><div className="mini-row"><span>Rechercher</span><kbd>/</kbd></div></Panel>
  </>;
}
