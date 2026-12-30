import { useMemo, useState } from 'react';
import { describe } from '../domain/component';
import { search } from '../search/search';
import { useStock } from './store';

const LIMIT = 40;

/** Escolha de várias peças do estoque. Sem busca, mostra as já escolhidas e as sugestões. */
export function PartPicker({ value, onChange, suggestions = [], autoFocus }: {
  value: string[];
  onChange: (ids: string[]) => void;
  suggestions?: { id: string; reasons: string[] }[];
  autoFocus?: boolean;
}) {
  const { items } = useStock();
  const [query, setQuery] = useState('');
  // A lista não muda de ordem ao marcar uma peça.
  const [initial] = useState(value);
  const byId = useMemo(() => new Map(items.map((c) => [c.id, c])), [items]);
  const why = new Map(suggestions.map((s) => [s.id, s.reasons]));
  const found = useMemo(() => (query.trim() ? search(items, query).items.map((c) => c.id) : null), [items, query]);
  const ids = [...new Set(found ?? [...initial, ...value, ...suggestions.map((s) => s.id)])].filter((id) => byId.has(id));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div className="picker">
      <input type="search" autoFocus={autoFocus} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        placeholder="Buscar no estoque: 10k, NE555" aria-label="Buscar peça no estoque" autoComplete="off" />
      <ul>
        {ids.slice(0, LIMIT).map((id) => {
          const c = byId.get(id)!;
          return (
            <li key={id}>
              <label className="check">
                <input type="checkbox" checked={value.includes(id)} onChange={() => toggle(id)} />
                <span>{describe(c)}{why.get(id)?.length ? <span className="muted"> ({why.get(id)!.join('; ')})</span> : null}</span>
                <span className="mono muted">{c.quantity} un.</span>
              </label>
            </li>
          );
        })}
      </ul>
      {ids.length > LIMIT && <p className="muted">Mostrando {LIMIT} de {ids.length}. Refine a busca.</p>}
      {!ids.length && <p className="muted">{found ? 'Nenhuma peça encontrada.' : 'Busque uma peça para escolher.'}</p>}
    </div>
  );
}
