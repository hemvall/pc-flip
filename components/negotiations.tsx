import Link from 'next/link';
import { ArrowUpRight, ExternalLink } from 'lucide-react';
import { aiEnabled } from '@/lib/ai';
import { assess, euro, moneyInput, today, type Listing, type Workspace } from '@/lib/domain';
import { availableStages, isClosed, replyPlan, stageLabels, stageOf } from '@/lib/negotiation';
import { withMarketComparables } from '@/lib/pricing';
import { providerNames } from '@/lib/providers';
import { CopyDraft, Form } from './form';
import { Button } from './ui/button';
import { Empty, Field, Heading, longDate, Panel } from './view';

type Query = Record<string, string | string[] | undefined>;
const due = (listing: Listing) => Boolean(listing.negotiation?.followUp && listing.negotiation.followUp <= today() && !isClosed(stageOf(listing)));
const recent = (listing: Listing) => listing.messages.findLast(message => message.kind !== 'draft');
const touched = (listing: Listing) => recent(listing)?.at ?? listing.negotiation?.updated ?? listing.seenAt ?? '';

function Thread({ listing, bought }: { listing: Listing; bought: boolean }) {
  const stage = bought ? 'purchased' : stageOf(listing);
  const assessment = assess(listing);
  const plan = replyPlan(listing, assessment.offer, assessment.ceiling);
  const sellerUrl = listing.negotiation?.sellerUrl;
  const enabled = !isClosed(stage);
  const next = availableStages(stage);
  return <div className="stack">
    <Panel title={listing.title} description={providerNames[listing.provider] + ' · ' + stageLabels[stage]}>
      <div className="link-row">
        <a className="text-link" href={sellerUrl ?? listing.url} target="_blank" rel="noreferrer">{sellerUrl ? 'Ouvrir la conversation' : 'Ouvrir l’annonce du vendeur'} <ExternalLink size={14} /></a>
        <Link className="text-link" href={'/opportunites/' + listing.id}>Voir l’analyse <ArrowUpRight size={14} /></Link>
      </div>
      <div className="stack">
        <div className="mini-row"><span>Prix vendeur</span><strong>{euro(listing.ask)}</strong></div>
        <div className="mini-row"><span>Prix cible · Plafond</span><strong>{assessment.ceiling === null ? 'Fixer un budget' : euro(assessment.offer) + ' · ' + euro(assessment.ceiling)}</strong></div>
        {plan.counter !== null && <div className="mini-row"><span>Dernier prix détecté</span><strong>{euro(plan.counter)}</strong></div>}
        {listing.negotiation?.agreed !== undefined && <div className="mini-row"><span>Prix convenu</span><strong>{euro(listing.negotiation.agreed)}</strong></div>}
      </div>
      {enabled && stage !== 'agreement' && <p className="analysis-note">{plan.reason}{plan.amount !== null && ' Proposition : ' + euro(plan.amount) + '.'}</p>}
      {listing.negotiation?.summary && <p className="preserve"><strong>Résumé IA : </strong>{listing.negotiation.summary}</p>}
      {listing.next && enabled && <p className="muted">{listing.next}</p>}
      {listing.flags?.length ? <ul className="flags">{listing.flags.map((flag, i) => <li key={i}>{flag}</li>)}</ul> : null}
      {enabled && stage !== 'agreement' && <div className="link-row"><Form action="draft" id={listing.id} compact label="Préparer un brouillon" />{aiEnabled() && <Form action="aiDraft" id={listing.id} compact label="Proposer avec l’IA" />}</div>}
      {stage === 'agreement' && <Button asChild><Link href={'/opportunites/' + listing.id + '#achat'}>Enregistrer l’achat</Link></Button>}
      {stage === 'purchased' && <Button variant="outline" asChild><Link href="/inventaire">Voir l’inventaire</Link></Button>}
    </Panel>
    {(next.length > 0 || enabled) && <Panel title="Suivi du vendeur">
      {enabled && <details><summary>Budget, vendeur et relance</summary>
        <Form action="budget" id={listing.id} label="Enregistrer le budget"><Field label="Budget maximum (€)" name="budget" type="number" value={moneyInput(listing.budget)} /></Form>
        <Form action="followup" id={listing.id} label="Enregistrer le suivi"><div className="fields">
          <Field label="Nom du vendeur" name="seller" value={listing.negotiation?.seller} />
          <Field label="Lien de la conversation" name="sellerUrl" type="url" value={sellerUrl} />
          <Field label="Date de relance" name="followUp" type="date" value={listing.negotiation?.followUp} />
        </div></Form>
      </details>}
      {listing.negotiation?.followUp && <p className={due(listing) ? 'error' : 'muted'}>Relance {due(listing) ? 'à faire' : 'prévue'} · {longDate(listing.negotiation.followUp)}</p>}
      {next.filter(item => item !== 'agreement').length > 0 && <Form action="stage" id={listing.id} label="Changer le statut"><label>Étape suivante<select name="stage">{next.filter(item => item !== 'agreement').map(item => <option value={item} key={item}>{stageLabels[item]}</option>)}</select></label></Form>}
      {next.includes('agreement') && <Form action="stage" id={listing.id} label="Consigner l’accord">
        <input type="hidden" name="stage" value="agreement" /><Field label="Prix convenu (€)" name="agreed" type="number" value={moneyInput(plan.amount)} required />
      </Form>}
    </Panel>}
    <Panel title="Historique" description="Les réponses importées ou collées et les messages consignés restent dans PC Flip.">
      {enabled && <Form action="message" id={listing.id} label="Consigner le message">
        <label>Type de message<select name="kind"><option value="seller">Réponse du vendeur</option><option value="recorded">Mon message consigné</option></select></label>
        <label>Message<textarea name="text" rows={3} required maxLength={4000} placeholder="Collez le texte du vendeur ou un extrait de notification." /></label>
      </Form>}
      {!listing.messages.length && <p>Aucun échange consigné.</p>}
      <div className="stack">{[...listing.messages].reverse().map((message, index) => <article className="message" key={message.at + index}>
        <strong>{message.kind === 'draft' ? 'Brouillon' : message.kind === 'seller' ? 'Réponse du vendeur' : 'Message consigné manuellement'}</strong>
        <small> · {longDate(message.at)}</small>
        {message.kind === 'draft' && enabled ? <>
          <Form action="message" id={listing.id} label="Enregistrer la version modifiée" compact><input type="hidden" name="kind" value="draft" /><textarea aria-label="Modifier le brouillon" name="text" defaultValue={message.text} rows={4} required /></Form>
          <CopyDraft text={message.text} ceiling={assessment.ceiling} />
        </> : <p className="preserve">{message.text}</p>}
      </article>)}</div>
    </Panel>
  </div>;
}

export function Inbox({ workspace, listing, query }: { workspace: Workspace; listing?: Listing; query: Query }) {
  const q = typeof query.q === 'string' ? query.q : '';
  const status = typeof query.statut === 'string' ? query.statut : '';
  const purchased = new Set(workspace.parts.flatMap(p => p.listingId ? [p.listingId] : []));
  const rows = workspace.listings.filter(item => {
    const stage = purchased.has(item.id) ? 'purchased' : stageOf(item);
    const matches = !status || (status === 'relance' ? due(item) : stage === status);
    return (item.provider !== 'dealabs' || item.messages.length > 0) && matches && [item.title, item.negotiation?.seller, providerNames[item.provider]].join(' ').toLowerCase().includes(q.toLowerCase());
  }).sort((a, b) => Number(due(b)) - Number(due(a)) || Number(isClosed(stageOf(a))) - Number(isClosed(stageOf(b))) || touched(b).localeCompare(touched(a)));
  return <>
    <Heading title="Négociations" description="Répondez aux vendeurs, fixez votre prix et suivez les relances." />
    <div className="inbox">
      <Panel title="Conversations">
        <form action="/negociations" className="stack">
          <Field label="Rechercher un vendeur ou une annonce" name="q" type="search" value={q} />
          <label>Statut<select name="statut" defaultValue={status}><option value="">Tous</option><option value="relance">Relance à faire</option>{Object.entries(stageLabels).map(([v, s]) => <option value={v} key={v}>{s}</option>)}</select></label>
          <Button type="submit" variant="outline">Filtrer</Button>
        </form>
        {rows.length ? rows.map(item => <Link key={item.id} aria-current={item.id === listing?.id ? 'page' : undefined} className="thread" href={'/negociations/' + item.id}>
          <strong>{item.title}</strong><small>{providerNames[item.provider]} · {stageLabels[purchased.has(item.id) ? 'purchased' : stageOf(item)]} · {euro(item.ask)}</small>
          {touched(item) && <small>{longDate(touched(item))}{due(item) && ' · Relance à faire'}</small>}
          {recent(item) && <small className="line-clamp-1">{recent(item)?.text}</small>}
        </Link>) : <Empty title="Aucune conversation" text="Ouvrez une annonce pour préparer un message." href="/opportunites" label="Voir les opportunités" />}
      </Panel>
      {listing ? <Thread listing={withMarketComparables(listing, workspace.listings)} bought={purchased.has(listing.id)} /> :
        <Panel title="Sélectionnez une conversation"><Empty title="Vos messages et brouillons" text="Ouvrez une annonce pour reprendre les échanges." /></Panel>}
    </div>
  </>;
}
