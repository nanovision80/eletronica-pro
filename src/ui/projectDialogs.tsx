import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { ProjectDetail, ProjectSummary } from '../domain/api';
import { describe } from '../domain/component';
import { normalize, plural, uid } from '../domain/text';
import { readProject, type ProjectFile } from '../projects/markdown';
import { isReady, totals, type LineResult } from '../projects/match';
import { send } from './api';
import { usePanels } from './panels';
import { PartPicker } from './PartPicker';
import { Dialog, formatDate, ServerError } from './parts';
import { useApi, useStock } from './store';

interface Item {
  key: string;
  name: string;
  markdown: string;
  project?: ProjectFile;
  error?: string;
  /** Projeto a atualizar, ou "separado". */
  action?: string;
}

/** "Falta 1" ou "Faltam 3", pelo que o estoque não cobre. */
export function missing(l: LineResult): string {
  const n = l.needed - l.picks.reduce((sum, p) => sum + p.amount, 0);
  return `${n === 1 ? 'Falta' : 'Faltam'} ${n}`;
}

async function readFile(file: File): Promise<Item> {
  const base = { key: uid(), name: file.name, markdown: '' };
  try {
    // A marca de início do arquivo é mantida, para a exportação sair idêntica.
    const markdown = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
    return { ...base, markdown, project: readProject(markdown, file.name) };
  } catch {
    return { ...base, error: 'O arquivo não está em UTF-8. Salve de novo com essa codificação.' };
  }
}

export function ImportProjects({ files, onClose }: { files: File[]; onClose: () => void }) {
  const stock = useStock();
  const panels = usePanels();
  const navigate = useNavigate();
  const { data: existing } = useApi<ProjectSummary[]>('/api/projects');
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all(files.map(readFile)).then((list) => live && setItems(list));
    return () => { live = false; };
  }, [files]);

  const sameAs = (i: Item) => existing?.filter((p) => i.project && normalize(p.title) === normalize(i.project.title)) ?? [];
  const valid = items?.filter((i) => i.project) ?? [];
  const pending = valid.filter((i) => sameAs(i).length && !i.action).length;

  const save = async () => {
    setBusy(true);
    let last = '';
    for (const i of valid) {
      const action = !i.action ? {} : i.action === 'separado' ? { action: 'separado' } : { action: 'atualizar', target: i.action };
      const ok = await stock.task(async () => {
        last = (await send<{ id: string }>('POST', '/api/projects', { markdown: i.markdown, name: i.name, ...action })).id;
      });
      if (!ok) return setBusy(false);
      // O que já foi gravado sai da lista: se o próximo falhar, só ele fica.
      setItems((all) => all!.filter((x) => x.key !== i.key));
    }
    onClose();
    if (valid.length === 1) void navigate(`/projetos/${last}`);
    else panels.notify(`${plural(valid.length, 'projeto importado', 'projetos importados')}.`);
  };

  return (
    <Dialog title="Importar projetos" onClose={onClose} className="sheet form">
      <ul className="dialog-body review">
        {items?.map((i) => {
          const same = sameAs(i);
          const n = i.project?.materials.length ?? 0;
          return (
            <li key={i.key}>
              <strong>{i.project?.title ?? i.name}</strong>
              {i.error && <p className="bad-text">{i.error}</p>}
              {i.project && (n > 0
                ? <p className="muted">{plural(n, 'linha de materiais', 'linhas de materiais')}{i.project.status && `, situação: ${i.project.status}`}</p>
                : <p className="warn-text">Fora do modelo: não há lista de materiais para comparar com o estoque. O texto será importado assim mesmo.</p>)}
              {same.length > 0 && (
                <div className="stack">
                  <p>Já existe um projeto com este título.</p>
                  <div className="row">
                    {same.map((p) => (
                      <button key={p.id} type="button" className="chip" aria-pressed={i.action === p.id} onClick={() => setItems(items.map((x) => (x.key === i.key ? { ...x, action: p.id } : x)))}>
                        {same.length > 1 ? `Atualizar o de ${formatDate(p.updatedAt)}` : 'Atualizar o existente'}
                      </button>
                    ))}
                    <button type="button" className="chip" aria-pressed={i.action === 'separado'} onClick={() => setItems(items.map((x) => (x.key === i.key ? { ...x, action: 'separado' } : x)))}>Criar outro</button>
                  </div>
                  <p className="muted">Atualizar mantém as peças escolhidas e as montagens.</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ServerError />
      <footer className="dialog-foot">
        <button type="button" className="primary" autoFocus disabled={busy || !existing || !valid.length || pending > 0} onClick={() => void save()}>
          {pending ? `Resolva ${plural(pending, 'título repetido', 'títulos repetidos')}` : `Importar ${plural(valid.length, 'projeto', 'projetos')}`}
        </button>
      </footer>
    </Dialog>
  );
}

export function ChooseDialog({ project, line, onClose }: { project: string; line: LineResult; onClose: () => void }) {
  const stock = useStock();
  const [ids, setIds] = useState(line.serves);
  const save = async (choice: string[] | 'automática' | 'não controlar') => {
    if (await stock.task(() => send('PUT', `/api/projects/${project}/choice`, { line: line.key, choice }))) onClose();
  };
  return (
    <Dialog title="Escolher peças" onClose={onClose} className="sheet form">
      <div className="dialog-body stack loose">
        <p><span className="mono">{line.quantityText}</span> {line.text}{line.note && <span className="muted"> ({line.note})</span>}</p>
        <p className="muted">Marque tudo o que serve. As unidades são somadas, na ordem em que você marcar.</p>
        <PartPicker autoFocus value={ids} onChange={setIds} suggestions={line.options} />
      </div>
      <ServerError />
      <footer className="dialog-foot">
        {line.status !== 'ignorada' && <button type="button" onClick={() => void save('não controlar')}>Não controlar</button>}
        {line.manual && <button type="button" onClick={() => void save('automática')}>Voltar ao automático</button>}
        <button type="button" className="primary" disabled={!ids.length} onClick={() => void save(ids)}>Salvar escolha</button>
      </footer>
    </Dialog>
  );
}

export function BuildDialog({ project, onClose }: { project: ProjectDetail; onClose: () => void }) {
  const stock = useStock();
  const panels = usePanels();
  const [text, setText] = useState('1');
  const [busy, setBusy] = useState(false);
  const units = /^\d{1,5}$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 10_000 ? Number(text) : 0;
  const { data, error } = useApi<ProjectDetail>(`/api/projects/${project.id}?units=${units || 1}`);
  const byId = new Map(stock.items.map((c) => [c.id, c]));
  const plan = data ? totals(data.lines) : [];
  const blocked = data?.lines.filter((l) => l.status !== 'tem' && l.status !== 'ignorada') ?? [];
  // Enquanto a lista da quantidade nova não chega, a da anterior não pode ser confirmada.
  const current = units > 0 && data?.units === units;

  const build = async () => {
    setBusy(true);
    const ok = await stock.task(() => send('POST', `/api/projects/${project.id}/builds`, { units, expected: plan }));
    setBusy(false);
    if (!ok) return;
    panels.notify(`Montagem registrada: ${plural(units, 'unidade', 'unidades')} de ${project.title}.`);
    onClose();
  };

  return (
    <Dialog title={`Montar ${project.title}`} onClose={onClose} className="sheet form">
      <div className="dialog-body stack loose" aria-busy={!current}>
        <label className="stack">
          <span>Quantas unidades montar</span>
          <input className="mono short" inputMode="numeric" autoFocus value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} aria-invalid={!units} />
        </label>
        {error && <p className="bad-text">{error}</p>}
        {blocked.length > 0 && (
          <section className="stack">
            <h3>Falta resolver</h3>
            <ul className="list">
              {blocked.map((l) => (
                <li key={l.key}>
                  <span>{l.text}</span>
                  <span className="warn-text nowrap">{l.status === 'confirmar' ? 'Confirme a peça' : missing(l)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {plan.length > 0 && (
          <section className="stack">
            <h3>{blocked.length ? 'O que há no estoque' : 'O que será descontado'}</h3>
            <ul className="list">
              {plan.map(({ id, amount }) => {
                const c = byId.get(id);
                return c && <li key={id}><span>{describe(c)}</span><span className="mono">−{amount} <span className="muted">fica {c.quantity - amount}</span></span></li>;
              })}
            </ul>
          </section>
        )}
      </div>
      <ServerError />
      <footer className="dialog-foot">
        <button type="button" className="primary" disabled={busy || !current || !isReady(data.lines)} onClick={() => void build()}>
          Montar {units > 0 && plural(units, 'unidade', 'unidades')}
        </button>
      </footer>
    </Dialog>
  );
}
