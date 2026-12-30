import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { PACKAGES, TYPES, typeDef, type ComponentType } from '../domain/catalog';
import { emptyDraft, headline, validateDraft, type Component, type Draft } from '../domain/component';
import { reviewRows, type DupAction } from '../domain/review';
import { formatQuantity, parseField } from '../domain/units';
import { Icon } from './icons';
import { Part } from './Part';
import { Dialog, ServerError } from './parts';
import { useStock } from './store';

const PLACEHOLDER: Record<string, string> = {
  resistencia: '4k7', capacitancia: '100nF', indutancia: '10uH', frequencia: '16MHz', tensao: '25V', corrente: '500mA',
  potencia: '1/4W', tolerancia: '5%', capacidade: '2200mAh', passo: '2,54mm', tensaoAlimentacao: '4,5-15V',
  tensaoSaida: '5V', tensaoBobina: '5V', tensaoDireta: '2V', tamanho: '5mm', resolucao: '128x64', vias: '2 vias',
};

/** A peça como está preenchida até agora, para o desenho. O que ainda não foi entendido fica de fora. */
function sketch(draft: Draft): Component | null {
  if (!draft.type) return null;
  const specs: Component['specs'] = {};
  for (const f of typeDef(draft.type).fields) {
    const text = draft.specs[f.key]?.trim();
    if (!text) continue;
    const known = draft.resolved[f.key];
    const read = !f.unit ? null : known?.raw.trim() === text ? { kind: 'ok' as const, ...known } : parseField(text, f.unit, f.range);
    if (!read) specs[f.key] = text;
    else if (read.kind === 'ok') specs[f.key] = { base: read.base, ...(read.max === undefined ? {} : { max: read.max }), raw: text };
  }
  return {
    id: '', type: draft.type, reference: draft.reference.trim(), specs, extras: [], package: draft.package.trim(), datasheetUrl: '',
    quantity: 0, lowLimit: null, notes: '', createdAt: '', updatedAt: '', version: 0,
  };
}

export function ComponentForm({ title, initial, others, mode, page = false, onDirty, onSubmit, onClose }: {
  title: string;
  initial: Draft;
  /** Itens com que comparar para achar duplicados. */
  others: Component[];
  /** `rascunho` devolve o que foi digitado, sem procurar duplicados. */
  mode: 'novo' | 'editar' | 'rascunho';
  /** Em página inteira, com o desenho ao lado; sem isso, abre em uma janela. */
  page?: boolean;
  /** Avisa quando há algo digitado e não salvo. */
  onDirty?: (dirty: boolean) => void;
  onSubmit: (draft: Draft, action?: DupAction) => Promise<boolean> | boolean;
  onClose: () => void;
}) {
  const { lowLimit } = useStock();
  const [draft, setDraft] = useState(initial);
  /** O que já está salvo, ou o ponto de partida: diferente disso, há o que perder. */
  const [base, setBase] = useState(initial);
  const form = useRef<HTMLFormElement>(null);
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

  const dirty = JSON.stringify(draft) !== JSON.stringify(base);
  useEffect(() => onDirty?.(dirty), [dirty, onDirty]);
  const discard = () => !dirty || window.confirm('Descartar o que foi preenchido?');
  const close = () => {
    if (discard()) onClose();
  };
  const restart = (next: Draft, message = '') => {
    setDraft(next);
    setBase(next);
    setDuplicate(null);
    setTried(false);
    setSaved(message);
    setRound((n) => n + 1);
  };

  async function submit(again: boolean, action?: DupAction) {
    setTried(true);
    if (issues.length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
      return;
    }
    if (mode !== 'rascunho' && !action) {
      const [state] = reviewRows([{ id: '', source: '', draft, include: true }], others);
      if (state?.duplicateOf) return setDuplicate({ quantity: state.duplicateOf.quantity, again });
    }
    if (!(await onSubmit(draft, action))) return;
    if (!again) return onClose();
    restart({ ...emptyDraft(draft.type), package: draft.package }, 'Salvo. Pode cadastrar o próximo.');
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

  const basics = (
    <>
      <label className="wide">
        <span className="req">Tipo</span>
        <select autoFocus={!draft.type} value={draft.type} onChange={(e) => patch({ type: e.target.value as ComponentType })} {...aria('type')}>
          <option value="" disabled>Escolha…</option>
          {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        {error('type')}
      </label>

      <label className="wide">
        <span className={def?.primary === 'reference' ? 'req' : ''}>Referência {def && def.primary !== 'reference' && <small>opcional</small>}</span>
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
        <span className="req">Quantidade</span>
        <input inputMode="numeric" value={draft.quantity} autoComplete="off" onChange={(e) => patch({ quantity: e.target.value })} {...aria('quantity')} />
        {error('quantity')}
      </label>
    </>
  );
  const more = (
    <>
      <label className="half">
        <span>Avisar quando chegar a</span>
        <input inputMode="numeric" value={draft.lowLimit} placeholder={String(lowLimit)} autoComplete="off" onChange={(e) => patch({ lowLimit: e.target.value })} {...aria('lowLimit')} />
        {error('lowLimit') ?? <span className="hint">Vazio usa o limite geral, {lowLimit}.</span>}
      </label>
      <label className="half">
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
    </>
  );
  const conflict = duplicate && (
    <div className="notice warn" role="alert">
      <p>Este componente já existe com {duplicate.quantity} un. O que fazer com a quantidade {draft.quantity.trim()}?</p>
      <div className="row">
        <button type="button" autoFocus onClick={() => void submit(duplicate.again, 'somar')}>Somar ({duplicate.quantity + Number(draft.quantity)})</button>
        <button type="button" onClick={() => void submit(duplicate.again, 'substituir')}>Substituir ({Number(draft.quantity)})</button>
        <button type="button" onClick={() => void submit(duplicate.again, 'separado')}>Manter separado</button>
      </div>
    </div>
  );

  if (!page) {
    return (
      <Dialog title={title} onClose={close} className="sheet form">
        <form ref={form} key={round} onSubmit={onForm} noValidate>
          <div className="dialog-body fields">{basics}{more}</div>
          <ServerError />
          <footer className="dialog-foot">{conflict || <button type="submit" className="primary">{mode === 'rascunho' ? 'Aplicar' : 'Salvar'}</button>}</footer>
        </form>
      </Dialog>
    );
  }
  const part = sketch(draft);
  const shown = part && headline(part);
  return (
    <form ref={form} key={round} className="component-form" aria-label={title} onSubmit={onForm} noValidate>
      <section className="card">
        <h2><Icon name="info" />Informações básicas</h2>
        <div className="fields">{basics}</div>
      </section>
      <section className="card preview">
        <h2><Icon name="image" />Ilustração</h2>
        {part ? <Part item={part} /> : <div className="pic none"><Icon name="chip" /></div>}
        <p className="caption">
          {part ? <><strong>{typeDef(part.type).label}{shown!.title !== 'Sem referência' && ` ${shown!.title}`}</strong>{shown!.rest && <span className="muted">{shown!.rest}</span>}</> : <span className="muted">Escolha o tipo para ver o desenho da peça.</span>}
        </p>
        <p className="tip">O desenho acompanha o que você preenche. O que falta aparece como na peça mais comum.</p>
      </section>
      <section className="card">
        <h2><Icon name="layers" />Informações adicionais</h2>
        <div className="fields">{more}</div>
      </section>
      <div className="save-bar">
        <ServerError />
        {conflict}
        {saved && <div className="notice good" role="status"><p>{saved}</p></div>}
        <div className="row">
          <button type="button" className="outline" disabled={!dirty} onClick={() => discard() && restart(initial)}><Icon name="reset" />{mode === 'novo' ? 'Limpar' : 'Desfazer alterações'}</button>
          {mode === 'novo' && <button type="button" className="outline" onClick={() => void submit(true)}><Icon name="plus" />Salvar e adicionar outro</button>}
          <button type="submit" className="primary"><Icon name="save" />{mode === 'novo' ? 'Salvar componente' : 'Salvar alterações'}</button>
        </div>
      </div>
    </form>
  );
}
