import Link from 'next/link';
import { Gavel } from 'lucide-react';
import { euro, type Workspace } from '@/lib/domain';
import { decision, resale, percentage } from '@/lib/auction';

export function AuctionRadar({ workspace }: { workspace: Workspace }) {
  const entries = (workspace.auctions ?? [])
    .filter((l) => !l.confirmed && l.status === 'study')
    .map((l) => ({ l, ...decision(l, workspace.auctionFeed) }))
    .sort(
      (a, b) =>
        (b.score ?? -1) - (a.score ?? -1) ||
        a.issues.length - b.issues.length ||
        b.l.updated.localeCompare(a.l.updated),
    );
  return (
    <section className="panel feed-box">
      <h2>
        <Gavel size={18} /> Radar enchères · {entries.length}
      </h2>
      {entries.slice(0, 4).map(({ l, limit, issues, score }) => {
        const band = resale(l);
        return (
          <Link
            className="signal"
            key={l.url}
            href={'/encheres?lot=' + encodeURIComponent(l.id ?? l.created)}
          >
            <div>
              <strong>{l.title}</strong>
              <small>
                {l.received
                  ? 'Alerte du ' + l.received.slice(0, 10)
                  : 'Saisie personnelle'}{' '}
                · {l.city || 'Lieu inconnu'}
              </small>
            </div>
            <div>
              {score === null ? 'À vérifier' : 'Marge ' + percentage(score)}
              <small>
                {issues.slice(0, 2).join(' · ') ||
                  'Simulation sur ventes déclarées'}
              </small>
            </div>
            <div>
              Plafond{' '}
              {limit === null
                ? 'inconnu'
                : limit <= 0
                  ? 'aucune mise'
                  : euro(limit)}
              <small>Revente basse {band ? euro(band.low) : 'inconnue'}</small>
            </div>
          </Link>
        );
      })}
      <Link className="text-link" href="/encheres">
        Voir les lots et gérer les alertes ↗
      </Link>
    </section>
  );
}
