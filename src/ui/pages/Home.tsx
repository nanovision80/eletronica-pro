import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Datasheet, ProjectSummary } from '../../domain/api';
import { TYPES, typeDef } from '../../domain/catalog';
import { describe, headline, isLow } from '../../domain/component';
import { plural } from '../../domain/text';
import { Board, Icon, type IconName } from '../icons';
import { Movements } from '../Movements';
import { usePanels } from '../panels';
import { Part, TypePicture } from '../Part';
import { FileButton, formatDay, StateBadge, StatusBadge } from '../parts';
import { Start } from '../Start';
import { useApi, useStock } from '../store';

const number = new Intl.NumberFormat('pt-BR');
const RECENT = 3;

function Stat({ icon, tone, value, label, note, to }: { icon: IconName; tone: string; value: number | undefined; label: string; note?: string | false; to: string }) {
  return (
    <Link to={to} className={`stat ${tone}`}>
      <span className="disc"><Icon name={icon} /></span>
      <span className="text">
        <span className="value">{value === undefined ? '…' : number.format(value)}</span>
        <span className="label">{label}</span>
        {note && <span className="note">{note}</span>}
      </span>
    </Link>
  );
}

const Action = ({ icon, title, text }: { icon: IconName; title: string; text: string }) => (
  <>
    <Icon name={icon} />
    <span className="text"><strong>{title}</strong><span>{text}</span></span>
    <Icon name="chevron" />
  </>
);

function Section({ icon, title, to, children }: { icon: IconName; title: string; to?: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2><Icon name={icon} />{title}</h2>
        {to && <Link to={to}>Ver todos <Icon name="next" /></Link>}
      </div>
      {children}
    </section>
  );
}

function projectNote(p: ProjectSummary): string {
  if (p.tags.length || p.difficulty) return [p.difficulty, ...p.tags].filter(Boolean).join(', ');
  return p.materials.length ? plural(p.materials.length, 'material', 'materiais') : 'Sem lista de materiais';
}

export function Home() {
  const { items, lowLimit, userName } = useStock();
  const panels = usePanels();
  const projects = useApi<ProjectSummary[]>('/api/projects').data;
  const datasheets = useApi<Datasheet[]>('/api/datasheets').data;
  const ready = projects?.filter((p) => p.ready) ?? [];
  const lastProjects = [...(projects ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, RECENT);

  const s = useMemo(() => {
    const low = items.filter((c) => isLow(c, lowLimit)).sort((a, b) => a.quantity - b.quantity);
    const types = TYPES.map((t) => {
      const own = items.filter((c) => c.type === t.id);
      return { id: t.id, label: t.plural, n: own.length, low: own.filter((c) => isLow(c, lowLimit)).length, out: own.filter((c) => c.quantity === 0).length };
    }).filter((t) => t.n);
    const last = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, RECENT);
    return { low, types, last, units: items.reduce((n, c) => n + c.quantity, 0), out: items.filter((c) => c.quantity === 0).length };
  }, [items, lowLimit]);

  return (
    <>
      <section className="hero">
        <Board />
        <h1>{userName ? `Bem-vindo, ${userName}!` : 'Bem-vindo!'}</h1>
        <p>Gerencie seus componentes, projetos e documentação de eletrônica em um só lugar.</p>
      </section>

      <section className="quick" aria-label="Ações rápidas">
        <Link to="/estoque/novo" className="blue"><Action icon="chip" title="Cadastrar componente" text="Adicione um novo componente eletrônico" /></Link>
        <FileButton label="Importar projeto" accept=".md,.markdown,.txt,text/markdown" multiple className="green" onFiles={(files) => panels.open({ kind: 'projects', files })}>
          <Action icon="folder" title="Importar projeto" text="Traga um arquivo .md com a lista de materiais" />
        </FileButton>
        <button type="button" className="lilac" onClick={() => panels.open({ kind: 'datasheet', draft: { title: '', reference: '', components: [] } })}>
          <Action icon="book" title="Adicionar documentação" text="Envie o PDF de um datasheet" />
        </button>
        <button type="button" className="orange" onClick={() => panels.open({ kind: 'batch' })}>
          <Action icon="list" title="Cadastrar em lote" text="Cole uma lista inteira de peças" />
        </button>
      </section>

      <section className="stats" aria-label="Resumo">
        <Stat icon="chip" tone="blue" value={items.length} label={items.length === 1 ? 'componente' : 'componentes'} note={items.length > 0 && `${number.format(s.units)} ${s.units === 1 ? 'unidade' : 'unidades'}`} to="/estoque" />
        <Stat icon="folder" tone="green" value={projects?.length} label={projects?.length === 1 ? 'projeto' : 'projetos'} note={ready.length > 0 && plural(ready.length, 'pronto para montar', 'prontos para montar')} to="/projetos" />
        <Stat icon="book" tone="lilac" value={datasheets?.length} label={datasheets?.length === 1 ? 'documento' : 'documentos'} to="/datasheets" />
        <Stat icon="alert" tone="orange" value={s.low.length} label={s.low.length === 1 ? 'peça acabando' : 'peças acabando'} to="/estoque?disp=acabando" />
      </section>

      {items.length === 0 && <Start />}

      <div className="panels wide-left">
        <Section icon="folder" title="Projetos recentes" to="/projetos">
          {projects && !projects.length && <p className="muted">Nenhum projeto ainda. Importe um arquivo .md para comparar com o estoque.</p>}
          {lastProjects.length > 0 && (
            <ul className="recents">
              {lastProjects.map((p) => (
                <li key={p.id}>
                  <Link to={`/projetos/${p.id}`}>
                    <span className="thumb"><Icon name="folder" /></span>
                    <span className="what"><strong>{p.title}</strong><span>{projectNote(p)}</span></span>
                    <StatusBadge status={p.status} />
                    <span className="day"><Icon name="calendar" />{formatDay(p.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section icon="chip" title="Últimos componentes" to="/estoque">
          {!s.last.length && <p className="muted">As peças cadastradas aparecem aqui.</p>}
          {s.last.length > 0 && (
            <ul className="recents">
              {s.last.map((c) => {
                const { title, rest } = headline(c);
                return (
                  <li key={c.id}>
                    <Link to={`/estoque/${c.id}`}>
                      <span className="thumb"><Part item={c} /></span>
                      <span className="what"><strong>{title}</strong><span>{[typeDef(c.type).label, rest].filter(Boolean).join(', ')}</span></span>
                      <StateBadge item={c} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>

      {items.length > 0 && (
        <>
          <h2 className="group-title">Itens por tipo</h2>
          <section className="types" aria-label="Itens por tipo">
            {s.types.map((t) => (
              <Link key={t.id} to={`/estoque?tipo=${t.id}`} className="type">
                <TypePicture type={t.id} />
                <span className="label">
                  <span className="line"><strong>{t.label}</strong><span>{number.format(t.n)}</span></span>
                  <span className="state">
                    {[t.low && `${t.low} acabando`, t.out && plural(t.out, 'esgotado', 'esgotados')].filter(Boolean).join(', ')}
                  </span>
                </span>
              </Link>
            ))}
          </section>

          <div className="panels">
            <div className="stack loose">
              <Section icon="alert" title="Acabando">
                {s.low.length ? (
                  <ul className="list">
                    {s.low.slice(0, 8).map((c) => (
                      <li key={c.id}>
                        <Link to={`/estoque/${c.id}`}>{describe(c)}</Link>
                        <span className="mono">{c.quantity} un.</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="muted">Nenhuma peça no limite de aviso.</p>}
                {s.low.length > 8 && <Link to="/estoque?disp=acabando">Ver todas ({s.low.length})</Link>}
                {s.out > 0 && <Link to="/estoque?disp=esgotados">{plural(s.out, 'peça esgotada', 'peças esgotadas')}</Link>}
              </Section>
              <Section icon="check" title="Prontos para montar">
                {ready.length ? (
                  <ul className="list">
                    {ready.slice(0, 8).map((p) => (
                      <li key={p.id}><Link to={`/projetos/${p.id}`}>{p.title}</Link><span className="muted">{p.status}</span></li>
                    ))}
                  </ul>
                ) : <p className="muted">{projects?.length ? 'Nenhum projeto com todas as peças no estoque.' : 'Importe um projeto em .md para comparar com o estoque.'}</p>}
                <Link to={ready.length > 8 ? '/projetos?pronto=1' : '/projetos'}>{ready.length > 8 ? `Ver todos (${ready.length})` : 'Ver projetos'}</Link>
              </Section>
            </div>
            <Section icon="clock" title="Últimas movimentações">
              <Movements limit={8} />
            </Section>
          </div>
        </>
      )}
    </>
  );
}
