import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Box, Cpu } from 'lucide-react';
import { compatibility, euro, ledger, moneyInput, today, type Workspace } from '@/lib/domain';
import { installedDraft, stockForBuilder } from '@/lib/builder';
import { PcBuilder } from './builder';
import { Form } from './form';
import { CategoryField, Empty, Field, Heading, longDate, Panel } from './view';

const statusNames = { stock: 'Disponible', testing: 'À tester', repair: 'À réparer' };

export function Inventory({ workspace }: { workspace: Workspace }) {
  const sold = new Set(workspace.builds.filter(b => b.sale).map(b => b.id));
  const names = new Map(workspace.builds.map(b => [b.id, b.name]));
  return <>
    <Heading title="Inventaire" description="Suivez les achats, les tests et la disponibilité de vos composants." />
    <details className="panel"><summary>Ajouter un composant</summary>
      <Form action="part" label="Enregistrer le composant"><div className="fields">
        <Field label="Nom du composant" name="title" required /><CategoryField />
        <Field label="Prix payé (€)" name="cost" type="number" required /><Field label="Valeur estimée (€)" name="value" type="number" />
        <Field label="Date d’achat" name="date" type="date" value={today()} required /><Field label="Vendeur ou source" name="source" />
        <Field label="État" name="condition" />
      </div></Form>
    </details>
    <Panel title="Composants">
      {workspace.parts.length ? <div className="stack">{workspace.parts.map(part => <details className="part" key={part.id}>
        <summary><span className="summary-title"><Box size={17} />{part.title}</span><span>{part.category} · {part.buildId ? sold.has(part.buildId) ? 'Vendu' : names.get(part.buildId) : statusNames[part.status]} · {euro(part.cost)}</span></summary>
        <div className="part-body">
          <p>Acheté le {longDate(part.date)}{part.source && ' · ' + part.source}</p>
          {part.buildId && <Link className="text-link" href={'/configurations/' + part.buildId}>Ouvrir la configuration <ArrowUpRight size={14} /></Link>}
          {part.buildId && sold.has(part.buildId) ? <p>{part.condition} {part.tests} {part.warranty}</p> : <Form action="editPart" id={part.id} label="Enregistrer les modifications">
            <div className="fields">
              <Field label="Valeur estimée (€)" name="value" type="number" value={moneyInput(part.value)} required />
              <Field label="État" name="condition" value={part.condition} /><Field label="Garantie" name="warranty" value={part.warranty} />
              <label>Statut<select name="status" defaultValue={part.status}>{Object.entries(statusNames).map(([v, t]) => <option value={v} key={v}>{t}</option>)}</select></label>
              <Field label="Socket (séparez les sockets compatibles par des virgules)" name="socket" value={part.specs.socket} />
              <Field label="Génération RAM" name="ram" value={part.specs.ram} />
              <Field label="Format pris en charge" name="format" value={part.specs.format} />
              <Field label="Puissance (W)" name="watts" type="number" value={part.specs.watts || ''} />
              <Field label="Longueur GPU réelle ou maximale (mm)" name="length" type="number" value={part.specs.length || ''} />
              <Field label="Hauteur ventirad réelle ou maximale (mm)" name="height" type="number" value={part.specs.height || ''} />
              <label className="wide">Résultats de test<textarea rows={3} name="tests" defaultValue={part.tests} /></label>
            </div>
          </Form>}
        </div>
      </details>)}</div> : <Empty title="Inventaire vide" text="Ajoutez un composant manuellement ou enregistrez l’achat d’une annonce." href="/opportunites" label="Voir les opportunités" />}
    </Panel>
  </>;
}

export function Builds({ workspace }: { workspace: Workspace }) {
  const { builds } = ledger(workspace);
  return <>
    <Heading title="Configurations" description="Prévisualisez vos montages et suivez vos ventes." />
    <details className="panel"><summary>Créer une configuration</summary><Form action="build" label="Ouvrir l’atelier">
      <Field label="Nom du PC" name="name" required />
    </Form></details>
    <Panel title="Vos configurations">
      {builds.length ? <div className="table-scroll"><table><thead><tr><th>PC</th><th>Statut</th><th>Coût total</th><th>Bénéfice</th></tr></thead><tbody>
        {builds.map(b => <tr key={b.id}><td><Link href={'/configurations/' + b.id}><Cpu size={15} />{b.name}</Link></td><td>{b.sale ? 'Vendu' : 'En montage'} · {b.parts.length} composant(s)</td><td>{euro(b.cost)}</td><td>{euro(b.profit)} <small>{b.sale ? 'Réalisé' : 'Estimé'}</small></td></tr>)}
      </tbody></table></div> : <Empty title="Aucune configuration" text="Créez un PC pour ouvrir son atelier." />}
    </Panel>
  </>;
}

function BuildFields({ name = '', expenses = 0, estimate = 0 }: { name?: string; expenses?: number; estimate?: number }) {
  return <div className="fields">
    <Field label="Nom du PC" name="name" value={name} required />
    <Field label="Dépenses additionnelles (€)" name="expenses" value={moneyInput(expenses)} type="number" required />
    <Field label="Revente estimée (€)" name="estimate" value={moneyInput(estimate)} type="number" required />
  </div>;
}

export function BuildDetail({ workspace, id }: { workspace: Workspace; id: string }) {
  const build = ledger(workspace).builds.find(b => b.id === id)!;
  const available = workspace.parts.filter(p => !p.buildId && p.status === 'stock');
  const result = compatibility(build.parts);
  return <>
    <Link href="/configurations" className="text-link back"><ArrowLeft size={15} /> Configurations</Link>
    <Heading title={build.name} description={build.sale ? 'Vendu le ' + longDate(build.sale.date) : 'Montage en cours'} />
    <PcBuilder key={build.id} buildId={build.id} stock={stockForBuilder(workspace.parts, build.id)}
      initialDraft={build.builder ?? installedDraft(build.parts, build.expenses)} readOnly={Boolean(build.sale)} />
    <div className="stats">
      {[['Coût total', build.cost], ['Dépenses additionnelles', build.expenses], [build.sale ? 'Prix de vente' : 'Revente estimée', build.sale?.revenue ?? build.estimate], [build.sale ? 'Bénéfice réalisé' : 'Bénéfice estimé', build.profit]].map(([label, amount]) => <article className="stat" key={label}><span>{label}</span><strong>{euro(Number(amount))}</strong></article>)}
    </div>
    <div className="dashboard-grid">
      <Panel title="Composants installés">
        <div className="stack">{build.parts.map(p => <div className="mini-row" key={p.id}><div><strong>{p.title}</strong><small>{p.category} · {euro(p.cost)}</small></div>
          {!build.sale && <Form action="assign" id={id} compact label="Retirer"><input name="part" type="hidden" value={p.id} /></Form>}
        </div>)}</div>
        {!build.parts.length && <p>Aucun composant installé.</p>}
        {!build.sale && (available.length ? <Form action="assign" id={id} label="Ajouter à la configuration"><label>Composant disponible<select name="part" required>{available.map(p => <option key={p.id} value={p.id}>{p.title} · {p.category}</option>)}</select></label></Form> : <Link className="text-link" href="/inventaire">Voir l’inventaire <ArrowUpRight size={15} /></Link>)}
      </Panel>
      <Panel title="Compatibilité" description="Vérification selon les caractéristiques enregistrées.">
        {!result.issues.length && !result.unknown.length && <p>{build.parts.length > 1 ? 'Aucun conflit détecté parmi les contrôles applicables.' : 'Ajoutez des composants pour lancer les contrôles.'}</p>}
        {result.issues.map(issue => <p className="error" key={issue}>{issue} · Incompatibilité</p>)}
        {result.unknown.map(issue => <p className="muted" key={issue}>{issue} · Données manquantes</p>)}
      </Panel>
    </div>
    {!build.sale && <>
      <details className="panel"><summary>Modifier la configuration</summary><Form action="editBuild" id={id} label="Enregistrer les modifications"><BuildFields {...build} /></Form></details>
      <Panel title="Enregistrer la vente" description="Le bénéfice réalisé déduit le coût des composants, les dépenses additionnelles et les frais de vente.">
        <Form action="sale" id={id} label="Enregistrer la vente"><div className="fields">
          <Field label="Prix de vente (€)" name="revenue" type="number" required />
          <Field label="Frais de vente (€)" name="fees" type="number" value="0" required />
          <Field label="Date de vente" name="date" type="date" value={today()} required />
        </div></Form>
      </Panel>
    </>}
  </>;
}
