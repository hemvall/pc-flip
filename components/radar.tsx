import Link from 'next/link';
import { ArrowDownToLine, ArrowUpRight, ChevronDown, Plus, Radar as RadarIcon, RotateCw, Sparkles } from 'lucide-react';
import { euro, today, type Workspace } from '@/lib/domain';
import { sourceSearchLink } from '@/lib/marketplace-connectors';
import { buyTargets } from '@/lib/radar-catalog';
import { Form } from './form';
import { PartVisual } from './part-visual';
import { Button } from './ui/button';

const date = (value: string) => new Date(value).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'medium', timeStyle: 'short' });
const shortEuro = (amount: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount / 100);

export function RadarPanel({ workspace }: { workspace: Workspace }) {
  const radar = workspace.radar;
  const promotions = workspace.listings.filter(listing => listing.source === 'promotion' && listing.disposition !== 'ignored' &&
    listing.negotiation?.stage !== 'purchased' && Date.parse(listing.published) >= Date.parse(today()) - 7 * 86400000).slice(0, 6);
  const picks = new Map(radar?.report?.picks.map(pick => [pick.index, pick.tip]));
  const targets = buyTargets.map((target, index) => ({ target, tip: picks.get(index), index }))
    .sort((a, b) => Number(Boolean(b.tip)) - Number(Boolean(a.tip)) || a.index - b.index);
  return <>
    <section className="market-section radar-section">
      <div className="market-section-head">
        <div><h2><RadarIcon size={19} /> Radar d’achat</h2>{radar?.checked && <small className="market-meta">Mis à jour le {date(radar.checked)}</small>}</div>
        <div className="market-controls">
          <Form action="refreshRadar" label="Actualiser" icon={<RotateCw size={15} />} compact />
          <Button asChild variant="outline"><a href="/api/exports/opportunites" download><ArrowDownToLine size={15} /> CSV</a></Button>
        </div>
      </div>
      {radar?.error && <p className="error">Flux Dealabs temporairement indisponible.</p>}
      {promotions.length > 0 ? <div className="market-offers">{promotions.map(listing => <Link className="market-offer" href={'/opportunites/' + listing.id} key={listing.id}>
        <PartVisual category={listing.category} image={listing.image} />
        <div className="market-offer-copy"><small>Dealabs</small><strong>{listing.title}</strong><b>{euro(listing.ask)}</b></div>
        <ArrowUpRight className="market-arrow" size={16} />
      </Link>)}</div> : <p className="market-empty">Aucune promotion repérée.</p>}
      {radar?.report && <details className="market-disclosure radar-advice">
        <summary><Sparkles size={16} /> Conseil de l’agent <ChevronDown size={15} /></summary>
        <p>{radar.report.summary}</p>
      </details>}
    </section>
    <section className="market-section market-target-section">
      <div className="market-section-head"><h2>Pièces à surveiller</h2></div>
      <div className="market-targets">{targets.map(({ target, tip, index }) => {
        const followed = workspace.watches?.some(watch => watch.term === target.title && watch.provider === 'leboncoin');
        return <article className="market-target" key={target.title}>
          <div className="market-target-main">
            <PartVisual category={target.category} />
            <div className="market-target-name">
              <small>{target.group}</small>
              <a href={sourceSearchLink('leboncoin', target.title, target.max)} target="_blank" rel="noreferrer" title="Rechercher sur Leboncoin">{target.title} <ArrowUpRight size={12} /></a>
              <strong>{shortEuro(target.max)} <small>max.</small></strong>
            </div>
            {followed ? <small className="market-following">Suivie</small> :
              <Form action="followTarget" compact label={'Suivre ' + target.title} icon={<Plus size={16} />} iconOnly>
                <input type="hidden" name="target" value={index} />
              </Form>}
          </div>
          <details className="market-disclosure target-notes"><summary>Conseil <ChevronDown size={13} /></summary>
            <p>{tip ?? target.why}</p><small>{target.check}</small>
          </details>
        </article>;
      })}</div>
    </section>
  </>;
}
