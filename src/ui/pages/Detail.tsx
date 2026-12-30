import { useEffect, useState, type ComponentType as View } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { typeDef } from '../../domain/catalog';
import { describe, isLow, isWebUrl, listSpecs, type Component } from '../../domain/component';
import { BRIEFS } from '../../domain/theory';
import { drawingFor } from '../drawings';
import { formOf, hasModel, type Form } from '../form';
import { Marking } from '../MarkingView';
import { markingOf } from '../marks';
import { Movements } from '../Movements';
import { usePanels } from '../panels';
import { Part } from '../Part';
import { formatDate, Quantity } from '../parts';
import { useStock } from '../store';
import { Formulas, rich } from '../theory/markup';

type Model = View<{ form: Form; label: string; onFail: () => void }>;

/** Peça avulsa em 3D; placas e módulos, ou navegador sem WebGL, ficam com o desenho. */
function Picture({ item }: { item: Component }) {
  const form = formOf(item);
  const solid = !drawingFor(item) && hasModel(form);
  const [Model3D, setModel] = useState<Model | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!solid) return;
    let live = true;
    import('../three/Model3D').then((m) => live && setModel(() => m.default), () => live && setFailed(true));
    return () => { live = false; };
  }, [solid]);
  if (!solid || failed) return <Part item={item} />;
  return (
    <figure className="figure">
      <div className="stage3d">{Model3D ? <Model3D form={form} label={describe(item)} onFail={() => setFailed(true)} /> : <Part item={item} />}</div>
      <figcaption>{item.package ? 'Ilustração genérica em 3D. Arraste para girar.' : 'Ilustração típica em 3D: o encapsulamento não está cadastrado. Arraste para girar.'}</figcaption>
    </figure>
  );
}

export function Detail() {
  const { id } = useParams();
  const { items, lowLimit } = useStock();
  const panels = usePanels();
  const navigate = useNavigate();
  const c = items.find((x) => x.id === id);
  if (!c) {
    return (
      <div className="empty">
        <h1>Componente não encontrado</h1>
        <p>Ele pode ter sido excluído ou juntado a outro item igual.</p>
        <Link className="button" to="/estoque">Ver o estoque</Link>
      </div>
    );
  }
  const def = typeDef(c.type);
  const marking = markingOf(c, formOf(c));
  const brief = BRIEFS[c.type];
  const specs = listSpecs(c);
  const main = specs.find((s) => s.key === def.primary)?.text;
  const rows: [string, string][] = [
    ...specs.map((s): [string, string] => [s.label, s.text]),
    ...c.extras.map((e): [string, string] => [e.name, e.value]),
    ...(c.package ? [['Encapsulamento', c.package] as [string, string]] : []),
    ['Limite de aviso', c.lowLimit === null ? `${lowLimit} (geral)` : String(c.lowLimit)],
    ['Cadastrado em', formatDate(c.createdAt)],
    ['Alterado em', formatDate(c.updatedAt)],
  ];
  return (
    <>
      <p className="crumb"><Link to="/estoque">Estoque</Link></p>
      <div className="page-head">
        <h1>{def.label} <span className="mono">{c.reference || main}</span></h1>
        <div className="actions">
          <button type="button" onClick={async () => { if (await panels.remove(c)) void navigate('/estoque'); }}>Excluir</button>
          <button type="button" className="primary" onClick={() => panels.open({ kind: 'edit', item: c })}>Editar</button>
        </div>
      </div>
      <div className="panels">
        <section className="card">
          <Picture item={c} />
          <div className="row">
            <Quantity item={c} /> <span>unidades</span>
            {c.quantity === 0 ? <span className="badge bad">esgotado</span> : isLow(c, lowLimit) && <span className="badge warn">acabando</span>}
          </div>
          <dl>{rows.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {isWebUrl(c.datasheetUrl) && <a href={c.datasheetUrl} target="_blank" rel="noopener noreferrer">Abrir datasheet</a>}
          {c.notes && <p className="note">{c.notes}</p>}
        </section>
        <div className="stack loose">
          {(marking.bands || marking.lines.length > 0) && (
            <section className="card">
              <h2>{marking.bands ? 'Código de cores' : 'Como reconhecer'}</h2>
              <Marking data={marking} />
            </section>
          )}
          {brief && (
            <section className="card">
              <h2>Teoria</h2>
              <p>{rich(brief.summary)}</p>
              <Formulas items={[brief.formula]} />
              <Link className="button" to={`/teoria/${c.type}`}>Ver teoria e simulação</Link>
            </section>
          )}
          <section className="card">
            <h2>Histórico</h2>
            <Movements component={c.id} limit={100} />
          </section>
        </div>
      </div>
    </>
  );
}
