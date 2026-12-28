'use client';
import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link, { useLinkStatus } from 'next/link';
import { Gavel, Activity, Boxes, ChartNoAxesCombined, Cpu, LayoutGrid, LogOut, MessageSquare, Moon, Plus, Search, Settings, Sun } from 'lucide-react';

import { logout } from '@/app/actions';
import { Button } from './ui/button';

const nav = [
  { href: '/', name: 'Vue d’ensemble', icon: LayoutGrid },
  { href: '/bons-plans', name: 'Bons plans', icon: Activity },
  { href: '/encheres', name: 'Enchères', icon: Gavel },
  { href: '/opportunites', name: 'Opportunités', icon: Search },
  { href: '/negociations', name: 'Négociations', icon: MessageSquare },
  { href: '/inventaire', name: 'Inventaire', icon: Boxes },
  { href: '/configurations', name: 'Configurations', icon: Cpu },
  { href: '/analyses', name: 'Analyses', icon: ChartNoAxesCombined },
  { href: '/parametres', name: 'Paramètres', icon: Settings },
];

function NavigationPending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-progress" aria-hidden="true" /> : null;
}

export function Brand() {
  return <Link href="/" className="brand"><span className="brand-mark"><Activity size={21} /></span><span>PC<span className="brand-accent"> Flip</span></span></Link>;
}

export function Frame({ children, email }: { children: ReactNode; email: string }) {
  const path = usePathname();
  const router = useRouter();

  const active = nav.find(n => n.href === '/' ? path === '/' : path.startsWith(n.href));
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLElement && (event.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName))) return;
      if (event.key === 'n') { event.preventDefault(); router.push('/opportunites?import=1'); }
      if (event.key === '/') { event.preventDefault(); router.push('/opportunites?recherche=1'); }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [router]);
  return <div className="shell">
    <aside className="sidebar">
      <Brand />
      <p className="nav-caption">ESPACE DE TRAVAIL</p>
      <nav aria-label="Navigation principale">{nav.map(({ href, name, icon: Icon }) =>
        <Link key={href} href={href} prefetch={['/', '/bons-plans', '/opportunites', '/negociations'].includes(href) ? true : undefined}
          aria-current={active?.href === href ? 'page' : undefined}><Icon size={17} /><span>{name}</span><NavigationPending /></Link>)}</nav>
      <div className="account"><div className="avatar">{email.slice(0, 2).toUpperCase()}</div><span title={email}>{email}</span>
        <form action={logout}><button className="icon-btn" aria-label="Se déconnecter"><LogOut size={15} /></button></form>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><span>{active?.name ?? 'Espace de travail'}</span><div className="top-actions">
        <button className="icon-btn theme" aria-label="Changer le thème" onClick={() => {
          const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
          document.documentElement.dataset.theme = theme;
          localStorage.setItem('pcflip-theme', theme);
        }}><Moon size={18} className="moon" /><Sun size={18} className="sun" /></button>
        <Button asChild><Link href="/opportunites?import=1"><Plus size={16} /> Importer une annonce</Link></Button>
      </div></header>
      <main className={path === "/" || path === "/analyses" ? "content dashboard-view" : "content"}>{children}</main>
    </div>
  </div>;
}
