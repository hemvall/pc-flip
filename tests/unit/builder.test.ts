import { describe, expect, it } from 'vitest';
import { catalog, preview, recommend, starterIds } from '../../lib/builder';

const example = catalog.filter(part => starterIds.includes(part.id));

describe('builder preview', () => {
  it('deducts costs and fees and reports omitted parts', () => {
    const parts = example.filter(part => part.category !== 'GPU');
    const result = preview(parts, 1000);
    expect(result.missing).toEqual(['GPU']);
    expect(result.margin).toBe(result.value - result.cost - 1000);
    expect(result.issues).toEqual([]);
  });

  it('prefers GPUs that fit the case and reports unknown dimensions', () => {
    const compact = catalog.find(part => part.id === 'compact')!;
    const oversized = catalog.find(part => part.id === '4070')!;
    const custom = { ...oversized, specs: { ...oversized.specs, length: 0 } };
    expect(preview([compact, oversized], 0).issues).toContain('Longueur de la carte graphique');
    expect(preview([compact, custom], 0).unknown).toContain('Longueur de la carte graphique');
    expect(recommend('GPU', catalog, [compact])[0].id).toBe('6600');
  });
});
