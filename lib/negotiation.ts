import type { Category, Listing } from './domain';

export const stages = ['contact', 'contacted', 'waiting', 'negotiating', 'agreement', 'purchased', 'rejected', 'abandoned'] as const;
export type Stage = typeof stages[number];
export const stageLabels: Record<Stage, string> = {
  contact: 'À contacter', contacted: 'Contacté', waiting: 'En attente',
  negotiating: 'En négociation', agreement: 'Accord trouvé', purchased: 'Acheté',
  rejected: 'Refusé', abandoned: 'Abandonné',
};
export type Negotiation = { stage: Stage; updated: string; followUp?: string; agreed?: number; seller?: string; summary?: string; sellerUrl?: string };
const nextStages: Record<Stage, Stage[]> = {
  contact: ['contacted', 'negotiating', 'abandoned'], contacted: ['waiting', 'negotiating', 'rejected', 'abandoned'],
  waiting: ['negotiating', 'rejected', 'abandoned'], negotiating: ['waiting', 'agreement', 'rejected', 'abandoned'],
  agreement: ['negotiating', 'abandoned'], purchased: [], rejected: ['contact'], abandoned: ['contact'],
};

export function stageOf(listing: Listing): Stage {
  return listing.negotiation?.stage ?? (listing.messages.some(m => m.kind === 'seller') ? 'negotiating' : listing.messages.some(m => m.kind === 'recorded') ? 'waiting' : 'contact');
}
export const availableStages = (stage: Stage) => nextStages[stage];
export const isClosed = (stage: Stage) => ['purchased', 'rejected', 'abandoned'].includes(stage);
export function transition(listing: Listing, stage: Stage, at: string, agreed?: number) {
  const current = stageOf(listing);
  if (!availableStages(current).includes(stage)) return false;
  listing.negotiation = {
    ...listing.negotiation, stage, updated: at, agreed: stage === 'agreement' ? agreed : undefined,
    followUp: stage === 'waiting' || stage === 'contacted' || stage === 'negotiating' && current === 'agreement' ? addDays(at, 2) : undefined,
  };
  return true;
}

export function addDays(at: string, days: number) {
  return new Date(Date.parse(at) + days * 86_400_000).toISOString().slice(0, 10);
}

export function euroAmounts(text: string) {
  return [...text.matchAll(/(?<![\d.,])(\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d{1,8})(?:[.,](\d{1,2}))?\s*(?:€|euros?\b|eur\b)/gi)]
    .map(match => Number(match[1].replace(/[\s.]/g, '')) * 100 + Number((match[2] ?? '').padEnd(2, '0')));
}

export function allowsDraft(text: string, ceiling: number | null) {
  const prices = euroAmounts(text);
  if (!prices.length) return !/(?:€|\beuros?\b|\beur\b)/i.test(text);
  return ceiling !== null && prices.every(price => price <= ceiling);
}

export function replyPlan(listing: Listing, target: number, ceiling: number | null) {
  const latest = listing.messages.findLast(m => m.kind !== 'draft');
  const seller = latest?.kind === 'seller' ? latest : undefined;
  const prices = seller && !/\b(?:livraison|port|expédition|colis|acompte)\b/i.test(seller.text) ? [...new Set(euroAmounts(seller.text))] : [];
  const counter = prices.length === 1 ? prices[0] : null;
  const blocked = isClosed(stageOf(listing)) || stageOf(listing) === 'agreement';
  const refused = Boolean(seller && /\b(?:prix ferme|non négociable|déjà vendu|vendue?)\b/i.test(seller.text));
  if (blocked || refused && (!counter || ceiling === null || counter > ceiling)) {
    return { counter, amount: null, stop: true, reason: 'Terminer ou suspendre la négociation.' };
  }
  if (ceiling === null || ceiling <= 0) return { counter, amount: null, stop: false, reason: 'Vérifier le matériel et fixer un plafond avant de proposer un prix.' };
  const lastSent = listing.messages.findLast(m => m.kind === 'recorded');
  const previous = lastSent ? (euroAmounts(lastSent.text)[0] ?? target) : target;
  const step = Math.max(500, Math.ceil((ceiling - Math.min(previous, ceiling)) / 1000) * 500);
  const amount = Math.min(ceiling, listing.ask, counter ?? Infinity, counter !== null ? Math.max(target, previous + step) : target);
  return { counter, amount: amount > 0 ? amount : null, stop: false, reason: counter !== null ? 'Répondre au dernier prix indiqué par le vendeur.' : 'Vérifier le matériel et proposer le prix cible.' };
}

const verification: Partial<Record<Category, string>> = {
  GPU: 'Puis-je voir un test en charge et les températures ?', CPU: 'Puis-je voir une preuve de fonctionnement et l’état des contacts ?',
  RAM: 'Pouvez-vous confirmer la référence des barrettes et partager un résultat de test mémoire ?',
  'Carte mère': 'Les broches du socket sont-elles intactes ? Puis-je voir un démarrage ?',
  Stockage: 'Pouvez-vous partager l’état SMART du disque ?', Alimentation: 'Pouvez-vous confirmer la référence et les câbles inclus ?',
};
export function draftOpening(listing: Listing, stop: boolean) {
  if (stop) return 'Bonjour, merci pour votre retour. Je vais en rester là pour le moment. Bonne journée !';
  const question = verification[listing.category] ?? 'Serait-il possible de voir le composant fonctionner ?';
  return listing.messages.some(m => m.kind === 'seller')
    ? 'Bonjour, merci pour votre retour. ' + question
    : 'Bonjour, votre annonce m’intéresse. ' + question;
}
