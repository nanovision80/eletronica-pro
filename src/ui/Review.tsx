import { useMemo, useState } from 'react';
import { parseBatch, parseLine } from '../batch/parse';
import { TYPES, type ComponentType } from '../domain/catalog';
import { describe, type Component, type Draft } from '../domain/component';
import { reviewRows, type DupAction, type Row } from '../domain/review';
import { plural, uid } from '../domain/text';
import { ComponentForm } from './ComponentForm';
import { Dialog, ServerError } from './parts';

const PAGE = 100;
const ACTIONS: [DupAction, string][] = [['somar', 'Somar'], ['substituir', 'Substituir'], ['separado', 'Manter separado']];
const EXAMPLE = 'resistor 4k7 1/4W 50\ncapacitor 100nF 50V ceramico x30\nCI NE555P DIP-8 10\ntransistor BC547 TO-92 25un';

/** Cadastro em lote e importação: as duas passam pela mesma conferência. */
export function Review({ title, initialRows, stock, onSave, onClose }: {
  title: string;
  initialRows?: Row[];
  stock: Component[];
  onSave: (rows: Row[]) => Promise<boolean>;
  onClose: () => void;
}) {
  const fromText = !initialRows;
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(initialRows ?? null);
  const [editing, setEditing] = useState<string | null>(null);
  const [onlyPending, setOnlyPending] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const states = useMemo(() => (rows ? reviewRows(rows, stock) : []), [rows, stock]);
  const included = rows?.filter((r) => r.include).length ?? 0;
  const pending = rows?.filter((r, i) => r.include && !states[i]!.resolved).length ?? 0;
  const repeated = rows?.filter((r, i) => r.include && states[i]!.duplicateOf).length ?? 0;

  const patch = (id: string, p: Partial<Row>) => {
    setTouched(true);
    setRows((all) => all!.map((r) => (r.id === id ? { ...r, ...p } : r)));
  };
  const patchDraft = (row: Row, p: Partial<Draft>) => patch(row.id, { draft: { ...row.draft, ...p } });
  const reread = (row: Row, line: string, type?: ComponentType) => {
    const p = parseLine(line, type);
    patch(row.id, { source: line, draft: p.draft, doubt: p.doubt, action: undefined });
  };

  const close = () => {
    const dirty = rows ? rows.length > 0 : text.trim() !== '';
    if (!dirty || window.confirm('Sair sem salvar? Nada desta conferência será gravado.')) onClose();
  };

  const backToText = () => {
    if (touched && !window.confirm('As escolhas feitas nesta conferência serão refeitas. Voltar ao texto?')) return;
    setText(rows!.map((r) => r.source).join('\n'));
    setRows(null);
    setTouched(false);
  };

  async function confirm() {
    if (!rows || pending || saving) return;
    setSaving(true);
    const ok = await onSave(rows);
    setSaving(false);
    if (ok) onClose();
  }

  if (!rows) {
    const count = text.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length;
    return (
      <Dialog title={title} onClose={close} className="sheet">
        <div className="dialog-body">
          <label className="stack">
            <span>Um componente por linha, com a quantidade no final</span>
            <textarea autoFocus rows={14} className="mono" spellCheck={false} value={text} placeholder={EXAMPLE} onChange={(e) => setText(e.target.value)} />
          </label>
          <p className="muted">Também aceita campos com nome, como <code>função="timer"</code>. Nada é gravado antes da conferência.</p>
        </div>
        <footer className="dialog-foot">
          <button
            type="button"
            className="primary"
            disabled={!count}
            onClick={() => setRows(parseBatch(text).map((p) => ({ id: uid(), source: p.line, draft: p.draft, include: true, ...(p.doubt ? { doubt: p.doubt } : {}) })))}
          >
            {count ? `Conferir ${plural(count, 'linha', 'linhas')}` : 'Conferir'}
          </button>
        </footer>
      </Dialog>
    );
  }

  const visible = rows.map((row, i) => ({ row, state: states[i]! })).filter(({ row, state }) => !onlyPending || (row.include && !state.resolved));
  const current = editing ? rows.find((r) => r.id === editing) : undefined;

  return (
    <Dialog title={title} onClose={close} className="sheet">
      <div className="review-bar">
        <span>{plural(included, 'item', 'itens')}{pending ? `, ${plural(pending, 'pendente', 'pendentes')}` : ', tudo pronto'}</span>
        {(pending > 0 || onlyPending) && (
          <label className="check"><input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} /> Só pendentes</label>
        )}
        {repeated > 0 && (
          <span className="row">
            Todos os repetidos:
            {ACTIONS.map(([a, label]) => (
              <button key={a} type="button" onClick={() => setRows(rows.map((r, i) => (r.include && states[i]!.duplicateOf ? { ...r, action: a } : r)))}>{label}</button>
            ))}
          </span>
        )}
      </div>
      <ul className="dialog-body review">
        {visible.slice(0, limit).map(({ row, state }) => {
          const label = !row.include ? 'ignorada' : state.status === 'repetida' && state.resolved ? 'repetida' : state.status;
          return (
            <li key={row.id} className={row.include ? '' : 'off'}>
              <div className="review-main">
                <span className={`badge ${!row.include ? '' : state.resolved ? 'good' : state.status === 'inválida' ? 'bad' : 'warn'}`}>{label}</span>
                {fromText ? (
                  <input className="mono" aria-label="Linha original" defaultValue={row.source} key={row.source} spellCheck={false}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    onBlur={(e) => e.target.value !== row.source && reread(row, e.target.value)} />
                ) : <span className="muted">{row.source}</span>}
                <button type="button" className="link" onClick={() => setEditing(row.id)}>Editar</button>
                <button type="button" className="link" onClick={() => patch(row.id, { include: !row.include })}>{row.include ? 'Ignorar' : 'Incluir'}</button>
              </div>
              {row.include && (
                <div className="review-detail">
                  {state.data && <span>{describe(state.data)} <strong className="mono">{state.data.quantity} un.</strong></span>}
                  {state.duplicateOf && (
                    <span className="row">
                      {state.duplicateOf.inBatch ? 'Repete uma linha acima' : 'Já existe no estoque'} com {state.duplicateOf.quantity} un.
                      {ACTIONS.map(([a, text]) => (
                        <button key={a} type="button" className="chip" aria-pressed={row.action === a} onClick={() => patch(row.id, { action: a })}>{text}</button>
                      ))}
                    </span>
                  )}
                  {row.doubt && (
                    <span className="row warn-text">{row.doubt}
                      <button type="button" className="chip" onClick={() => patch(row.id, { doubt: undefined })}>Está certo</button>
                    </span>
                  )}
                  {state.issues.map((issue) => (
                    <span key={issue.field} className={`row ${issue.kind === 'error' ? 'bad-text' : 'warn-text'}`}>
                      {issue.message}
                      {issue.options?.map((o) => (
                        <button key={o.base} type="button" className="chip"
                          onClick={() => patchDraft(row, { resolved: { ...row.draft.resolved, [issue.field]: { base: o.base, raw: row.draft.specs[issue.field]!.trim() } } })}>
                          {o.label}
                        </button>
                      ))}
                      {issue.field === 'type' && fromText && (
                        <select aria-label="Tipo" value="" onChange={(e) => reread(row, row.source, e.target.value as ComponentType)}>
                          <option value="" disabled>Tipo…</option>
                          {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                        </select>
                      )}
                      {issue.field === 'quantity' && (
                        <input className="qty mono" inputMode="numeric" aria-label="Quantidade" defaultValue={row.draft.quantity}
                          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                          onBlur={(e) => patchDraft(row, { quantity: e.target.value.trim() })} />
                      )}
                    </span>
                  ))}
                </div>
              )}
            </li>
          );
        })}
        {visible.length > limit && <li><button type="button" onClick={() => setLimit(limit + PAGE)}>Mostrar mais ({visible.length - limit})</button></li>}
        {!visible.length && <li className="muted">Nenhuma linha pendente.</li>}
      </ul>
      <ServerError />
      <footer className="dialog-foot">
        {fromText && <button type="button" onClick={backToText}>Voltar ao texto</button>}
        <button type="button" className="primary" disabled={!included || pending > 0 || saving} onClick={() => void confirm()}>
          {pending ? `Resolva ${plural(pending, 'pendência', 'pendências')}` : `Gravar ${plural(included, 'item', 'itens')}`}
        </button>
      </footer>
      {current && (
        <ComponentForm
          title="Editar linha"
          mode="rascunho"
          initial={current.draft}
          others={stock}
          onSubmit={(draft) => {
            patch(current.id, { draft, doubt: undefined, action: undefined });
            return true;
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </Dialog>
  );
}
