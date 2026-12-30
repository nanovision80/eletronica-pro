import { FIELDS, typeDef, type ComponentType } from './catalog';
import { normalize } from './text';
import { formatQuantity, parseField, type Quantity, type ValueOption } from './units';

export interface Extra {
  name: string;
  value: string;
}

export interface Component {
  id: string;
  type: ComponentType;
  reference: string;
  specs: Record<string, Quantity | string>;
  extras: Extra[];
  package: string;
  datasheetUrl: string;
  quantity: number;
  /** Limite próprio de estoque baixo; nulo usa o geral. */
  lowLimit: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** Muda a cada gravação; detecta edições feitas em outro aparelho. */
  version: number;
}

export type ComponentData = Omit<Component, 'id' | 'createdAt' | 'updatedAt' | 'version'>;

/** O que o usuário digitou, antes da validação. Usado por formulário, lote e importação. */
export interface Draft {
  type: ComponentType | '';
  reference: string;
  specs: Record<string, string>;
  /** Leituras já confirmadas. Valem enquanto o texto do campo for igual a `raw`. */
  resolved: Record<string, Quantity>;
  extras: Extra[];
  package: string;
  datasheetUrl: string;
  quantity: string;
  lowLimit: string;
  notes: string;
}

export interface Issue {
  field: string;
  kind: 'error' | 'ambiguous' | 'pending';
  message: string;
  options?: ValueOption[];
}

export function emptyDraft(type: ComponentType | '' = ''): Draft {
  return { type, reference: '', specs: {}, resolved: {}, extras: [], package: '', datasheetUrl: '', quantity: '', lowLimit: '', notes: '' };
}

export function toDraft(c: ComponentData): Draft {
  const draft = emptyDraft(c.type);
  for (const [key, value] of Object.entries(c.specs)) {
    if (typeof value === 'string') draft.specs[key] = value;
    else {
      draft.specs[key] = value.raw;
      draft.resolved[key] = value;
    }
  }
  return {
    ...draft,
    reference: c.reference,
    extras: c.extras.map((e) => ({ ...e })),
    package: c.package,
    datasheetUrl: c.datasheetUrl,
    quantity: String(c.quantity),
    lowLimit: c.lowLimit === null ? '' : String(c.lowLimit),
    notes: c.notes,
  };
}

export function isWebUrl(text: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(text).protocol);
  } catch {
    return false;
  }
}

/** Há referência ou valor principal suficiente para identificar a peça? */
export function hasIdentity(d: Draft): boolean {
  if (d.reference.trim()) return true;
  if (!d.type) return false;
  if (d.type === 'outro') return d.extras.some((e) => e.name.trim() && e.value.trim());
  const { primary } = typeDef(d.type);
  return primary !== 'reference' && Boolean(d.specs[primary]?.trim());
}

export function validateDraft(d: Draft): { data?: ComponentData; issues: Issue[] } {
  const issues: Issue[] = [];
  const specs: Component['specs'] = {};

  if (!d.type) issues.push({ field: 'type', kind: 'error', message: 'Escolha o tipo' });
  else {
    const def = typeDef(d.type);
    for (const f of def.fields) {
      const text = d.specs[f.key]?.trim();
      if (!text) continue;
      if (!f.unit) {
        specs[f.key] = text;
        continue;
      }
      const known = d.resolved[f.key];
      if (known && known.raw.trim() === text) {
        specs[f.key] = known;
        continue;
      }
      const r = parseField(text, f.unit, f.range);
      if (r.kind === 'ok') specs[f.key] = { base: r.base, ...(r.max === undefined ? {} : { max: r.max }), raw: text };
      else if (r.kind === 'ambiguous') {
        issues.push({ field: f.key, kind: 'ambiguous', message: `${f.label}: o que significa “${text}”?`, options: r.options });
      } else issues.push({ field: f.key, kind: 'error', message: `${f.label}: não entendi “${text}”` });
    }
    if (!hasIdentity(d)) {
      const what =
        d.type === 'outro' ? 'um campo livre' : def.primary === 'reference' ? '' : FIELDS[def.primary]!.label.toLowerCase();
      issues.push({
        field: 'reference',
        kind: 'error',
        message: what ? `Informe a referência ou ${what}` : 'Informe a referência',
      });
    }
  }

  const q = d.quantity.trim();
  if (q === '') issues.push({ field: 'quantity', kind: 'pending', message: 'Informe a quantidade' });
  else if (!/^\d{1,9}$/.test(q)) issues.push({ field: 'quantity', kind: 'error', message: 'A quantidade deve ser um número inteiro' });

  const limit = d.lowLimit.trim();
  if (limit && !/^\d{1,9}$/.test(limit)) {
    issues.push({ field: 'lowLimit', kind: 'error', message: 'O limite deve ser um número inteiro' });
  }

  const url = d.datasheetUrl.trim();
  if (url && !isWebUrl(url)) {
    issues.push({ field: 'datasheetUrl', kind: 'error', message: 'O datasheet deve começar com http:// ou https://' });
  }

  const extras = d.extras.map((e) => ({ name: e.name.trim(), value: e.value.trim() })).filter((e) => e.name || e.value);
  if (extras.some((e) => !e.name || !e.value)) {
    issues.push({ field: 'extras', kind: 'error', message: 'Preencha o nome e o valor de cada campo livre' });
  }

  if (issues.length || !d.type) return { issues };
  return {
    issues,
    data: {
      type: d.type,
      reference: d.reference.trim(),
      specs,
      extras,
      package: d.package.trim(),
      datasheetUrl: url,
      quantity: Number(q),
      lowLimit: limit ? Number(limit) : null,
      notes: d.notes.trim(),
    },
  };
}

/** Ainda há unidades, mas no limite ou abaixo dele. */
export function isLow(c: Pick<Component, 'quantity' | 'lowLimit'>, general: number): boolean {
  return c.quantity > 0 && c.quantity <= (c.lowLimit ?? general);
}

const roundKey = (n: number) => String(Number(n.toPrecision(6)));

/** Componentes com a mesma chave são o mesmo item do estoque. */
export function identityKey(c: ComponentData): string {
  const specs = Object.entries(c.specs)
    .map(([k, v]) => [
      k,
      typeof v === 'string' ? normalize(v) : roundKey(v.base) + (v.max === undefined ? '' : `..${roundKey(v.max)}`),
    ])
    .sort((a, b) => a[0]!.localeCompare(b[0]!));
  const extras = c.extras.map((e) => [normalize(e.name), normalize(e.value)]).sort((a, b) => a.join().localeCompare(b.join()));
  return JSON.stringify([c.type, normalize(c.reference).replace(/ /g, ''), specs, extras, normalize(c.package).replace(/[ -]/g, '')]);
}

export function specText(key: string, value: Quantity | string): string {
  const unit = FIELDS[key]?.unit;
  return typeof value === 'string' ? value : unit ? formatQuantity(value, unit) : value.raw;
}

/** Especificações na ordem do tipo, já formatadas. */
export function listSpecs(c: ComponentData): { key: string; label: string; text: string }[] {
  return typeDef(c.type).fields.flatMap((f) => {
    const v = c.specs[f.key];
    return v === undefined ? [] : [{ key: f.key, label: f.label, text: specText(f.key, v) }];
  });
}

/** Título curto do item, pelo dado que melhor o identifica, e o restante em uma linha. */
export function headline(c: ComponentData): { title: string; rest: string } {
  const { primary } = typeDef(c.type);
  const specs = listSpecs(c);
  const title = (primary === 'reference' ? c.reference : specs.find((s) => s.key === primary)?.text) || c.reference || specs[0]?.text || 'Sem referência';
  const rest = [title === c.reference ? '' : c.reference, ...specs.filter((s) => s.text !== title).map((s) => s.text), c.package];
  return { title, rest: rest.filter(Boolean).join(', ') };
}

export function describe(c: ComponentData): string {
  return [typeDef(c.type).label, c.reference, ...listSpecs(c).map((s) => s.text), c.package].filter(Boolean).join(' ');
}

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

/** Ordem natural: valor principal, depois referência. */
export function compareByValue(a: ComponentData, b: ComponentData): number {
  const main = (c: ComponentData) => {
    const p = typeDef(c.type).primary;
    return p === 'reference' ? c.reference : (c.specs[p] ?? '');
  };
  const [x, y] = [main(a), main(b)];
  if (typeof x === 'object' && typeof y === 'object') return x.base - y.base || collator.compare(a.reference, b.reference);
  if (typeof x === 'object') return -1;
  if (typeof y === 'object') return 1;
  return collator.compare(x, y) || collator.compare(a.reference, b.reference);
}

export const compareText = (a: string, b: string) => collator.compare(a, b);
