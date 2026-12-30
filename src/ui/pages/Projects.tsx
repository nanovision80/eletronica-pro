import { lazy, Suspense } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import type { ProjectDetail, ProjectSummary } from '../../domain/api';
import { describe } from '../../domain/component';
import { normalize, plural, slug } from '../../domain/text';
import { projectText, STATUSES } from '../../projects/markdown';
import type { LineResult, LineStatus } from '../../projects/match';
import { send } from '../api';
import { Icon } from '../icons';
import { usePanels } from '../panels';
import { download, FileButton, formatDate, formatDay, PageHead, StatusBadge } from '../parts';
import { missing } from '../projectDialogs';
import { useApi, useStock } from '../store';

const ProjectText = lazy(() => import('../ProjectText'));

const LABEL: Record<LineStatus, string> = { tem: 'tem', parcial: 'parcial', falta: 'falta', confirmar: 'confirmar', ignorada: 'não controlar' };
const TONE: Record<LineStatus, string> = { tem: 'good', parcial: 'warn', falta: 'bad', confirmar: 'warn', ignorada: '' };
const ORDER: LineStatus[] = ['tem', 'parcial', 'confirmar', 'falta', 'ignorada'];

const COUNTED: Record<LineStatus, string> = { tem: 'no estoque', parcial: 'parcial', confirmar: 'a confirmar', falta: 'em falta', ignorada: 'sem controle' };
const summaryText = (counts: ProjectSummary['counts']) => ORDER.filter((s) => counts[s]).map((s) => `${counts[s]} ${COUNTED[s]}`).join(', ');

/** Uma casa por linha de materiais, como uma bandeja: cheia quando a peça está no estoque. */
function Tray({ counts }: { counts: ProjectSummary['counts'] }) {
  return <span className="tray" aria-hidden="true">{ORDER.flatMap((s) => Array.from({ length: Math.min(counts[s], 60) }, (_, i) => <i key={`${s}${i}`} className={s} />))}</span>;
}

function ImportButton() {
  const panels = usePanels();
  return <FileButton label="Importar .md" accept=".md,.markdown,.txt,text/markdown" multiple className="primary" onFiles={(files) => panels.open({ kind: 'projects', files })}><Icon name="upload" />Importar .md</FileButton>;
}

export function Projects() {
  const { data, error } = useApi<ProjectSummary[]>('/api/projects');
  const [params, setParams] = useSearchParams();
  const [query, status, ready] = [params.get('q') ?? '', params.get('sit') ?? '', params.get('pronto') === '1'];
  const set = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value);
      else p.delete(key);
      return p;
    }, { replace: true });

  const words = normalize(query).split(' ').filter(Boolean);
  const shown = (data ?? []).filter((p) => {
    const text = normalize([p.title, ...p.tags, ...p.materials].join(' '));
    return words.every((w) => text.includes(w)) && (!status || p.status === status) && (!ready || p.ready);
  });
  const statuses = [...new Set([...STATUSES, ...(data ?? []).map((p) => p.status).filter(Boolean)])];

  return (
    <>
      <PageHead icon="folder" title="Projetos" sub="Compare a lista de materiais com o que você tem e desconte as peças ao montar.">
        {data && data.length > 0 && <a className="button" href="/api/projects/export" download>Exportar todos</a>}
        <ImportButton />
      </PageHead>
      {error && <p className="bad-text">{error}</p>}
      {!data && !error && <p className="muted" aria-busy="true">Carregando…</p>}
      {data?.length === 0 && (
        <div className="empty">
          <h2>Traga um projeto em Markdown</h2>
          <p>Cada linha da lista de materiais é comparada com o estoque: você vê o que tem, o que falta e desconta as peças ao montar.</p>
          <p>O arquivo precisa de uma seção assim:</p>
          <pre className="sample">{'## Lista de materiais\n\n| Qtd | Componente | Observação |\n|---:|---|---|\n| 1 | CI NE555P DIP-8 | |\n| 2 | resistor 10k 1/4W | |'}</pre>
        </div>
      )}
      {data && data.length > 0 && (
        <>
          <div className="searchbar still wrap">
            <input type="search" value={query} onChange={(e) => set('q', e.target.value)} placeholder="Buscar por título, etiqueta ou material" aria-label="Buscar projetos" autoComplete="off" />
            <select value={status} onChange={(e) => set('sit', e.target.value)} aria-label="Situação">
              <option value="">Todas as situações</option>
              {statuses.map((s) => <option key={s}>{s}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={ready} onChange={(e) => set('pronto', e.target.checked ? '1' : '')} /> Prontos para montar</label>
          </div>
          <p className="results" role="status">{plural(shown.length, 'projeto', 'projetos')}</p>
          <div className="projects">
            {shown.map((p) => (
              <Link key={p.id} to={`/projetos/${p.id}`} className="card project">
                <span className="project-top"><span className="thumb"><Icon name="folder" /></span><StatusBadge status={p.status} /></span>
                <strong>{p.title}</strong>
                {(p.difficulty || p.tags.length > 0) && <span className="muted">{[p.difficulty, ...p.tags].filter(Boolean).join(', ')}</span>}
                {p.materials.length > 0 && <Tray counts={p.counts} />}
                <span>{p.ready ? <span className="ready">Pronto para montar</span> : summaryText(p.counts) || <span className="muted">Sem lista de materiais</span>}</span>
                <span className="day"><Icon name="calendar" />{formatDay(p.updatedAt)}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Line({ project, line: l }: { project: string; line: LineResult }) {
  const stock = useStock();
  const panels = usePanels();
  const part = (id: string) => {
    const c = stock.items.find((x) => x.id === id);
    return c ? <><Link to={`/estoque/${id}`}>{describe(c)}</Link> <span className="muted">(tem {c.quantity})</span></> : 'peça excluída';
  };
  const found = l.picks.reduce((n, p) => n + p.amount, 0);
  const options = l.status === 'confirmar' || l.status === 'parcial' ? l.options.filter((o) => (stock.items.find((c) => c.id === o.id)?.quantity ?? 0) > 0).slice(0, 3) : [];
  const accept = (id: string) => stock.task(() => send('PUT', `/api/projects/${project}/choice`, { line: l.key, choice: [...l.serves, id] }));
  return (
    <li>
      <div className="line-main">
        <span className={`badge ${TONE[l.status]}`}>{LABEL[l.status]}</span>
        <span className="line-text"><span className="mono">{l.quantityText || '?'}</span> {l.text}{l.note && <span className="muted"> ({l.note})</span>}</span>
        <button type="button" className="link" aria-label={`Escolher peças para ${l.text}`} onClick={() => panels.open({ kind: 'choose', project, line: l })}>{l.serves.length || l.manual ? 'Trocar' : 'Escolher'}</button>
      </div>
      <div className="line-detail">
        {l.picks.map((p) => <span key={p.id}>Usa {p.amount} de {part(p.id)}</span>)}
        {(l.status === 'parcial' || l.status === 'falta') && (
          <span className="bad-text">{found || l.serves.length ? `${missing(l)}.` : 'Nenhuma peça do estoque serve.'}</span>
        )}
        {l.status === 'falta' && l.serves.map((id) => <span key={id}>Cadastrada: {part(id)}</span>)}
        {l.problems.map((p) => <span key={p} className="warn-text">{p}</span>)}
        {l.quantity === null && l.status !== 'ignorada' && <span className="muted">Corrija no arquivo e importe de novo, ou marque como “não controlar”.</span>}
        {l.quantity !== null && options.map((o) => (
          <span key={o.id} className="row">
            <span>Serve? {part(o.id)}{o.reasons.length > 0 && <span className="warn-text"> {o.reasons.join('; ')}</span>}</span>
            <button type="button" className="chip" onClick={() => void accept(o.id)}>Usar esta</button>
          </span>
        ))}
        {l.unread && <span className="muted">Não comparado: “{l.unread}”.</span>}
      </div>
    </li>
  );
}

export function ProjectPage() {
  const { id } = useParams();
  const { data: p, error } = useApi<ProjectDetail>(`/api/projects/${id}`);
  const stock = useStock();
  const panels = usePanels();
  const navigate = useNavigate();
  if (!p || p.id !== id) {
    return error ? (
      <div className="empty">
        <h1>Projeto não encontrado</h1>
        <p>{error}</p>
        <Link className="button" to="/projetos">Ver projetos</Link>
      </div>
    ) : <p className="muted" aria-busy="true">Carregando…</p>;
  }
  const remove = async () => {
    // Sai da tela antes: ela tentaria recarregar um projeto que não existe mais.
    void navigate('/projetos');
    if (!(await stock.task(() => send('DELETE', `/api/projects/${p.id}`)))) return;
    panels.notify(`Projeto ${p.title} excluído.`, () => stock.task(() => send('POST', `/api/projects/${p.id}/restore`)));
  };
  const undo = (build: number, units: number) => {
    if (window.confirm(`Devolver ao estoque as peças desta montagem de ${plural(units, 'unidade', 'unidades')}?`)) void stock.task(() => send('POST', `/api/builds/${build}/undo`));
  };
  const failed = Object.values(p.images).filter((i) => 'error' in i).length;
  const text = projectText(p.markdown);

  return (
    <>
      <p className="crumb"><Link to="/projetos">Projetos</Link></p>
      <PageHead icon="folder" title={p.title} sub={[p.difficulty, ...p.tags].filter(Boolean).join(', ')}>
        <button type="button" onClick={() => void remove()}><Icon name="trash" />Excluir</button>
        <button type="button" onClick={() => download(`${slug(p.title) || 'projeto'}.md`, p.markdown, 'text/markdown')}><Icon name="download" />Exportar .md</button>
        <button type="button" className="primary" disabled={!p.hasMaterials} onClick={() => panels.open({ kind: 'build', project: p })}>Montar</button>
      </PageHead>
      <div className="panels wide-left">
        <section className="card">
          <h2><Icon name="list" />Lista de materiais</h2>
          {p.hasMaterials ? (
            <>
              <p>{p.ready ? <span className="ready">Pronto para montar</span> : summaryText(p.counts)}</p>
              <ul className="lines">{p.lines.map((l) => <Line key={l.key} project={p.id} line={l} />)}</ul>
            </>
          ) : (
            <p className="warn-text">Este arquivo está fora do modelo: não há uma seção “Lista de materiais” com as colunas Qtd e Componente para comparar com o estoque.</p>
          )}
        </section>
        <div className="stack loose">
          <section className="card">
            <h2><Icon name="info" />Informações do projeto</h2>
            <label className="stack">
              <span>Situação</span>
              <select value={p.status} onChange={(e) => void stock.task(() => send('PUT', `/api/projects/${p.id}/status`, { status: e.target.value, version: p.version }))}>
                {!STATUSES.includes(p.status) && <option value={p.status} disabled>{p.status || 'não informada'}</option>}
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <dl>
              {p.difficulty && <div><dt>Dificuldade</dt><dd>{p.difficulty}</dd></div>}
              {p.tags.length > 0 && <div><dt>Etiquetas</dt><dd>{p.tags.join(', ')}</dd></div>}
              <div><dt>Importado em</dt><dd>{formatDate(p.createdAt)}</dd></div>
              <div><dt>Alterado em</dt><dd>{formatDate(p.updatedAt)}</dd></div>
            </dl>
          </section>
          <section className="card">
            <h2><Icon name="check" />Montagens</h2>
            {p.builds.length ? (
              <ul className="list">
                {p.builds.map((b) => (
                  <li key={b.id}>
                    <span>{plural(b.units, 'unidade', 'unidades')} <span className="muted">em {formatDate(b.at)}{b.undoneAt && `, desfeita em ${formatDate(b.undoneAt)}`}</span></span>
                    {!b.undoneAt && <button type="button" className="link" onClick={() => undo(b.id, b.units)}>Desfazer</button>}
                  </li>
                ))}
              </ul>
            ) : <p className="muted">Nenhuma montagem ainda.</p>}
          </section>
        </div>
      </div>
      {text && (
        <section className="card text">
          <h2><Icon name="file" />Documentação do projeto</h2>
          {failed > 0 && (
            <div className="notice warn">
              <p>{plural(failed, 'imagem não foi copiada', 'imagens não foram copiadas')} para cá.</p>
              <button type="button" onClick={() => void stock.task(() => send('POST', `/api/projects/${p.id}/images`))}>Tentar de novo</button>
            </div>
          )}
          <Suspense fallback={<p className="muted" aria-busy="true">Carregando…</p>}><ProjectText markdown={p.markdown} images={p.images} /></Suspense>
        </section>
      )}
    </>
  );
}
