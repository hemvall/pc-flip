import { describe, expect, it } from 'vitest';
import { catalog, installedDraft, preview, recommend } from '../../lib/builder';

const exampleIds = ['air', '3060', '5600', 'b550', 'ddr4', 'ssd1', '650w', 'tower'];
const example = catalog.filter(part => exampleIds.includes(part.id));

describe('builder preview', () => {
  it('ships a deduplicated reference catalog across the eight slots without assigning market prices', () => {
    const references = catalog.filter(part => part.unpriced);
    expect(references).toHaveLength(455);
    expect(new Set(references.map(part => part.id)).size).toBe(references.length);
    expect(new Set(references.map(part => part.category)).size).toBe(8);
    expect(references.every(part => part.cost === 0 && part.value === 0)).toBe(true);
  });
  it('starts new PCs without preselected components', () => {
    expect(installedDraft([], 0)).toEqual({ ids: [], fees: '0.00', custom: null });
  });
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
