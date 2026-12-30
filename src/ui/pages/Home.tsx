import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { BackupInfo, ProjectSummary } from '../../domain/api';
import { TYPES } from '../../domain/catalog';
import { describe, isLow } from '../../domain/component';
import { plural } from '../../domain/text';
import { Movements } from '../Movements';
import { usePanels } from '../panels';
import { TypePicture } from '../Part';
import { Start } from '../Start';
import { useApi, useStock } from '../store';

const number = new Intl.NumberFormat('pt-BR');
const MONTH = 30 * 864e5;

function Stat({ label, value, to, tone = '' }: { label: string; value: number; to: string; tone?: string }) {
  return (
    <Link to={to} className={`stat ${value ? tone : ''}`}>
      <span className="value">{number.format(value)}</span>
      <span className="label">{label}</span>
    </Link>
  );
}

export function Home() {
  const { items, lowLimit } = useStock();
  const panels = usePanels();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const backup = useApi<BackupInfo>('/api/backup').data;
  const projects = useApi<ProjectSummary[]>('/api/projects').data;
  const ready = projects?.filter((p) => p.ready) ?? [];

  const s = useMemo(() => {
    const low = items.filter((c) => isLow(c, lowLimit)).sort((a, b) => a.quantity - b.quantity);
    const types = TYPES.map((t) => {
      const own = items.filter((c) => c.type === t.id);
      return { id: t.id, label: t.plural, n: own.length, low: own.filter((c) => isLow(c, lowLimit)).length, out: own.filter((c) => c.quantity === 0).length };
    }).filter((t) => t.n);
    return { low, types, units: items.reduce((n, c) => n + c.quantity, 0), out: items.filter((c) => c.quantity === 0).length };
  }, [items, lowLimit]);

  const search = (e: FormEvent) => {
    e.preventDefault();
    void navigate(`/estoque?q=${encodeURIComponent(query.trim())}`);
  };
  const remind = backup?.changedSinceDownload && items.length > 0 && (!backup.lastDownload || Date.now() - Date.parse(backup.lastDownload) > MONTH);

  return (
    <>
      <div className="page-head">
        <h1>Início</h1>
        <div className="actions">
          <button type="button" onClick={() => panels.open({ kind: 'batch' })}>Cadastrar em lote</button>
          <button type="button" className="primary" onClick={() => panels.open({ kind: 'new' })}>Adicionar</button>
        </div>
      </div>
      <form className="searchbar still" role="search" onSubmit={search}>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar em componentes, projetos e datasheets" aria-label="Buscar em componentes, projetos e datasheets" autoComplete="off" />
        <button type="submit" className="primary">Buscar</button>
      </form>

      {remind && (
        <div className="notice warn" role="status">
          <p>As cópias diárias ficam no mesmo disco do programa. Baixe uma cópia completa e guarde em outro lugar.</p>
          <Link className="button" to="/dados">Ir para Dados</Link>
        </div>
      )}

      <section className="stats" aria-label="Resumo do estoque">
        <Stat label={items.length === 1 ? 'item' : 'itens'} value={items.length} to="/estoque" />
        <Stat label={s.units === 1 ? 'unidade' : 'unidades'} value={s.units} to="/estoque" />
        <Stat label="acabando" value={s.low.length} to="/estoque?disp=acabando" tone="warn" />
        <Stat label={s.out === 1 ? 'esgotado' : 'esgotados'} value={s.out} to="/estoque?disp=esgotados" tone="bad" />
      </section>

      {items.length === 0 ? <Start /> : (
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
      )}

      {items.length > 0 && (
        <div className="panels">
          <div className="stack loose">
            <section className="card">
              <h2>Acabando</h2>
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
            </section>
            <section className="card">
              <h2>Prontos para montar</h2>
              {ready.length ? (
                <ul className="list">
                  {ready.slice(0, 8).map((p) => (
                    <li key={p.id}><Link to={`/projetos/${p.id}`}>{p.title}</Link><span className="muted">{p.status}</span></li>
                  ))}
                </ul>
              ) : <p className="muted">{projects?.length ? 'Nenhum projeto com todas as peças no estoque.' : 'Importe um projeto em .md para comparar com o estoque.'}</p>}
              <Link to={ready.length > 8 ? '/projetos?pronto=1' : '/projetos'}>{ready.length > 8 ? `Ver todos (${ready.length})` : 'Ver projetos'}</Link>
            </section>
          </div>
          <section className="card">
            <h2>Últimas movimentações</h2>
            <Movements limit={8} />
          </section>
        </div>
      )}
    </>
  );
}
