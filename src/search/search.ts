import { ALIAS_TYPES, FIELDS, mounting, typeDef } from '../domain/catalog';
import { compareByValue, type Component } from '../domain/component';
import { compact, normalize } from '../domain/text';
import { candidates, sameValue, type Quantity, type Unit } from '../domain/units';

type Op = ':' | '=' | '>' | '<' | '>=' | '<=';

interface Term {
  raw: string;
  negated: boolean;
  /** Presente em termos como `tensao>=25`. */
  field?: { name: string; op: Op; value: string };
}

export interface SearchResult {
  items: Component[];
  /** Verdadeiro quando nada bateu e os resultados são só parecidos. */
  approximate: boolean;
  warnings: string[];
}

interface Doc {
  ref: string;
  pkg: string;
  words: string[];
  compacts: string[];
  labels: string[];
}

const docs = new WeakMap<Component, Doc>();
const splitWords = (s: string) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean);

function docOf(c: Component): Doc {
  let doc = docs.get(c);
  if (doc) return doc;
  const def = typeDef(c.type);
  // Valores numéricos ficam fora do texto: "25V" não deve achar "125V".
  const texts = [
    ...Object.values(c.specs).filter((v) => typeof v === 'string'),
    ...c.extras.flatMap((e) => [e.name, e.value]),
    c.package,
    mounting(c.package),
    c.notes,
  ].filter(Boolean);
  doc = {
    ref: compact(c.reference),
    pkg: compact(c.package),
    words: [...def.aliases, c.reference, ...texts].flatMap(splitWords),
    compacts: texts.map(compact),
    labels: def.fields.filter((f) => c.specs[f.key] !== undefined).flatMap((f) => splitWords(f.label)),
  };
  docs.set(c, doc);
  return doc;
}

function textScore(token: string, c: Component): number {
  const t = normalize(token);
  const k = compact(token);
  if (!k) return 0;
  const d = docOf(c);
  if (d.ref === k) return 100;
  const types = ALIAS_TYPES.get(t);
  if (types) return types.has(c.type) ? 60 : d.words.includes(t) ? 20 : 0;
  if (d.ref.startsWith(k)) return 80;
  if (k.length >= 2 && d.ref.includes(k)) return 50;
  if (d.words.some((w) => w.startsWith(t)) || d.pkg.startsWith(k) || d.compacts.some((w) => w.startsWith(k))) return 30;
  if (k.length >= 4 && d.compacts.some((w) => w.includes(k))) return 15;
  return d.labels.some((w) => w.startsWith(t)) ? 5 : 0;
}

function memoCandidates() {
  const memo = new Map<string, number[]>();
  return (text: string, unit: Unit) => {
    const key = `${unit}|${text}`;
    let r = memo.get(key);
    if (!r) memo.set(key, (r = candidates(text, unit)));
    return r;
  };
}
type Read = ReturnType<typeof memoCandidates>;

const contains = (q: Quantity, v: number) =>
  q.max === undefined ? sameValue(q.base, v) : v >= q.base * (1 - 1e-6) && v <= q.max * (1 + 1e-6);

function valueScore(token: string, c: Component, read: Read): number {
  if (!/\d/.test(token)) return 0;
  for (const [key, q] of Object.entries(c.specs)) {
    const unit = FIELDS[key]?.unit;
    if (unit && typeof q === 'object' && read(token, unit).some((v) => contains(q, v))) return 70;
  }
  return 0;
}

function compare(q: { base: number; max?: number }, op: Op, v: number): boolean {
  const high = q.max ?? q.base;
  switch (op) {
    case '>': return high > v && !sameValue(high, v);
    case '<': return q.base < v && !sameValue(q.base, v);
    case '>=': return high > v || sameValue(high, v);
    case '<=': return q.base < v || sameValue(q.base, v);
    default: return contains({ ...q, raw: '' }, v);
  }
}

/** "1..10k": o limite sem unidade herda o sufixo do outro. */
function splitRange(value: string): [string, string] | null {
  const m = /^(.*?)\.\.(.*)$/.exec(value);
  if (!m) return null;
  const low = m[1]!;
  const high = m[2]!;
  const suffix = /[a-zΩµ%]+$/i.exec(high)?.[0] ?? '';
  return [/^[\d.,]+$/.test(low) ? low + suffix : low, high];
}

function numericMatch(q: { base: number; max?: number }, op: Op, value: string, read: (s: string) => number[]): boolean {
  const range = splitRange(value);
  if (range) {
    const [low, high] = [read(range[0])[0], read(range[1])[0]];
    if (low === undefined && high === undefined) return false;
    return (low === undefined || compare(q, '>=', low)) && (high === undefined || compare(q, '<=', high));
  }
  const values = read(value);
  if (op === ':' || op === '=') return values.some((v) => compare(q, op, v));
  return values[0] !== undefined && compare(q, op, values[0]);
}

type Target = { kind: 'quantity' | 'type' | 'reference' | 'package' | 'notes' | 'datasheet' } | { kind: 'spec'; keys: string[] } | { kind: 'extra' };

const FIXED: [RegExp, 'quantity' | 'type' | 'reference' | 'package' | 'notes' | 'datasheet'][] = [
  [/^(qtd|quantidade|qtde|estoque)$/, 'quantity'],
  [/^tipo$/, 'type'],
  [/^(ref|referencia)$/, 'reference'],
  [/^(enc|encapsulamento|pacote|package)$/, 'package'],
  [/^(obs|observacao|observacoes|notas?)$/, 'notes'],
  [/^datasheet$/, 'datasheet'],
];

function resolveField(name: string, items: Component[]): Target | null {
  const n = normalize(name);
  const fixed = FIXED.find(([re]) => re.test(n));
  if (fixed) return { kind: fixed[1] };
  const keys = Object.values(FIELDS)
    .filter((f) => n.length >= 3 && (normalize(f.key).startsWith(n) || compact(f.label).startsWith(compact(n))))
    .map((f) => f.key);
  if (keys.length) return { kind: 'spec', keys };
  return items.some((c) => c.extras.some((e) => compact(e.name) === compact(n))) ? { kind: 'extra' } : null;
}

function fieldScore(term: Term, target: Target, c: Component, read: Read): number {
  const { name, op, value } = term.field!;
  const text = (s: string) =>
    (op === '=' ? compact(s) === compact(value) : compact(s).includes(compact(value))) && s !== '' ? 60 : 0;
  switch (target.kind) {
    case 'quantity':
      return numericMatch({ base: c.quantity }, op, value, (s) => (/^\d+$/.test(s) ? [Number(s)] : [])) ? 60 : 0;
    case 'type': {
      const types = ALIAS_TYPES.get(normalize(value));
      return types ? (types.has(c.type) ? 60 : 0) : typeDef(c.type).aliases.some((a) => a.startsWith(normalize(value))) ? 60 : 0;
    }
    case 'reference': return text(c.reference);
    case 'package': return text(c.package) || (mounting(c.package) === normalize(value) ? 60 : 0);
    case 'notes': return text(c.notes);
    case 'datasheet': return text(c.datasheetUrl);
    case 'extra': return c.extras.some((e) => compact(e.name) === compact(name) && text(e.value)) ? 60 : 0;
    case 'spec':
      return target.keys.some((key) => {
        const v = c.specs[key];
        if (v === undefined) return false;
        const unit = FIELDS[key]!.unit;
        return typeof v === 'string' || !unit ? text(String(v)) > 0 : numericMatch(v, op, value, (s) => read(s, unit));
      })
        ? 60
        : 0;
  }
}

const UNIT_WORD = '(?:[pnuµμmkMG]?(?:f|h|v|a|w|hz|ohms?|Ω|ah)|mm|%|k)';
const JOIN = new RegExp(`(\\d)\\s+(?=${UNIT_WORD}(?:\\s|$))`, 'gi');

/** "100 nF" vira "100nF". */
export const joinUnits = (s: string) => s.replace(JOIN, '$1');

export function parseQuery(query: string): Term[] {
  const text = joinUnits(query)
    .replace(/\s*(>=|<=|[><=])\s*/g, '$1')
    .replace(/([a-zà-ú]):\s+/gi, '$1:');
  return (text.match(/-?[^\s":<>=]+(?:>=|<=|[:=<>])"[^"]*"?|-?"[^"]*"?|\S+/g) ?? []).flatMap((part) => {
    const negated = part.length > 1 && part.startsWith('-');
    const raw = (negated ? part.slice(1) : part).replace(/"/g, '');
    if (!raw || raw === '-') return [];
    const m = part.includes('"') && /^-?"/.test(part) ? null : /^([a-zà-ú_]+)(>=|<=|[:=<>])(.*)$/i.exec(raw);
    if (m && !m[3]!.startsWith('//')) {
      // Termo ainda sendo digitado, como "tensao>=".
      return m[3] ? [{ raw, negated, field: { name: m[1]!, op: m[2] as Op, value: m[3] } }] : [];
    }
    return [{ raw, negated }];
  });
}

/** Distância de edição de no máximo 1, contando troca de letras vizinhas. */
export function within1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return (
    ra.slice(1) === rb.slice(1) ||
    ra.slice(1) === rb ||
    ra === rb.slice(1) ||
    (ra.length > 1 && ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2))
  );
}

function fuzzyScore(token: string, c: Component): number {
  const k = compact(token);
  if (k.length < 4 || /^[\d.,/]+[a-zΩµ%]+$/i.test(token)) return 0;
  const d = docOf(c);
  if ([-1, 0, 1].some((n) => within1(k, d.ref.slice(0, k.length + n)))) return 40;
  return d.words.some((w) => w.length >= 4 && within1(k, w)) ? 20 : 0;
}

export function search(items: Component[], query: string): SearchResult {
  const terms = parseQuery(query);
  if (!terms.length) return { items: [...items].sort(compareByType), approximate: false, warnings: [] };

  const read = memoCandidates();
  const warnings: string[] = [];
  const targets = new Map<Term, Target>();
  for (const t of terms) {
    if (!t.field) continue;
    const target = resolveField(t.field.name, items);
    if (target) targets.set(t, target);
    else warnings.push(`Campo “${t.field.name}” não existe; busquei como texto.`);
  }

  const run = (fuzzy: boolean) => {
    const hits: { c: Component; score: number }[] = [];
    next: for (const c of items) {
      let total = 0;
      for (const t of terms) {
        const target = targets.get(t);
        let score = target ? fieldScore(t, target, c, read) : Math.max(textScore(t.raw, c), valueScore(t.raw, c, read));
        if (t.negated) {
          if (score > 0) continue next;
          continue;
        }
        if (!score && fuzzy && !target) score = fuzzyScore(t.raw, c);
        if (!score) continue next;
        total += score;
      }
      hits.push({ c, score: total });
    }
    return hits.sort((a, b) => b.score - a.score || compareByType(a.c, b.c)).map((h) => h.c);
  };

  const exact = run(false);
  if (exact.length) return { items: exact, approximate: false, warnings };
  const similar = run(true);
  return { items: similar, approximate: similar.length > 0, warnings };
}

export function compareByType(a: Component, b: Component): number {
  if (a.type !== b.type) return typeDef(a.type).label.localeCompare(typeDef(b.type).label, 'pt-BR');
  return compareByValue(a, b);
}
