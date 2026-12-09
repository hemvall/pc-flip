import type { ReactNode } from 'react';
import { Activity, Boxes, ChartNoAxesCombined, CircleDollarSign, Search, Wallet } from 'lucide-react';
import Link from 'next/link';
import { categories, euro, ledger, today, type Workspace } from '@/lib/domain';
import { Button } from './ui/button';

export const longDate = (date: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));

export function Heading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</div>;
}

export function Panel({ title, children, description, className }: { title: string; children: ReactNode; description?: string; className?: string }) {
  return <section className={className ? "panel " + className : "panel"}><div className="panel-heading"><h2>{title}</h2>{description && <p>{description}</p>}</div>{children}</section>;
}

export function Empty({ title, text, href, label }: { title: string; text: string; href?: string; label?: string }) {
  return <div className="empty"><div className="empty-icon"><Boxes size={22} /></div><h3>{title}</h3><p>{text}</p>{href && <Button asChild variant="outline"><Link href={href}>{label}</Link></Button>}</div>;
}

export function Field({ name, label, value, type = 'text', required, autoFocus, placeholder }: { name: string; label: string; value?: string | number; type?: string; required?: boolean; autoFocus?: boolean; placeholder?: string }) {
  return <label>{label}<input name={name} type={type} defaultValue={value} required={required} autoFocus={autoFocus} placeholder={placeholder} step={type === 'number' ? '0.01' : undefined} min={type === 'number' ? 0 : undefined} /></label>;
}

export function CategoryField({ value }: { value?: string }) {
  return <label>Catégorie<select name="category" aria-label="Catégorie" defaultValue={value ?? categories[0]}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>;
}

export function Overview({ workspace, analytics = false }: { workspace: Workspace; analytics?: boolean }) {
  const metrics = ledger(workspace);
  const recent = [...metrics.sales].sort((a, b) => b.sale.date.localeCompare(a.sale.date));
  const month = today().slice(0, 7);
  const end = new Date(month + '-01T00:00:00Z');
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 5 + index, 1));
    const key = date.toISOString().slice(0, 7);
    return { key, label: new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' }).format(date), value: recent.filter(b => b.sale.date.startsWith(key)).reduce((sum, b) => sum + b.profit, 0) };
  });
  const scale = Math.max(100, ...months.map(m => Math.abs(m.value)));
  return <>
    <Heading title={analytics ? 'Analyses' : 'Vue d’ensemble'} description={analytics ? 'Mesurez vos ventes, vos marges et la rotation de votre stock.' : 'Suivez vos achats, vos montages et vos ventes au même endroit.'}>{!analytics && <Button asChild><Link href="/bons-plans">Voir les bons plans</Link></Button>}</Heading>
    <div className="stats">
      {[
        { label: 'Capital immobilisé', value: euro(metrics.capital), description: 'Achats et frais des PC en cours', icon: Wallet },
        { label: 'Valeur du stock', value: euro(metrics.stock), description: 'Estimation des composants détenus', icon: Boxes },
        { label: 'Opportunités actives', value: metrics.active.length, description: 'Annonces en attente d’achat', icon: Activity },
        { label: 'Bénéfice réalisé', value: euro(metrics.realized), description: metrics.sales.length + ' vente(s) enregistrée(s)', icon: CircleDollarSign },
      ].map(({ label, value, description, icon: Icon }) =>
        <article className="stat" key={label}><span><Icon size={16} />{label}</span><strong>{value}</strong><small>{description}</small></article>)}
    </div>
    <div className="dashboard-grid">
      <Panel title="Résultat mensuel" description="Bénéfice réalisé · 6 derniers mois" className="performance-panel">
        <p className="performance-total">{euro(months.reduce((sum, item) => sum + item.value, 0))}</p>
        <div className="chart" aria-label="Bénéfice réalisé par mois">{months.map(m =>
          <div className="chart-column" key={m.key}><span>{euro(m.value)}</span><div className="bar-track"><div className={m.value < 0 ? 'bar negative' : 'bar'} style={{ height: Math.max(2, Math.abs(m.value) / scale * 100) + '%' }} /></div><small>{m.label}</small></div>)}</div>
      </Panel>
      <Panel title={analytics ? 'Rotation du stock' : 'Opportunités récentes'} description={analytics ? 'Délai moyen de l’achat du composant à la revente du PC' : 'Annonces à étudier'}>
        {analytics ? <div className="turnover"><ChartNoAxesCombined /><strong>{metrics.turnover === null ? '—' : metrics.turnover + ' j'}</strong></div> :
          metrics.active.length ? <div className="stack">{metrics.active.slice(0, 4).map(l => <Link className="mini-row" href={'/opportunites/' + l.id} key={l.id}><span>{l.title}</span><b>{euro(l.ask)}</b></Link>)}</div> :
            <div className="empty compact"><Search size={22} /><p>Aucune opportunité en attente.</p><Button asChild variant="outline"><Link href="/opportunites?import=1">Importer une annonce</Link></Button></div>}
      </Panel>
    </div>
    <Panel title="Ventes terminées">
      {recent.length ? <div className="table-scroll"><table><thead><tr><th>Configuration</th><th>Date</th><th>Prix de vente</th><th>Bénéfice net</th></tr></thead><tbody>{recent.map(b => <tr key={b.id}><td><Link href={'/configurations/' + b.id}>{b.name}</Link></td><td>{longDate(b.sale.date)}</td><td>{euro(b.sale.revenue)}</td><td>{euro(b.profit)}</td></tr>)}</tbody></table></div> : <Empty title="Aucune vente enregistrée" text="Les bénéfices apparaîtront après votre première vente." href="/configurations" label="Voir les configurations" />}
    </Panel>
    {analytics && <Panel title="Bénéfice réalisé par catégorie" description="Répartition au prorata du coût des composants de chaque PC vendu."><div className="stack">{categories.map(c => <div className="mini-row" key={c}><span>{c}</span><b>{euro(metrics.byCategory[c])}</b></div>)}</div></Panel>}
  </>;
}
