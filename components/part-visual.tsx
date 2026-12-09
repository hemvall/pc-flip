import Image from 'next/image';
import { Box, CircuitBoard, Cpu, Fan, HardDrive, MemoryStick, Monitor, Zap } from 'lucide-react';
import type { Category } from '@/lib/domain';

const categories = {
  CPU: { icon: Cpu, tone: 'blue' }, GPU: { icon: CircuitBoard, tone: 'violet' },
  'Carte mère': { icon: CircuitBoard, tone: 'blue' }, RAM: { icon: MemoryStick, tone: 'violet' },
  Stockage: { icon: HardDrive, tone: 'ice' }, Alimentation: { icon: Zap, tone: 'amber' },
  Boîtier: { icon: Box, tone: 'blue' }, Refroidissement: { icon: Fan, tone: 'ice' },
  'PC complet': { icon: Monitor, tone: 'violet' },
} satisfies Record<Category, { icon: typeof Cpu; tone: string }>;

function safeImage(raw: string | undefined) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname;
    const allowed = host === 'static-pepper.dealabs.com' || host === 'img.leboncoin.fr' ||
      host.endsWith('.ebayimg.com') || host.endsWith('.fbcdn.net');
    return allowed && url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function PartVisual({ category, image }: { category: Category; image?: string }) {
  const { icon: Icon, tone } = categories[category];
  const src = safeImage(image);
  return <span className="part-visual" data-tone={tone} aria-hidden="true">
    <Icon size={28} strokeWidth={1.4} />
    {src && <Image src={src} width={150} height={150} alt="" unoptimized referrerPolicy="no-referrer" />}
  </span>;
}
