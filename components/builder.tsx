'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { type FormEvent, useMemo, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowUpRight, Box, CircuitBoard, Cpu, Fan, HardDrive, Layers3, MemoryStick, PlugZap, Plus, RotateCw, ScanLine, TriangleAlert, X } from 'lucide-react';
import { z } from 'zod';
import { catalog, preview, recommend, slots, starterIds, type BuilderPart, type Slot } from '@/lib/builder';
import { euro } from '@/lib/domain';
import type { CameraView } from './builder-scene';

const Scene = dynamic(() => import('./builder-scene'), {
  ssr: false,
  loading: () => <div className="builder-scene-note" role="status">Ouverture de la vue 3D…</div>,
});
const slotIcons = [Box, ScanLine, Cpu, CircuitBoard, MemoryStick, HardDrive, PlugZap, Fan];
const views: [CameraView, string][] = [['studio', '3/4'], ['side', 'Côté'], ['front', 'Face'], ['top', 'Dessus']];
const accents = [['#a997ff', 'Violet'], ['#80bbff', 'Bleu'], ['#f69fb6', 'Rose'], ['#ebc98e', 'Ambre']] as const;

const draftSchema = z.object({
  ids: z.array(z.string()).max(slots.length),
  fees: z.string().max(12),
  custom: z.object({ title: z.string().max(100), length: z.number(), watts: z.number(), cost: z.number(), value: z.number(), fans: z.number() }).nullable(),
});
type Draft = z.infer<typeof draftSchema>;
const startingDraft: Draft = { ids: starterIds, fees: '0', custom: null };
const draftEvent = 'pcflip-builder-draft';

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(draftEvent, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(draftEvent, callback);
  };
}
const serverSnapshot = () => null;
const cents = (value: string) => Math.round((Number(value) || 0) * 100);

export function PcBuilder({ stock, draftKey }: { stock: BuilderPart[]; draftKey: string }) {
  const snapshot = useSyncExternalStore(subscribe, () => {
    try { return window.localStorage.getItem(draftKey); } catch { return null; }
  }, serverSnapshot);
  const stored = useMemo(() => {
    try {
      return snapshot ? draftSchema.parse(JSON.parse(snapshot)) : startingDraft;
    } catch {
      return startingDraft;
    }
  }, [snapshot]);
  const [temporaryDraft, setTemporaryDraft] = useState<Draft | null>(null);
  const draft = temporaryDraft ?? stored;
  const [slot, setSlot] = useState<Slot>('GPU');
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
  const result = preview(parts, cents(draft.fees));
  const options = recommend(slot, pool, parts);
  const installed = parts.find(p => p.category === slot);
  const suggested = options.find(p => p.id !== installed?.id && p.id !== 'my-gpu');

  function update(next: Draft) {
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(next));
      window.dispatchEvent(new Event(draftEvent));
    } catch {
      setTemporaryDraft(next);
    }
  }

  function equip(id?: string) {
    update({ ...draft, ids: [...parts.filter(p => p.category !== slot).map(p => p.id), ...(id ? [id] : [])] });
  }

  function saveCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    if (!title) return;
    update({
      ...draft, ids: [...parts.filter(p => p.category !== 'GPU').map(p => p.id), 'my-gpu'],
      custom: { title, length: Number(form.get('length')), watts: Number(form.get('watts')),
        cost: cents(String(form.get('cost'))), value: cents(String(form.get('value'))), fans: Number(form.get('fans')) },
    });
    setCustomOpen(false);
  }

  return <div className="builder">
    <Link href="/configurations" className="text-link back"><ArrowLeft size={16} /> Configurations</Link>
    <div className="builder-heading"><h1>Atelier PC</h1><button type="button" className="builder-quiet" onClick={() => update(startingDraft)}>Rétablir l’exemple</button></div>

    <div className="builder-layout">
      <section className="builder-stage" aria-label="Aperçu du montage">
        <Scene parts={parts} selected={slot} view={view} viewRevision={viewRevision} exploded={exploded} glass={glass} spin={spin} accent={accent} />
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
          return <button type="button" key={category} aria-pressed={slot === category} onClick={() => { setSlot(category); setCustomOpen(false); }}>
            <Icon size={16} /><span><small>{category === 'GPU' ? 'Carte graphique' : category}</small><strong>{part?.title ?? 'Ajouter'}</strong></span>
          </button>;
        })}</div>
        <div className="builder-picker">
          <div className="builder-panel-heading"><h3>{slot === 'GPU' ? 'Carte graphique' : slot}</h3>
            {installed && <button type="button" className="builder-quiet" onClick={() => equip()}>Retirer</button>}
          </div>
          <label className="sr-only" htmlFor="builder-choice">Choisir un composant</label>
          <select id="builder-choice" value={installed?.id ?? ''} onChange={event => equip(event.target.value || undefined)}>
            <option value="">Aucun composant</option>
            {options.map(p => <option key={p.id} value={p.id}>{p.title}{p.stock ? ' · Inventaire' : ''}</option>)}
          </select>
          {suggested && !installed && <button type="button" className="builder-suggestion" onClick={() => equip(suggested.id)}><Plus size={15} /> Ajouter {suggested.title} <span>{euro(suggested.cost)}</span></button>}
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
        </div>
      </section>
    </div>

    <div className="builder-bottom">
      <section className="builder-finance" aria-label="Estimation du montage">
        <div className="builder-panel-heading"><h2>Estimation</h2><small>Valeurs indicatives · somme des pièces</small></div>
        <div className="builder-metrics">
          <div><small>Coût des pièces</small><strong>{euro(result.cost)}</strong></div>
          <div><small>Valeur théorique</small><strong>{euro(result.value)}</strong></div>
          <div><small>Marge théorique</small><strong>{euro(result.margin)}</strong></div>
          <label>Frais (€)<input type="number" min="0" max="99999" step=".01" value={draft.fees} onChange={event => {
            const value = event.target.value;
            if (cents(value) >= 0 && cents(value) <= 9999900) update({ ...draft, fees: value });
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
        {result.missing.length > 0 && <div className="builder-missing">{result.missing.map(category => <button key={category} type="button" onClick={() => { setSlot(category); setCustomOpen(false); document.getElementById('builder-choice')?.focus(); }}><Plus size={13} /> {category}</button>)}</div>}
        <Link href="/opportunites" className="text-link">Chercher des pièces <ArrowUpRight size={14} /></Link>
      </section>
    </div>
  </div>;
}
