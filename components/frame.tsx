'use client';
import { useRef, useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link, { useLinkStatus } from 'next/link';
import {
  Ellipsis,
  X,
  Gavel,
  Activity,
  Boxes,
  ChartNoAxesCombined,
  Cpu,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';

import { motion, useReducedMotion } from 'motion/react';
import { Hardware, type Device } from './hardware';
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
  return (
    <Link href="/" className="brand">
      <span className="brand-mark">
        <Activity size={21} />
      </span>
      <span>
        PC<span className="brand-accent"> Flip</span>
      </span>
    </Link>
  );
}

export function Frame({
  children,
  email,
}: {
  children: ReactNode;
  email: string;
}) {
  const path = usePathname();
  const router = useRouter();

  const menu = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const primary = ['/', '/opportunites', '/encheres', '/inventaire'];
  useEffect(() => {
    menu.current?.close();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const transition = content.current?.animate(
        [
          { opacity: 0.72, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 180, easing: 'ease-out' },
      );
      return () => transition?.cancel();
    }
  }, [path]);
  const designs: Record<string, Device> = {
    '/bons-plans': 'monitor',
    '/opportunites': 'monitor',
    '/inventaire': 'gpu',
    '/configurations': 'tower',
    '/analyses': 'sales',
    '/parametres': 'tools',
    '/negociations': 'tools',
  };
  const active = nav.find((n) =>
    n.href === '/' ? path === '/' : path.startsWith(n.href),
  );
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (
        menu.current?.open ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)))
      )
        return;
      if (event.key === 'n') {
        event.preventDefault();
        router.push('/opportunites?import=1');
      }
      if (event.key === '/') {
        event.preventDefault();
        router.push('/opportunites?recherche=1');
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [router]);
  const marker = (id: string) => (
    <motion.i
      aria-hidden="true"
      className="route-marker"
      layoutId={reduced ? undefined : id}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    />
  );
  return (
    <div className="shell">
      <nav className="dock" aria-label="Navigation mobile">
        {primary.map((href, i) => {
          const { icon: Icon, name } = nav.find((n) => n.href === href)!;
          return (
            <Link
              key={href}
              href={href}
              aria-label={name}
              aria-current={active?.href === href ? 'page' : undefined}
            >
              {active?.href === href && marker('mobile')}
              <Icon size={20} />
              {['Accueil', 'Annonces', 'Enchères', 'Stock'][i]}
              <NavigationPending />
            </Link>
          );
        })}
        <button
          aria-haspopup="dialog"
          onClick={() => menu.current?.showModal()}
        >
          {active && !primary.includes(active.href) && marker('mobile')}
          <Ellipsis size={20} />
          Plus
        </button>
      </nav>
      <dialog ref={menu} className="more-routes" aria-label="Autres rubriques">
        <header>
          <strong>Explorer</strong>
          <button aria-label="Fermer" onClick={() => menu.current?.close()}>
            <X />
          </button>
        </header>
        {nav
          .filter((n) => !primary.includes(n.href))
          .map(({ name, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => menu.current?.close()}
              aria-current={active?.href === href ? 'page' : undefined}
            >
              <Icon size={20} />
              {name}
            </Link>
          ))}
        <form action={logout}>
          <button>
            <LogOut size={20} />
            Se déconnecter
          </button>
        </form>
      </dialog>
      <aside className="sidebar">
        <Brand />
        <p className="nav-caption">ESPACE DE TRAVAIL</p>
        <nav aria-label="Navigation principale">
          {nav.map(({ href, name, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              prefetch={
                ['/', '/bons-plans', '/opportunites', '/negociations'].includes(
                  href,
                )
                  ? true
                  : undefined
              }
              aria-current={active?.href === href ? 'page' : undefined}
            >
              {active?.href === href && marker('rail')}
              <Icon size={17} />
              <span>{name}</span>
              <NavigationPending />
            </Link>
          ))}
        </nav>
        <div className="account">
          <div className="avatar">{email.slice(0, 2).toUpperCase()}</div>
          <span title={email}>{email}</span>
          <form action={logout}>
            <button className="icon-btn" aria-label="Se déconnecter">
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span>{active?.name ?? 'Espace de travail'}</span>
          <div className="top-actions">
            <button
              className="icon-btn theme"
              aria-label="Changer le thème"
              onClick={() => {
                const theme =
                  document.documentElement.dataset.theme === 'light'
                    ? 'dark'
                    : 'light';
                document.documentElement.dataset.theme = theme;
                localStorage.setItem('pcflip-theme', theme);
              }}
            >
              <Moon size={18} className="moon" />
              <Sun size={18} className="sun" />
            </button>
            <Button asChild>
              <Link href="/opportunites?import=1">
                <Plus size={16} /> Importer une annonce
              </Link>
            </Button>
          </div>
        </header>
        <main
          ref={content}
          className={
            path === '/' || path === '/analyses'
              ? 'content dashboard-view'
              : 'content'
          }
        >
          {designs[path] && (
            <div className="route-visual">
              <Hardware kind={designs[path]} />
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
