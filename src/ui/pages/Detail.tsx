import { useEffect, useState, type ComponentType as View } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Datasheet, ProjectSummary } from '../../domain/api';
import { typeDef } from '../../domain/catalog';
import { describe, headline, isWebUrl, listSpecs, type Component } from '../../domain/component';
import { BRIEFS } from '../../domain/theory';
import { SearchSites } from '../DatasheetForm';
import { drawingFor } from '../drawings';
import { formOf, hasModel, type Form } from '../form';
import { Icon } from '../icons';
import { Marking } from '../MarkingView';
import { markingOf } from '../marks';
import { Movements } from '../Movements';
import { usePanels } from '../panels';
import { Part } from '../Part';
import { fileSize, formatDate, PageHead, Quantity, StateBadge } from '../parts';
import { useApi, useStock } from '../store';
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

/** PDFs ligados à peça, link cadastrado e busca em outros sites. */
function Sheets({ item: c }: { item: Component }) {
  const panels = usePanels();
  const { data, error } = useApi<Datasheet[]>('/api/datasheets');
  const own = data?.filter((d) => d.components.includes(c.id)) ?? [];
  return (
    <section className="card">
      <h2><Icon name="book" />Datasheets</h2>
      {error && <p className="bad-text">{error}</p>}
      {own.length > 0 && (
        <ul className="list">
          {own.map((d) => (
            <li key={d.id}>
              {d.missing ? <span>{d.title} <span className="warn-text">(PDF ausente)</span></span> : <a href={`/api/datasheets/${d.id}/file`} target="_blank" rel="noopener">{d.title}</a>}
              <span className="muted nowrap">{fileSize(d.size)}</span>
            </li>
          ))}
        </ul>
      )}
      {isWebUrl(c.datasheetUrl) && <a href={c.datasheetUrl} target="_blank" rel="noopener noreferrer">Abrir o link cadastrado</a>}
      {data && !own.length && !c.datasheetUrl && <p className="muted">Nenhum PDF ligado a esta peça.</p>}
      {c.reference && <SearchSites query={c.reference} />}
      <button type="button" onClick={() => panels.open({ kind: 'datasheet', draft: { title: '', reference: c.reference, components: [c.id] } })}>Enviar PDF</button>
    </section>
  );
}

function UsedBy({ id }: { id: string }) {
  const projects = useApi<ProjectSummary[]>('/api/projects').data?.filter((p) => p.uses.includes(id)) ?? [];
  if (!projects.length) return null;
  return (
    <section className="card">
      <h2><Icon name="folder" />Projetos que usam esta peça</h2>
      <ul className="list">
        {projects.map((p) => <li key={p.id}><Link to={`/projetos/${p.id}`}>{p.title}</Link><span className="muted">{p.ready ? 'pronto para montar' : p.status}</span></li>)}
      </ul>
    </section>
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
        <Link className="button" to="/estoque">Ver os componentes</Link>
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
      <p className="crumb"><Link to="/estoque">Componentes</Link></p>
      <PageHead icon="chip" title={<>{def.label} {c.reference || main}</>} sub={headline(c).rest}>
        <button type="button" onClick={async () => { if (await panels.remove(c)) void navigate('/estoque'); }}><Icon name="trash" />Excluir</button>
        <Link className="button primary" to={`/estoque/${c.id}/editar`}><Icon name="pencil" />Editar</Link>
      </PageHead>
      <div className="panels">
        <section className="card">
          <Picture item={c} />
          <div className="row">
            <Quantity item={c} /> <span>unidades</span>
            <StateBadge item={c} />
          </div>
          <dl>{rows.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {c.notes && <p className="note">{c.notes}</p>}
        </section>
        <div className="stack loose">
          {(marking.bands || marking.lines.length > 0) && (
            <section className="card">
              <h2><Icon name="eye" />{marking.bands ? 'Código de cores' : 'Como reconhecer'}</h2>
              <Marking data={marking} />
            </section>
          )}
          {brief && (
            <section className="card">
              <h2><Icon name="cap" />Teoria</h2>
              <p>{rich(brief.summary)}</p>
              <Formulas items={[brief.formula]} />
              <Link className="button" to={`/teoria/${c.type}`}>Ver teoria e simulação</Link>
            </section>
          )}
          <Sheets item={c} />
          <UsedBy id={c.id} />
          <section className="card">
            <h2><Icon name="clock" />Histórico</h2>
            <Movements component={c.id} limit={100} />
          </section>
        </div>
      </div>
    </>
  );
}
