import Link from 'next/link';
import { ArrowDownToLine, ArrowUpRight, Cpu, Radar as RadarIcon } from 'lucide-react';
import { euro, today, type Workspace } from '@/lib/domain';
import { sourceSearchLink } from '@/lib/marketplace-connectors';
import { buyTargets } from '@/lib/radar-catalog';
import { Form } from './form';
import { Button } from './ui/button';
import { Panel } from './view';

const date = (value: string) => new Date(value).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'medium', timeStyle: 'short' });

export function RadarPanel({ workspace }: { workspace: Workspace }) {
  const radar = workspace.radar;
  const promotions = workspace.listings.filter(listing => listing.source === 'promotion' && listing.disposition !== 'ignored' && listing.negotiation?.stage !== 'purchased' && Date.parse(listing.published) >= Date.parse(today()) - 7 * 86400000).slice(0, 6);
  const picks = new Map(radar?.report?.picks.map(pick => [pick.index, pick.tip]));
  const targets = buyTargets.map((target, index) => ({ target, tip: picks.get(index), index })).sort((a, b) => Number(Boolean(b.tip)) - Number(Boolean(a.tip)) || a.index - b.index);
  return <>
    <Panel title="Radar d’achat" description={radar?.checked ? 'Flux promotions relevé le ' + date(radar.checked) : 'Relève quotidienne des promotions matérielles et des sources connectées.'}>
      {radar?.error && <p className="error">Le flux promotions ne répond pas. Les dernières offres relevées restent disponibles.</p>}
      {radar?.report && <div className="radar-brief">
        <RadarIcon size={20} /><div><strong>Conseil de l’agent</strong>{radar.reportAt && <small> · {date(radar.reportAt)}</small>}<p>{radar.report.summary}</p></div>
      </div>}
      <div className="link-row">
        <Form action="refreshRadar" label="Actualiser le radar" compact />
        <Button asChild variant="outline"><a href="/api/exports/opportunites" download><ArrowDownToLine size={15} /> Export CSV</a></Button>
        {radar?.export && <small>Export automatique · {date(radar.export.at)}</small>}
      </div>
      {promotions.length > 0 ? <div className="radar-offers">{promotions.map(listing => <Link className="radar-offer" href={'/opportunites/' + listing.id} key={listing.id}>
        <div><small>Dealabs · promotion</small><strong>{listing.title}</strong></div><b>{euro(listing.ask)}</b><ArrowUpRight size={15} />
      </Link>)}</div> : <p>Aucune promotion dans les budgets du radar pour le moment.</p>}
    </Panel>
    <Panel title="Pièces à surveiller" description="Plafonds de départ pour chercher. Ajustez-les selon vos frais et votre prix de revente.">
      <div className="radar-targets">{targets.map(({ target, tip, index }) => <article className="radar-target" key={target.title}>
        <div className="radar-target-top"><span><Cpu size={15} />{target.group}</span><small>{euro(target.max)} max</small></div>
        <h3>{target.title}</h3>
        <p>{tip ?? target.why}</p>
        <small>{target.check}</small>
        <div className="link-row">
          <a className="text-link" href={sourceSearchLink('leboncoin', target.title, target.max)} target="_blank" rel="noreferrer">Voir sur Leboncoin <ArrowUpRight size={14} /></a>
          <Form action="followTarget" compact label="Suivre"><input type="hidden" name="target" value={index} /></Form>
        </div>
      </article>)}</div>
    </Panel>
  </>;
}
