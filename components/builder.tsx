'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { type FormEvent, useMemo, useState } from 'react';
import { ArrowUpRight, Box, CircuitBoard, Cpu, Fan, HardDrive, Layers3, MemoryStick, PlugZap, Plus, RotateCw, ScanLine, TriangleAlert, X } from 'lucide-react';
import { catalog, preview, recommend, slots, type BuilderDraft, type BuilderPart, type Slot } from '@/lib/builder';
import { euro } from '@/lib/domain';
import type { CameraView } from './builder-scene';
import { Form } from './form';

const Scene = dynamic(() => import('./builder-scene'), {
  ssr: false,
  loading: () => <div className="builder-scene-note" role="status">Ouverture de la vue 3D…</div>,
});
const slotIcons = [Box, ScanLine, Cpu, CircuitBoard, MemoryStick, HardDrive, PlugZap, Fan];
const views: [CameraView, string][] = [['studio', '3/4'], ['side', 'Côté'], ['front', 'Face'], ['top', 'Dessus']];
const accents = [['#a997ff', 'Violet'], ['#80bbff', 'Bleu'], ['#f69fb6', 'Rose'], ['#ebc98e', 'Ambre']] as const;

const cents = (value: string) => Math.round((Number(value) || 0) * 100);

export function PcBuilder({ stock, buildId, initialDraft, readOnly }: {
  stock: BuilderPart[]; buildId: string; initialDraft: BuilderDraft; readOnly: boolean;
}) {
  const [edits, setDraft] = useState<BuilderDraft>();
  const draft = edits ?? initialDraft;
  const [slot, setSlot] = useState<Slot>('GPU');
  const [query, setQuery] = useState('');
  function chooseSlot(category: Slot) {
    setSlot(category);
    setQuery('');
    setCustomOpen(false);
  }
  const [view, setView] = useState<CameraView>('studio');
  const [viewRevision, setViewRevision] = useState(0);
  const [accent, setAccent] = useState<string>(accents[0][0]);
  const [exploded, setExploded] = useState(false);
  const [glass, setGlass] = useState(false);
  const [spin, setSpin] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const custom = draft.custom;
  const pool = useMemo(() => {
    const own: BuilderPart[] = custom ? [{
      id: 'my-gpu', title: custom.title, category: 'GPU', cost: custom.cost, value: custom.value, fans: custom.fans,
      specs: { length: custom.length, watts: custom.watts, socket: '', ram: '', format: '', height: 0 },
    }] : [];
    return [...stock, ...catalog, ...own];
  }, [stock, custom]);
  const parts = useMemo(() => slots.flatMap(category => {
    const part = pool.find(p => p.category === category && draft.ids.includes(p.id));
    return part ? [part] : [];
  }), [pool, draft.ids]);
  const prices = draft.prices ?? {};
  const result = preview(parts.map(part => ({
    ...part,
    cost: prices[part.id]?.cost ? cents(prices[part.id].cost) : part.cost,
    value: prices[part.id]?.value ? cents(prices[part.id].value) : part.value,
  })), cents(draft.fees));
  const partialCost = parts.some(part => part.unpriced && !prices[part.id]?.cost);
  const partialValue = parts.some(part => part.unpriced && !prices[part.id]?.value);
  const installed = parts.find(p => p.category === slot);
  const search = query.trim().toLocaleLowerCase('fr');
  const options = recommend(slot, pool, parts).filter(part =>
    part.id === installed?.id || search.split(/\s+/).every(word => part.title.toLocaleLowerCase('fr').includes(word)),
  );
  const suggested = options.find(p => p.id !== installed?.id && p.id !== 'my-gpu' &&
    preview([...parts.filter(p => p.category !== slot), p], 0).issues.length <= result.issues.length);

  function equip(id?: string) {
    const ids = [...parts.filter(p => p.category !== slot).map(p => p.id), ...(id ? [id] : [])];
    setDraft({ ...draft, ids, prices: Object.fromEntries(Object.entries(prices).filter(([key]) => ids.includes(key))) });
  }

  function saveCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    if (!title) return;
    setDraft({
      ...draft, ids: [...parts.filter(p => p.category !== 'GPU').map(p => p.id), 'my-gpu'],
      prices: Object.fromEntries(Object.entries(prices).filter(([key]) => parts.some(part => part.id === key && part.category !== 'GPU'))),
      custom: { title, length: Number(form.get('length')), watts: Number(form.get('watts')),
        cost: cents(String(form.get('cost'))), value: cents(String(form.get('value'))), fans: Number(form.get('fans')) },
    });
    setCustomOpen(false);
  }

  return <div className="builder">
    <div className="builder-heading"><h2>Atelier PC 3D</h2>
      {!readOnly && <Form action="builderDraft" id={buildId} label="Enregistrer le montage" compact>
        <input type="hidden" name="draft" value={JSON.stringify(draft)} />
      </Form>}
    </div>

    <div className="builder-layout">
      <section className="builder-stage" aria-label="Aperçu du montage">
        {parts.length ? <Scene parts={parts} selected={slot} view={view} viewRevision={viewRevision} exploded={exploded} glass={glass} spin={spin} accent={accent} /> : <div className="builder-scene-note"><Box size={36} /><strong>Montage vide</strong><span>Choisis un composant pour commencer.</span></div>}
        <div className="builder-views" aria-label="Angles caméra">{views.map(([key, label]) => <button type="button" key={key} aria-pressed={view === key} onClick={() => { setView(key); setViewRevision(i => i + 1); setSpin(false); }}>{label}</button>)}</div>
        <div className="builder-stage-tools">
          <div className="builder-colors" aria-label="Couleur des ventilateurs">{accents.map(([color, label]) => <button type="button" key={color} title={label} aria-label={label} aria-pressed={accent === color} style={{ backgroundColor: color }} onClick={() => setAccent(color)} />)}</div>
          <div className="builder-modes">
            <button type="button" aria-pressed={glass} onClick={() => setGlass(!glass)}><Box size={16} /> Vitre</button>
            <button type="button" aria-pressed={exploded} onClick={() => setExploded(!exploded)}><Layers3 size={16} /> Éclaté</button>
            <button type="button" aria-pressed={spin} onClick={() => setSpin(!spin)}><RotateCw size={16} /> Rotation</button>
          </div>
        </div>
      </section>

      <section className="builder-parts" aria-label="Composants">
        <div className="builder-panel-heading"><h2>Composants</h2><small>{parts.length}/{slots.length}</small></div>
        <div className="builder-slots">{slots.map((category, i) => {
          const Icon = slotIcons[i];
          const part = parts.find(p => p.category === category);
          return <button type="button" key={category} aria-pressed={slot === category} onClick={() => chooseSlot(category)}>
            <Icon size={16} /><span><small>{category === 'GPU' ? 'Carte graphique' : category}</small><strong>{part?.title ?? (readOnly ? 'Vide' : 'Ajouter')}</strong></span>
          </button>;
        })}</div>
        {!readOnly && <div className="builder-picker">
          <div className="builder-panel-heading"><h3>{slot === 'GPU' ? 'Carte graphique' : slot}</h3>
            {installed && <button type="button" className="builder-quiet" onClick={() => equip()}>Retirer du montage</button>}
          </div>
          <label className="sr-only" htmlFor="builder-search">Rechercher un composant</label>
          <input id="builder-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher un composant…" />
          <label className="sr-only" htmlFor="builder-choice">Choisir un composant</label>
          <select id="builder-choice" value={installed?.id ?? ''} onChange={event => equip(event.target.value || undefined)}>
            <option value="">Aucun composant</option>
            {options.filter((p, index) => index < 35 || p.id === installed?.id).map(p =>
              <option key={p.id} value={p.id}>{p.title}{p.stock ? ' · Inventaire' : ''}</option>,
            )}
          </select>
          {options.length > 35 && <small className="builder-option-count">35 sur {options.length} références · Affine ta recherche</small>}
          {search && !options.some(p => p.id !== installed?.id) && <small className="builder-option-count">Aucune autre référence trouvée.</small>}
          {installed?.unpriced && <div className="builder-custom-grid builder-price-inputs">
            {([['cost', 'Coût de la pièce (€)'], ['value', 'Valeur de la pièce (€)']] as const).map(([field, label]) =>
              <label key={field}>{label}<input type="number" step=".01" min="0" max="99999"
                placeholder="Inconnu" value={prices[installed.id]?.[field] ?? ''} onChange={event => {
                  const value = event.target.value;
                  if (!/^\d{0,5}(\.\d{0,2})?$/.test(value)) return;
                  setDraft({ ...draft, prices: { ...prices, [installed.id]: {
                    ...(prices[installed.id] ?? { cost: '', value: '' }), [field]: value,
                  } } });
                }} /></label>,
            )}
          </div>}
          {suggested && !installed && <button type="button" className="builder-suggestion" onClick={() => equip(suggested.id)}><Plus size={15} /> Ajouter {suggested.title} <span>{!suggested.unpriced && euro(suggested.cost)}</span></button>}
          {slot === 'GPU' && <button type="button" className="builder-quiet builder-custom-toggle" aria-expanded={customOpen} onClick={() => setCustomOpen(!customOpen)}>
            {customOpen ? <X size={15} /> : <Plus size={15} />}{custom ? 'Modifier ma carte graphique' : 'Saisir ma carte graphique'}
          </button>}
          {slot === 'GPU' && customOpen && <form className="builder-custom" onSubmit={saveCustom}>
            <label>Modèle<input name="title" required maxLength={100} defaultValue={custom?.title} placeholder="Nom de la carte" /></label>
            <div className="builder-custom-grid">
              <label>Longueur (mm)<input name="length" type="number" min="1" max="600" defaultValue={custom?.length || undefined} placeholder="Si connue" /></label>
              <label>Puissance (W)<input name="watts" type="number" min="1" max="1200" defaultValue={custom?.watts || undefined} placeholder="Si connue" /></label>
              <label>Coût (€)<input name="cost" type="number" min="0" max="99999" step=".01" required defaultValue={custom ? custom.cost / 100 : undefined} /></label>
              <label>Valeur (€)<input name="value" type="number" min="0" max="99999" step=".01" required defaultValue={custom ? custom.value / 100 : undefined} /></label>
              <label>Ventilateurs<select name="fans" defaultValue={custom?.fans ?? 2}><option>1</option><option>2</option><option>3</option></select></label>
            </div>
            <button type="submit" className="builder-apply">Monter la carte</button>
          </form>}
        </div>}
      </section>
    </div>

    <div className="builder-bottom">
      <section className="builder-finance" aria-label="Estimation du montage">
        <div className="builder-panel-heading"><h2>Estimation</h2><small>Valeurs indicatives · somme des pièces</small></div>
        <div className="builder-metrics">
          <div><small>{partialCost ? 'Coût connu · partiel' : 'Coût des pièces'}</small><strong>{euro(result.cost)}</strong></div>
          <div><small>{partialValue ? 'Valeur connue · partielle' : 'Valeur théorique'}</small><strong>{euro(result.value)}</strong></div>
          <div><small>Marge théorique</small><strong>{partialCost || partialValue ? '—' : euro(result.margin)}</strong></div>
          <label>Frais (€)<input type="number" min="0" max="99999" step=".01" value={draft.fees} readOnly={readOnly} onChange={event => {
            const value = event.target.value;
            if (cents(value) >= 0 && cents(value) <= 9999900) setDraft({ ...draft, fees: value });
          }} /></label>
        </div>
      </section>
      <section className="builder-checks" aria-label="Compatibilité du montage">
        <div className="builder-panel-heading"><h2>Compatibilité</h2></div>
        <div aria-live="polite">
          {result.issues.map(issue => <p className="builder-warning" key={issue}><TriangleAlert size={15} />{issue}</p>)}
          {result.unknown.map(issue => <p key={issue}>{issue} à vérifier</p>)}
          {!result.issues.length && !result.unknown.length && <p>{result.missing.length ? 'Contrôles des pièces présentes OK' : 'Aucun conflit détecté'}</p>}
        </div>
        {!readOnly && result.missing.length > 0 && <div className="builder-missing">{result.missing.map(category => <button key={category} type="button" onClick={() => { chooseSlot(category); document.getElementById('builder-search')?.focus(); }}><Plus size={13} /> {category}</button>)}</div>}
        <Link href={{ pathname: '/opportunites', query: { categorie: slot, ...(search ? { q: query.trim() } : {}) } }} target="_blank" rel="noopener" className="text-link">Chercher des annonces <ArrowUpRight size={14} /></Link>
      </section>
    </div>
  </div>;
}
