'use client';
import { Button } from '@/components/ui/button';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="panel"><h1>Impossible de charger cette page</h1><p>Vérifiez votre connexion, puis réessayez.</p><Button onClick={reset}>Réessayer</Button></section>;
}
