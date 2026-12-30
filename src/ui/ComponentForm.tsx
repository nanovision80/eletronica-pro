import { useMemo, useState, type FormEvent } from 'react';
import { PACKAGES, TYPES, typeDef, type ComponentType } from '../domain/catalog';
import { emptyDraft, validateDraft, type Component, type Draft } from '../domain/component';
import { reviewRows, type DupAction } from '../domain/review';
import { formatQuantity, parseField } from '../domain/units';
import { Dialog, ServerError } from './parts';
import { useStock } from './store';

const PLACEHOLDER: Record<string, string> = {
  resistencia: '4k7', capacitancia: '100nF', indutancia: '10uH', frequencia: '16MHz', tensao: '25V', corrente: '500mA',
  potencia: '1/4W', tolerancia: '5%', capacidade: '2200mAh', passo: '2,54mm', tensaoAlimentacao: '4,5-15V',
  tensaoSaida: '5V', tensaoBobina: '5V', tensaoDireta: '2V', tamanho: '5mm', resolucao: '128x64', vias: '2 vias',
};

export function ComponentForm({ title, initial, others, mode, onSubmit, onClose }: {
  title: string;
  initial: Draft;
  /** Itens com que comparar para achar duplicados. */
  others: Component[];
  /** `rascunho` devolve o que foi digitado, sem procurar duplicados. */
  mode: 'novo' | 'editar' | 'rascunho';
  onSubmit: (draft: Draft, action?: DupAction) => Promise<boolean> | boolean;
  onClose: () => void;
}) {
  const { lowLimit } = useStock();
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [duplicate, setDuplicate] = useState<{ quantity: number; again: boolean } | null>(null);
  const [saved, setSaved] = useState('');
  const [round, setRound] = useState(0);
  const { issues } = useMemo(() => validateDraft(draft), [draft]);
  const def = draft.type ? typeDef(draft.type) : null;
  const packages = useMemo(() => [...new Set([...PACKAGES, ...others.map((c) => c.package).filter(Boolean)])], [others]);

  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }));
    setDuplicate(null);
    setSaved('');
  };
  const issueOf = (field: string) => issues.find((i) => i.field === field && (tried || i.kind === 'ambiguous'));

  const close = () => {
    if (JSON.stringify(draft) === JSON.stringify(initial) || saved || window.confirm('Descartar o que foi preenchido?')) onClose();
  };

  async function submit(again: boolean, action?: DupAction) {
    setTried(true);
    if (issues.length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid=true]')?.focus());
      return;
    }
    if (mode !== 'rascunho' && !action) {
      const [state] = reviewRows([{ id: '', source: '', draft, include: true }], others);
      if (state?.duplicateOf) return setDuplicate({ quantity: state.duplicateOf.quantity, again });
    }
    if (!(await onSubmit(draft, action))) return;
    if (!again) return onClose();
    setDraft({ ...emptyDraft(draft.type), package: draft.package });
    setDuplicate(null);
    setTried(false);
    setSaved('Salvo. Pode cadastrar o próximo.');
    setRound((n) => n + 1);
  }

  const onForm = (e: FormEvent) => {
    e.preventDefault();
    void submit(false);
  };

  const error = (field: string) => {
    const issue = issueOf(field);
    if (!issue) return null;
    return (
      <span className={`hint ${issue.kind === 'error' ? 'bad' : 'warn'}`} id={`e-${field}`}>
        {issue.message}
        {issue.options?.map((o) => (
          <button
            key={o.base}
            type="button"
            className="chip"
            onClick={() => patch({ resolved: { ...draft.resolved, [field]: { base: o.base, raw: draft.specs[field]!.trim() } } })}
          >
            {o.label}
          </button>
        ))}
      </span>
    );
  };
  const aria = (field: string) => (issueOf(field) ? { 'aria-invalid': true, 'aria-describedby': `e-${field}` } : {});

  return (
    <Dialog title={title} onClose={close} className="sheet form">
      <form key={round} onSubmit={onForm} noValidate>
        <div className="dialog-body fields">
          <label className="wide">
            <span>Tipo</span>
            <select autoFocus={!draft.type} value={draft.type} onChange={(e) => patch({ type: e.target.value as ComponentType })} {...aria('type')}>
              <option value="" disabled>Escolha…</option>
              {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            {error('type')}
          </label>

          <label className="wide">
            <span>Referência {def && def.primary !== 'reference' && <small>opcional</small>}</span>
            <input
              autoFocus={def?.primary === 'reference'}
              value={draft.reference}
              onChange={(e) => patch({ reference: e.target.value })}
              placeholder={def?.primary === 'reference' ? 'NE555P' : ''}
              autoComplete="off"
              {...aria('reference')}
            />
            {error('reference')}
          </label>

          {def?.fields.map((f) => {
            const text = draft.specs[f.key] ?? '';
            const known = draft.resolved[f.key];
            const read = f.unit && text.trim()
              ? known && known.raw.trim() === text.trim() ? { kind: 'ok' as const, ...known, note: '' } : parseField(text, f.unit, f.range)
              : null;
            const listId = f.options.length ? `o-${f.key}` : undefined;
            return (
              <label key={f.key}>
                <span>{f.label}</span>
                <input
                  autoFocus={def.primary === f.key}
                  value={text}
                  list={listId}
                  placeholder={PLACEHOLDER[f.key] ?? ''}
                  autoComplete="off"
                  onChange={(e) => patch({ specs: { ...draft.specs, [f.key]: e.target.value } })}
                  {...aria(f.key)}
                />
                {listId && <datalist id={listId}>{f.options.map((o) => <option key={o.value} value={o.value} />)}</datalist>}
                {error(f.key) ?? (read?.kind === 'ok' && (
                  <span className="hint">= {formatQuantity(read, f.unit!)}{read.note ? ` (${read.note})` : ''}</span>
                ))}
              </label>
            );
          })}

          <label>
            <span>Encapsulamento</span>
            <input value={draft.package} list="o-package" autoComplete="off" onChange={(e) => patch({ package: e.target.value })} />
            <datalist id="o-package">{packages.map((p) => <option key={p} value={p} />)}</datalist>
          </label>
          <label>
            <span>Quantidade</span>
            <input inputMode="numeric" value={draft.quantity} autoComplete="off" onChange={(e) => patch({ quantity: e.target.value })} {...aria('quantity')} />
            {error('quantity')}
          </label>

          <label className="wide">
            <span>Avisar quando chegar a <small>vazio usa o limite geral, {lowLimit}</small></span>
            <input inputMode="numeric" value={draft.lowLimit} placeholder={String(lowLimit)} autoComplete="off" onChange={(e) => patch({ lowLimit: e.target.value })} {...aria('lowLimit')} />
            {error('lowLimit')}
          </label>

          <label className="wide">
            <span>Link do datasheet</span>
            <input type="url" value={draft.datasheetUrl} placeholder="https://" autoComplete="off" onChange={(e) => patch({ datasheetUrl: e.target.value })} {...aria('datasheetUrl')} />
            {error('datasheetUrl')}
          </label>
          <label className="wide">
            <span>Observações</span>
            <textarea rows={2} value={draft.notes} onChange={(e) => patch({ notes: e.target.value })} />
          </label>

          <fieldset className="wide">
            <legend>Campos livres</legend>
            {draft.extras.map((x, i) => {
              const set = (p: Partial<typeof x>) => patch({ extras: draft.extras.map((e, j) => (j === i ? { ...e, ...p } : e)) });
              return (
                <div className="extra" key={i}>
                  <input aria-label={`Nome do campo livre ${i + 1}`} placeholder="Nome" value={x.name} onChange={(e) => set({ name: e.target.value })} />
                  <input aria-label={`Valor do campo livre ${i + 1}`} placeholder="Valor" value={x.value} onChange={(e) => set({ value: e.target.value })} />
                  <button type="button" className="icon" aria-label={`Remover campo livre ${i + 1}`} onClick={() => patch({ extras: draft.extras.filter((_, j) => j !== i) })}>✕</button>
                </div>
              );
            })}
            {error('extras')}
            <button type="button" className="link" onClick={() => patch({ extras: [...draft.extras, { name: '', value: '' }] })}>+ Adicionar campo</button>
          </fieldset>
        </div>

        <ServerError />
        <footer className="dialog-foot">
          {duplicate ? (
            <div className="notice warn" role="alert">
              <p>Este componente já existe com {duplicate.quantity} un. O que fazer com a quantidade {draft.quantity.trim()}?</p>
              <div className="row">
                <button type="button" autoFocus onClick={() => void submit(duplicate.again, 'somar')}>Somar ({duplicate.quantity + Number(draft.quantity)})</button>
                <button type="button" onClick={() => void submit(duplicate.again, 'substituir')}>Substituir ({Number(draft.quantity)})</button>
                <button type="button" onClick={() => void submit(duplicate.again, 'separado')}>Manter separado</button>
              </div>
            </div>
          ) : (
            <>
              <span role="status" className="hint">{saved}</span>
              {mode === 'novo' && <button type="button" onClick={() => void submit(true)}>Salvar e adicionar outro</button>}
              <button type="submit" className="primary">{mode === 'rascunho' ? 'Aplicar' : 'Salvar'}</button>
            </>
          )}
        </footer>
      </form>
    </Dialog>
  );
}
