import { Link, useSearchParams } from 'react-router';
import type { Datasheet } from '../../domain/api';
import { describe } from '../../domain/component';
import { normalize, plural } from '../../domain/text';
import { send } from '../api';
import { SearchSites } from '../DatasheetForm';
import { Icon } from '../icons';
import { usePanels } from '../panels';
import { fileSize, formatDate, PageHead } from '../parts';
import { useApi, useStock } from '../store';

export function Datasheets() {
  const stock = useStock();
  const panels = usePanels();
  const { data, error } = useApi<Datasheet[]>('/api/datasheets');
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const byId = new Map(stock.items.map((c) => [c.id, c]));
  const partsOf = (d: Datasheet) => d.components.flatMap((id) => byId.get(id) ?? []);

  const words = normalize(query).split(' ').filter(Boolean);
  const shown = (data ?? []).filter((d) => {
    const text = normalize([d.title, d.reference, ...partsOf(d).map(describe)].join(' '));
    return words.every((w) => text.includes(w));
  });
  const send1 = () => panels.open({ kind: 'datasheet', draft: { title: '', reference: query.trim(), components: [] } });
  const remove = async (d: Datasheet) => {
    if (await stock.task(() => send('DELETE', `/api/datasheets/${d.id}`))) {
      panels.notify(`${d.title} excluído.`, () => stock.task(() => send('POST', `/api/datasheets/${d.id}/restore`)));
    }
  };

  return (
    <>
      <PageHead icon="book" title="Documentação" sub="Sua biblioteca de datasheets em PDF, ligada às peças do estoque.">
        <button type="button" className="primary" onClick={send1}><Icon name="upload" />Enviar PDF</button>
      </PageHead>
      <div className="searchbar still">
        <input type="search" value={query} onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
          placeholder="Buscar por referência, título ou componente" aria-label="Buscar datasheets" autoComplete="off" spellCheck={false} />
      </div>
      {query.trim() ? <SearchSites query={query.trim()} /> : <p className="muted">Digite uma referência para buscar na biblioteca e também em outros sites.</p>}
      {error && <p className="bad-text">{error}</p>}
      {data && <p className="results" role="status">{data.length ? plural(shown.length, 'datasheet na biblioteca', 'datasheets na biblioteca') : 'A biblioteca está vazia. Envie o primeiro PDF e ligue-o às peças do estoque.'}</p>}
      <div className="sheets">
        {shown.map((d) => (
          <section key={d.id} className="card" aria-label={d.title}>
            <h2><Icon name="file" />{d.missing ? d.title : <a href={`/api/datasheets/${d.id}/file`} target="_blank" rel="noopener">{d.title}</a>}</h2>
            {d.missing && <p className="warn-text">O PDF não está na pasta de dados. Envie o mesmo arquivo de novo para recuperá-lo.</p>}
            <p className="muted">{d.reference && <><span className="mono">{d.reference}</span>, </>}{fileSize(d.size)}, enviado em {formatDate(d.createdAt)}</p>
            {partsOf(d).length > 0
              ? <ul className="list">{partsOf(d).map((c) => <li key={c.id}><Link to={`/estoque/${c.id}`}>{describe(c)}</Link></li>)}</ul>
              : <p className="muted">Sem peças ligadas.</p>}
            <div className="row">
              <button type="button" aria-label={`Editar ${d.title}`} onClick={() => panels.open({ kind: 'datasheet', draft: { id: d.id, title: d.title, reference: d.reference, components: d.components } })}>Editar</button>
              <button type="button" aria-label={`Excluir ${d.title}`} onClick={() => void remove(d)}>Excluir</button>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
