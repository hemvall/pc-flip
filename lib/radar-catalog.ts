import type { Category } from './domain';

export const buyTargets = [
  { title: 'Ryzen 5 5600', category: 'CPU', group: 'AM4', max: 7000, why: 'Complète une configuration AM4 économique avec une carte mère déjà en stock.', check: 'Vérifier les broches et la version du BIOS.' },
  { title: 'Ryzen 5 7500F', category: 'CPU', group: 'AM5', max: 11500, why: 'Bon point de départ pour une tour AM5 évolutive.', check: 'Chiffrer carte mère, DDR5 et ventirad avant l’achat.' },
  { title: 'RTX 3060 12 Go', category: 'GPU', group: '1080p', max: 14500, why: 'Une piste pour des montages 1080p qui profitent de 12 Go de VRAM.', check: 'Distinguer la version 8 Go et demander un test en charge.' },
  { title: 'RX 6600 8 Go', category: 'GPU', group: '1080p', max: 11500, why: 'Laisse du budget pour le reste d’un PC gaming d’entrée de gamme.', check: 'Vérifier températures, sorties vidéo et état des ventilateurs.' },
  { title: '32 Go DDR4', category: 'RAM', group: 'Mémoire', max: 4500, why: 'Permet de valoriser un montage DDR4 avec un kit double canal.', check: 'Privilégier un kit appairé et vérifier XMP ou EXPO selon la plateforme.' },
  { title: 'SSD NVMe 1 To', category: 'Stockage', group: 'Stockage', max: 5500, why: 'Utile pour compléter plusieurs gammes de PC sans immobiliser trop de capital.', check: 'Pour l’occasion, vérifier les données SMART et les écritures cumulées.' },
] as const satisfies readonly { title: string; category: Category; group: string; max: number; why: string; check: string }[];

export const promotionBudgets: Partial<Record<Category, number>> = {
  CPU: 16000, GPU: 28000, RAM: 10000, Stockage: 11000, Alimentation: 9000,
  'Carte mère': 13500, 'Boîtier': 7000, Refroidissement: 4500,
};
