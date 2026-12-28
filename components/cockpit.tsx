import Link from 'next/link';
import { ArrowUpRight, ArrowRight, ScanLine } from 'lucide-react';
import { euro, ledger, type Workspace } from '@/lib/domain';
import { Hardware, type Device } from './hardware';

export function Cockpit({
  workspace,
  metrics,
}: {
  workspace: Workspace;
  metrics: ReturnType<typeof ledger>;
}) {
  const lots = workspace.auctions ?? [];
  const won = lots.filter((l) => !l.confirmed && l.status === 'won').length;
  const testing = workspace.parts.filter(
    (p) => !p.buildId && p.status !== 'stock',
  ).length;
  const cards: [Device, string, string, string | number, string][] = [
    ['gpu', 'Inventaire', '/inventaire', euro(metrics.stock), 'Valeur estimée'],
    [
      'tower',
      'Montages',
      '/configurations',
      metrics.builds.filter((b) => !b.sale).length,
      'En cours',
    ],
    [
      'monitor',
      'Opportunités',
      '/opportunites',
      metrics.active.length,
      'À étudier',
    ],
    [
      'auction',
      'Enchères',
      '/encheres',
      lots.filter((l) => !l.confirmed && l.status !== 'lost').length,
      'Lots suivis',
    ],
    [
      'sales',
      'Ventes',
      '/analyses',
      euro(metrics.realized),
      'Bénéfice réalisé',
    ],
  ];
  const [href, label] = won
    ? ['/encheres', 'Vérifier les gains (' + won + ')']
    : testing
      ? ['/inventaire', 'Contrôler les pièces (' + testing + ')']
      : metrics.active.length
        ? ['/opportunites', 'Étudier les annonces']
        : ['/bons-plans', 'Voir les bons plans'];
  return (
    <div className="cockpit">
      <header>
        <h1>Vue d’ensemble</h1>
        <Link className="next-step" href={href}>
          <ScanLine size={18} />
          {label}
          <ArrowRight size={17} />
        </Link>
      </header>
      <div className="device-grid">
        {cards.map(([kind, title, to, value, detail]) => (
          <Link
            key={kind}
            className={'device ' + kind}
            href={to}
            aria-label={'Ouvrir la section ' + title.toLowerCase()}
          >
            <span>
              {title}
              <ArrowUpRight size={16} />
            </span>
            <Hardware kind={kind} />
            <strong>{value}</strong>
            <small>{detail}</small>
          </Link>
        ))}
      </div>
      <div className="capital">
        <Hardware kind="tools" />
        <span>Capital immobilisé</span>
        <strong>{euro(metrics.capital)}</strong>
        <Link href="/configurations">
          Atelier <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
