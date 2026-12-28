import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import './globals.css';
import './builder.css';
import './studio.css';

export const metadata: Metadata = { title: 'PC Flip', description: 'Gérez vos opportunités, composants et reventes de PC.' };

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.theme=localStorage.getItem('pcflip-theme')||'dark'}catch{}" }} /></head><body>{children}</body></html>;
}
