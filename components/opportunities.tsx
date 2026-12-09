import Link from 'next/link';
import { ArrowDownRight, ArrowLeft, ArrowUpRight, ExternalLink, Plus, Search, Sparkles } from 'lucide-react';
import { aiEnabled } from '@/lib/ai';
import { assess, categories, euro, moneyInput, today, type Listing, type Provider, type Workspace } from '@/lib/domain';
import { adapters, providerNames, type Search as Filters } from '@/lib/providers';
import { CopyDraft, Form } from './form';
import { Button } from './ui/button';
import { CategoryField, Empty, Field, Heading, longDate, Panel } from './view';

const providers = Object.keys(providerNames) as Provider[];
const sourceLink = (url: string, label: string) => <a className="text-link" href={url} target="_blank" rel="noreferrer">{label} <ExternalLink size={14} /></a>;
const back = (href: string, label: string) => <Link className="text-link back" href={href}><ArrowLeft size={15} />{label}</Link>;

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
    ? { center: { latitude, longitude }, km }
    : undefined;
  const search: Filters = { term: filter('q'), category, city: filter('ville'), max: max > 0 ? Math.round(max * 100) : undefined, radius };
  const rows = (provider ? [provider] : providers).flatMap(p => adapters[p].search(workspace.listings, search)).sort((a, b) => workspace.listings.indexOf(a) - workspace.listings.indexOf(b));
  return <>
    <Heading title="Opportunités" description="Centralisez vos annonces et estimez votre marge avant d’acheter." />
    {filter('import') === '1' && aiEnabled() && <Panel title="Import rapide" description="Collez le texte d’une annonce ou d’une alerte avec les liens et les prix. PC Flip remplit les champs.">
      <Form action="quickImport" label="Importer automatiquement"><label>Annonce ou alerte<textarea name="text" rows={5} required maxLength={10000} /></label></Form>
    </Panel>}
    {filter('import') === '1' ? <Panel title="Importer une annonce" description="Pour une annonce sans texte à copier, renseignez le lien et les informations essentielles.">
      <Form action="import" label="Enregistrer l’annonce"><div className="fields">
        <Field label="URL de l’annonce" name="url" type="url" required autoFocus />
        <Field label="Titre" name="title" required />
        <CategoryField /><Field label="Prix demandé (€)" name="ask" type="number" required />
        <Field label="Ville" name="city" /><Field label="Date de publication" name="published" type="date" />
        <Field label="URL de la photo" name="image" type="url" />
        <details className="wide"><summary>Coordonnées approximatives (facultatif)</summary><div className="fields">
          <Field label="Latitude" name="latitude" placeholder="48.8566" /><Field label="Longitude" name="longitude" placeholder="2.3522" />
        </div></details>
        <label className="wide">Description<textarea name="description" rows={3} /></label>
      </div></Form>
    </Panel> : null}
    <Panel title="Annonces enregistrées" description="Leboncoin et Facebook Marketplace · import manuel">
      <form className="filters" action="/opportunites">
        <Field label="Rechercher" name="q" value={filter('q')} autoFocus={filter('recherche') === '1'} placeholder="Modèle, référence…" />
        <label>Source<select name="source" defaultValue={provider ?? ''}><option value="">Toutes</option>{providers.map(p => <option value={p} key={p}>{providerNames[p]}</option>)}</select></label>
        <label>Catégorie<select name="categorie" defaultValue={category ?? ''}><option value="">Toutes</option>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
        <Field label="Ville" name="ville" value={filter('ville')} /><Field label="Prix max (€)" name="max" type="number" value={filter('max')} />
        <Button type="submit" variant="outline"><Search size={15} /> Filtrer</Button>
        <details className="wide" open={radiusRequested || undefined}><summary>Recherche par rayon</summary><div className="fields">
          <Field label="Latitude du centre" name="lat" value={filter('lat')} placeholder="48.8566" />
          <Field label="Longitude du centre" name="lon" value={filter('lon')} placeholder="2.3522" />
          <Field label="Rayon (km)" name="km" type="number" value={filter('km')} />
          <p>Les annonces renseignées avec des coordonnées apparaissent dans cette recherche.</p>
        </div></details>
      </form>
      {radiusRequested && !radius && <p className='error' role='alert'>Renseignez le centre et un rayon valide.</p>}
      {rows.length ? <div className="table-scroll"><table><thead><tr><th>Annonce</th><th>Source</th><th>Prix demandé</th><th>Marge estimée</th><th>Score</th></tr></thead><tbody>
        {rows.map(l => { const result = assess(l); return <tr key={l.id}><td><Link href={'/opportunites/' + l.id}>{l.title} <ArrowUpRight size={13} /></Link><small>{[l.category, l.city].filter(Boolean).join(' · ')}</small></td><td>{providerNames[l.provider]}</td><td>{euro(l.ask)}</td><td>{result.margin === null ? '—' : euro(result.margin)}</td><td>{result.score ?? '—'}</td></tr>; })}
      </tbody></table></div> : <Empty title={workspace.listings.length ? 'Aucun résultat' : 'Aucune annonce enregistrée'} text={workspace.listings.length ? 'Ajustez les filtres de recherche.' : 'Importez une annonce pour calculer son potentiel.'} href={workspace.listings.length ? '/opportunites' : '/opportunites?import=1'} label={workspace.listings.length ? 'Effacer les filtres' : 'Importer une annonce'} />}
    </Panel>
  </>;
}

export function Deal({ listing, bought }: { listing: Listing; bought: boolean }) {
  const assessment = assess(listing);
  return <>
    {back('/opportunites', 'Opportunités')}
    <Heading title={listing.title} description={[listing.category, providerNames[listing.provider], listing.city, listing.published && longDate(listing.published)].filter(Boolean).join(' · ')}>
      <Button asChild variant="outline"><Link href={'/negociations/' + listing.id}>Ouvrir la négociation <ArrowUpRight size={15} /></Link></Button>
    </Heading>
    <div className="stats">
      {[['Prix demandé', euro(listing.ask)], ['Valeur estimée', assessment.value === null ? '—' : euro(assessment.value)], ['Marge potentielle', assessment.margin === null ? '—' : euro(assessment.margin)], ['Score', assessment.score === null ? '—' : assessment.score + '/100']].map(([label, value]) => <article className="stat" key={label}><span>{label}</span><strong>{value}</strong></article>)}
    </div>
    <div className="dashboard-grid">
      <Panel title="Analyse de l’annonce" description={assessment.source}>
        {listing.description && <p className="preserve">{listing.description}</p>}
        <div className="link-row">{sourceLink(listing.url, 'Voir l’annonce')}{listing.image && sourceLink(listing.image, 'Voir la photo')}</div>
        <div className="stack">
          <div className="mini-row"><span>Offre suggérée</span><b>{euro(assessment.offer)}</b></div>
          <div className="mini-row"><span>Plafond recommandé</span><b>{assessment.ceiling === null ? '—' : euro(assessment.ceiling)}</b></div>
        </div>
        {listing.ai && <div className="analysis-note"><b>{listing.ai.model}</b><h3>Risques techniques</h3><ul>{listing.ai.risks.map((v, i) => <li key={i}>{v}</li>)}</ul><h3>Informations à vérifier</h3><ul>{listing.ai.missing.map((v, i) => <li key={i}>{v}</li>)}</ul></div>}
        {aiEnabled() ? <Form action="analyze" id={listing.id} compact label="Analyser avec l’IA" /> : <p className="muted"><Sparkles size={14} /> Assistant IA non configuré.</p>}
      </Panel>
      <Panel title="Enregistrer l’achat" description="Ajoutez le composant à votre inventaire.">
        {bought ? <Button asChild variant="outline"><Link href="/inventaire">Voir l’inventaire</Link></Button> : <Form action="purchase" id={listing.id} label="Enregistrer l’achat">
          <Field label="Prix payé (€)" name="cost" type="number" value={moneyInput(listing.ask)} required />
          <Field label="Date d’achat" name="date" type="date" value={today()} required /><Field label="Vendeur ou source" name="source" /><Field label="État déclaré" name="condition" />
        </Form>}
      </Panel>
    </div>
    <Panel title="Comparables" description="Documentez les prix affichés ou les ventes constatées avec un lien. La valeur reprend la médiane des ventes déclarées lorsqu’elles existent.">
      {listing.quotes.map(q => <div key={q.url} className="mini-row">{sourceLink(q.url, q.sold ? 'Vente déclarée' : 'Prix affiché déclaré')}<b>{euro(q.cents)}</b></div>)}
      <Form action="quote" id={listing.id} label="Ajouter un comparable"><div className="fields"><Field label="URL du comparable" name="url" type="url" required /><Field label="Prix (€)" name="price" type="number" required /></div><label className="check"><input type="checkbox" name="sold" /> Vente constatée</label></Form>
    </Panel>
  </>;
}

export function Inbox({ workspace, listing }: { workspace: Workspace; listing?: Listing }) {
  const rows = workspace.listings;
  return <>
    <Heading title="Négociations" description="Préparez vos offres et conservez l’historique des échanges." />
    <div className="inbox">
      <Panel title="Conversations">{rows.length ? rows.map(l => <Link key={l.id} aria-current={l.id === listing?.id ? 'page' : undefined} className="thread" href={'/negociations/' + l.id}><strong>{l.title}</strong><small>{providerNames[l.provider]} · {l.messages.length} entrée(s)</small></Link>) : <Empty title="Aucune conversation" text="Importez une annonce pour préparer un message." href="/opportunites?import=1" label="Importer" />}</Panel>
      {listing ? <div className="stack">
        <Panel title={listing.title} description="Le brouillon reste ici. Ouvrez l’annonce pour contacter le vendeur.">
          <div className="link-row">{sourceLink(listing.url, 'Ouvrir l’annonce du vendeur')}<Link className="text-link" href={'/opportunites/' + listing.id}>Voir l’analyse <ArrowUpRight size={14} /></Link></div>
          <Form action="budget" id={listing.id} label="Enregistrer le budget"><Field label="Budget maximum (€)" name="budget" type="number" value={moneyInput(listing.budget)} /></Form>
          {listing.next && <p className="analysis-note">{listing.next}</p>}
          {listing.flags?.length ? <ul className="flags">{listing.flags.map((flag, index) => <li key={index}>{flag}</li>)}</ul> : null}
          <div className="link-row"><Form action="draft" id={listing.id} compact label="Préparer un brouillon" />{aiEnabled() && <Form action="aiDraft" id={listing.id} compact label="Proposer avec l’IA" />}</div>
        </Panel>
        <Panel title="Historique">
          {!listing.messages.length && <p>Aucun échange consigné.</p>}
          <div className="stack">{[...listing.messages].reverse().map((message, index) => <article className="message" key={message.at + index}>
            <strong>{message.kind === 'draft' ? 'Brouillon' : message.kind === 'seller' ? 'Réponse du vendeur' : 'Message consigné manuellement'}</strong>
            {message.kind === 'draft' ? <>
              <Form action="message" id={listing.id} label="Enregistrer la version modifiée" compact><input type="hidden" name="kind" value="draft" /><textarea aria-label="Modifier le brouillon" name="text" defaultValue={message.text} rows={4} required /></Form>
              <CopyDraft text={message.text} />
            </> : <p className="preserve">{message.text}</p>}
          </article>)}</div>
          <Form action="message" id={listing.id} label="Consigner le message">
            <label>Type de message<select name="kind"><option value="seller">Réponse du vendeur</option><option value="recorded">Mon message consigné</option></select></label>
            <label>Message<textarea name="text" rows={3} required /></label>
          </Form>
        </Panel>
      </div> : <Panel title="Sélectionnez une conversation"><Empty title="Vos messages et brouillons" text="Ouvrez une annonce dans la colonne de gauche." /></Panel>}
    </div>
  </>;
}

export function Settings({ email }: { email: string }) {
  return <>
    <Heading title="Paramètres" description="Gérez votre espace de travail et consultez l’état des intégrations." />
    <Panel title="Compte"><p>{email}</p></Panel>
    <Panel title="Sources et synchronisation"><div className="stack">{providers.map(p => <div key={p} className="mini-row"><strong>{providerNames[p]}</strong><span>{adapters[p].status}</span></div>)}</div></Panel>
    <Panel title="Assistant IA" description={aiEnabled() ? 'Configuration serveur détectée.' : 'Non configuré. Renseignez GROQ_API_KEY sur le serveur.'}><p>L’IA utilise les détails de l’annonce et l’historique récent pour préparer des recommandations et des brouillons.</p></Panel>
    <Panel title="Raccourcis"><div className="mini-row"><span><Plus size={15} /> Importer une annonce</span><kbd>N</kbd></div><div className="mini-row"><span><ArrowDownRight size={15} /> Rechercher</span><kbd>/</kbd></div></Panel>
  </>;
}
