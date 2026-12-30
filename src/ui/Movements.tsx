import { Link } from 'react-router';
import type { Movement } from '../domain/api';
import { formatDate } from './parts';
import { useApi, useStock } from './store';

export function Movements({ component, limit }: { component?: string; limit: number }) {
  const { items } = useStock();
  const { data, error } = useApi<Movement[]>(`/api/movements?limit=${limit}${component ? `&component=${encodeURIComponent(component)}` : ''}`);
  if (error && !data) return <p className="bad-text">{error}</p>;
  if (!data) return <p className="muted" aria-busy="true">Carregando…</p>;
  if (!data.length) return <p className="muted">Nenhuma movimentação ainda.</p>;
  return (
    <ul className="moves">
      {data.map((m) => {
        const diff = m.after - m.before;
        const exists = !component && items.some((c) => c.id === m.componentId);
        return (
          <li key={m.id}>
            <span className={`mono diff ${diff < 0 ? 'out' : 'in'}`}>{diff > 0 ? `+${diff}` : `−${-diff}`}</span>
            <span className="what">
              {!component && (exists ? <Link to={`/estoque/${m.componentId}`}>{m.label}</Link> : <span>{m.label}</span>)}
              <span className="muted">
                {m.reason}{m.project !== null && <> de {m.projectId ? <Link to={`/projetos/${m.projectId}`}>{m.project}</Link> : m.project}</>}, de {m.before} para {m.after}
              </span>
            </span>
            <time className="muted" dateTime={m.at}>{formatDate(m.at)}</time>
          </li>
        );
      })}
    </ul>
  );
}
