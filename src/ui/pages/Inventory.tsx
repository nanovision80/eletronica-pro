import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { FindResult } from '../../domain/api';
import { isType, TYPES, typeDef, type ComponentType } from '../../domain/catalog';
import { compareByValue, compareText, describe, isLow, isWebUrl, listSpecs, type Component } from '../../domain/component';
import { plural } from '../../domain/text';
import { compareByType, search } from '../../search/search';
import { usePanels } from '../panels';
import { Part } from '../Part';
import { Quantity } from '../parts';
import { Start } from '../Start';
import { useApi, useStock } from '../store';

type SortKey = 'tipo' | 'referencia' | 'valores' | 'encapsulamento' | 'quantidade';
const PAGE = 200;
const SORTS: Record<SortKey, (a: Component, b: Component) => number> = {
  tipo: compareByType,
  referencia: (a, b) => Number(!a.reference) - Number(!b.reference) || compareText(a.reference, b.reference),
  valores: compareByValue,
  encapsulamento: (a, b) => Number(!a.package) - Number(!b.package) || compareText(a.package, b.package),
  quantidade: (a, b) => a.quantity - b.quantity,
};
const HEADERS: [SortKey, string][] = [
  ['tipo', 'Tipo'], ['referencia', 'Referência'], ['valores', 'Valores'], ['encapsulamento', 'Encapsulamento'], ['quantidade', 'Qtd'],
];
const EXAMPLES: [string, string][] = [
  ['4k7', 'mesmo valor, escrito de qualquer forma'],
  ['capacitor 25v', 'todos os termos juntos'],
  ['tensao>=25', 'a partir de um valor'],
  ['resistencia:1k..10k', 'dentro de uma faixa'],
  ['qtd<5', 'itens com poucas unidades'],
  ['resistor -smd', 'sem um termo'],
];

function PartCard({ item: c, low, onEdit }: { item: Component; low: boolean; onEdit: () => void }) {
  const def = typeDef(c.type);
  const specs = listSpecs(c);
  const title = def.primary === 'reference' ? c.reference : specs.find((s) => s.key === def.primary)?.text || c.reference;
  const rest = [def.primary !== 'reference' && title !== c.reference ? c.reference : '', ...specs.filter((s) => s.text !== title).map((s) => s.text), c.package];
  const name = describe(c);
  return (
    <article className={`part ${c.quantity === 0 ? 'out' : low ? 'low' : ''}`}>
      <Link to={`/estoque/${c.id}`} aria-label={`Detalhes de ${name}`}>
        <Part item={c} />
        <span className="kind">{def.label}</span>
        <strong>{title || 'Sem referência'}</strong>
        <span className="specs">{rest.filter(Boolean).join(', ')}</span>
        {c.notes && <span className="notes" title={c.notes}>{c.notes}</span>}
      </Link>
      <div className="foot">
        <Quantity item={c} />
        <button type="button" className="link" aria-label={`Editar ${name}`} onClick={onEdit}>Editar</button>
      </div>
    </article>
  );
}

export function Inventory() {
  const { items, lowLimit } = useStock();
  const panels = usePanels();
  // A busca e os filtros ficam no endereço: dá para voltar, recarregar e chegar aqui pelo painel.
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [help, setHelp] = useState(false);
  const [table, setTable] = useState(() => localStorage.getItem('estoque-vista') === 'tabela');
  const box = useRef<HTMLInputElement>(null);
  const written = useRef(query);

  const typeParam = params.get('tipo') ?? '';
  const types = useMemo(() => new Set(typeParam.split(',').filter(isType)), [typeParam]);
  const pkg = params.get('enc') ?? '';
  const availability = params.get('disp') ?? '';
  const deferred = useDeferredValue(query);

  const set = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value);
      else p.delete(key);
      return p;
    }, { replace: true });

  const urlQuery = params.get('q') ?? '';
  const also = useApi<FindResult>(`/api/find?q=${encodeURIComponent(urlQuery)}`).data;
  useEffect(() => {
    // O endereço mudou por fora (botão voltar ou um link), e não pela digitação.
    if (urlQuery !== written.current) {
      written.current = urlQuery;
      setQuery(urlQuery);
    }
  }, [urlQuery]);
  useEffect(() => {
    if (query === written.current) return;
    const t = setTimeout(() => {
      written.current = query;
      set('q', query);
    }, 300);
    return () => clearTimeout(t);
  });

  const found = useMemo(() => search(items, deferred), [items, deferred]);
  const counts = useMemo(() => {
    const m = new Map<ComponentType, number>();
    for (const c of items) m.set(c.type, (m.get(c.type) ?? 0) + 1);
    return m;
  }, [items]);
  const packages = useMemo(() => [...new Set(items.map((c) => c.package).filter(Boolean))].sort(compareText), [items]);
  const shown = useMemo(() => {
    const list = found.items.filter(
      (c) =>
        (!types.size || types.has(c.type)) &&
        (!pkg || c.package === pkg) &&
        (availability === 'disponiveis' ? c.quantity > 0
          : availability === 'esgotados' ? c.quantity === 0
          : availability === 'acabando' ? isLow(c, lowLimit)
          : true),
    );
    if (sort) list.sort((a, b) => SORTS[sort.key](a, b) * (sort.desc ? -1 : 1));
    return list;
  }, [found, types, pkg, availability, sort, lowLimit]);

  useEffect(() => setLimit(PAGE), [deferred, typeParam, pkg, availability, sort]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (panels.isOpen || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key !== '/' && e.key !== 'n') return;
      e.preventDefault();
      if (e.key === '/') box.current?.focus();
      else panels.open({ kind: 'new' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panels]);

  const filtering = query.trim() !== '' || types.size > 0 || pkg !== '' || availability !== '';
  const clear = () => {
    written.current = '';
    setQuery('');
    setParams({}, { replace: true });
  };
  const toggleView = () => {
    localStorage.setItem('estoque-vista', table ? 'cards' : 'tabela');
    setTable(!table);
  };
  const toggleType = (id: ComponentType) => {
    const next = new Set(types);
    if (!next.delete(id)) next.add(id);
    set('tipo', [...next].join(','));
  };

  return (
    <>
      <div className="page-head">
        <h1>Estoque</h1>
        <div className="actions">
          <button type="button" onClick={toggleView}>{table ? 'Ver em cards' : 'Ver em tabela'}</button>
          <button type="button" disabled={!items.length} onClick={() => panels.open({ kind: 'markdown' })}>Exportar Markdown</button>
          <button type="button" onClick={() => panels.open({ kind: 'batch' })}>Cadastrar em lote</button>
          <button type="button" className="primary" onClick={() => panels.open({ kind: 'new', ...(types.size === 1 ? { type: [...types][0]! } : {}) })}>Adicionar</button>
        </div>
      </div>
      <div className="searchbar">
        <input ref={box} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar: 4k7, NE555, capacitor 25v, qtd<5"
          aria-label="Buscar componentes" autoComplete="off" spellCheck={false} />
        <button type="button" aria-expanded={help} onClick={() => setHelp(!help)}>Como buscar</button>
      </div>
      {help && (
        <ul className="help">
          {EXAMPLES.map(([q, why]) => (
            <li key={q}><button type="button" className="chip mono" onClick={() => setQuery(q)}>{q}</button> {why}</li>
          ))}
        </ul>
      )}

      {items.length === 0 ? (
        <Start />
      ) : (
        <div className="layout">
          <aside aria-label="Filtros">
            <details open={window.matchMedia('(min-width: 1100px)').matches || (filtering && !query)}>
              <summary>Filtros</summary>
              <div className="filters">
                <label className="stack"><span>Disponibilidade</span>
                  <select value={availability} onChange={(e) => set('disp', e.target.value)}>
                    <option value="">Todos</option>
                    <option value="disponiveis">Em estoque</option>
                    <option value="acabando">Acabando</option>
                    <option value="esgotados">Esgotados</option>
                  </select>
                </label>
                <label className="stack"><span>Encapsulamento</span>
                  <select value={pkg} onChange={(e) => set('enc', e.target.value)}>
                    <option value="">Todos</option>
                    {packages.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </label>
                {!table && (
                  <label className="stack"><span>Ordenar por</span>
                    <select value={sort ? `${sort.key}${sort.desc ? '-' : ''}` : ''} onChange={(e) => {
                      const key = e.target.value.replace('-', '') as SortKey;
                      setSort(key ? { key, desc: e.target.value.endsWith('-') } : null);
                    }}>
                      <option value="">{query.trim() ? 'Relevância' : 'Tipo e valor'}</option>
                      <option value="referencia">Referência</option>
                      <option value="valores">Valor</option>
                      <option value="quantidade">Menor quantidade</option>
                      <option value="quantidade-">Maior quantidade</option>
                    </select>
                  </label>
                )}
                <fieldset>
                  <legend>Tipo</legend>
                  {TYPES.filter((t) => counts.has(t.id)).map((t) => (
                    <label key={t.id} className="check">
                      <input type="checkbox" checked={types.has(t.id)} onChange={() => toggleType(t.id)} />
                      <span>{t.plural}</span><span className="mono muted">{counts.get(t.id)}</span>
                    </label>
                  ))}
                </fieldset>
              </div>
            </details>
          </aside>
          <div>
            <div className="results" role="status">
              <span>{found.approximate ? 'Nada exato. Parecidos: ' : ''}{plural(shown.length, 'resultado', 'resultados')}</span>
              {filtering && <button type="button" className="link" onClick={clear}>Limpar busca e filtros</button>}
              {also && also.projects.length > 0 && <Link to={`/projetos?q=${encodeURIComponent(urlQuery)}`}>{plural(also.projects.length, 'projeto', 'projetos')}</Link>}
              {also && also.datasheets.length > 0 && <Link to={`/datasheets?q=${encodeURIComponent(urlQuery)}`}>{plural(also.datasheets.length, 'datasheet', 'datasheets')}</Link>}
              {found.warnings.map((w) => <span key={w} className="warn-text">{w}</span>)}
            </div>
            {!table && (
              <div className="parts">
                {shown.slice(0, limit).map((c) => <PartCard key={c.id} item={c} low={isLow(c, lowLimit)} onEdit={() => panels.open({ kind: 'edit', item: c })} />)}
              </div>
            )}
            {table && shown.length > 0 && (
              <table>
                <thead>
                  <tr>
                    {HEADERS.map(([key, label]) => (
                      <th key={key} scope="col" className={`c-${key}`} aria-sort={sort?.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
                        <button type="button" onClick={() => setSort(sort?.key !== key ? { key, desc: false } : sort.desc ? null : { key, desc: true })}>
                          {label}<span aria-hidden="true">{sort?.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}</span>
                        </button>
                      </th>
                    ))}
                    <th scope="col" className="c-acoes"><span className="sr">Ações</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, limit).map((c) => (
                    <tr key={c.id} className={c.quantity === 0 ? 'out' : isLow(c, lowLimit) ? 'low' : ''}>
                      <td className="c-tipo">{typeDef(c.type).label}</td>
                      <td className="c-referencia mono">{c.reference}</td>
                      <td className="c-valores">
                        {listSpecs(c).map((s) => <span key={s.key} title={s.label} className={s.key === typeDef(c.type).primary ? 'spec mono main' : 'spec mono'}>{s.text}</span>)}
                        {c.extras.map((e, i) => <span key={i} className="spec">{e.name}: {e.value}</span>)}
                        {c.notes && <span className="note muted">{c.notes}</span>}
                      </td>
                      <td className="c-encapsulamento mono">{c.package}</td>
                      <td className="c-quantidade"><Quantity item={c} /></td>
                      <td className="c-acoes">
                        {isWebUrl(c.datasheetUrl) && <a href={c.datasheetUrl} target="_blank" rel="noopener noreferrer" aria-label={`Datasheet de ${describe(c)}`}>Datasheet</a>}
                        <Link to={`/estoque/${c.id}`} aria-label={`Detalhes de ${describe(c)}`}>Detalhes</Link>
                        <button type="button" className="link" aria-label={`Editar ${describe(c)}`} onClick={() => panels.open({ kind: 'edit', item: c })}>Editar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {shown.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)}>Mostrar mais ({shown.length - limit})</button>}
          </div>
        </div>
      )}
    </>
  );
}
