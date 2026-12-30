// Compara a lista de materiais com o estoque (docs/DESIGN-v2.md, seção 6).
// Na dúvida, a linha pede confirmação: nada é dado como "tem" por suposição.
import { parseLine } from '../batch/parse';
import { FIELDS, mounting, typeDef, type ComponentType } from '../domain/catalog';
import { hasIdentity, type Component, type Extra } from '../domain/component';
import { compact, normalize } from '../domain/text';
import { formatQuantity, parseField, sameValue, type Quantity } from '../domain/units';
import type { Material } from './markdown';

export type LineStatus = 'tem' | 'parcial' | 'falta' | 'confirmar' | 'ignorada';

/** O que o usuário decidiu para uma linha: as peças que servem ou "não controlar". */
export type Choice = { ignore: true } | { ignore: false; components: string[] };
export type Choices = Map<string, Choice>;

export interface LineResult extends Material {
  status: LineStatus;
  /** Unidades pedidas, já multiplicadas pelo número de montagens. */
  needed: number;
  /** O que sai do estoque, na ordem de uso. */
  picks: { id: string; amount: number }[];
  /** Peças que servem, mesmo sem unidades no momento. */
  serves: string[];
  /** Peças que podem servir, com o motivo da dúvida. */
  options: { id: string; reasons: string[] }[];
  manual: boolean;
  /** Dúvidas sobre o próprio texto da linha. */
  problems: string[];
  /** Trecho do texto que não entrou na comparação. */
  unread: string;
}

interface Wanted {
  label: string;
  text: string;
  /** Leituras possíveis; mais de uma quando o texto é ambíguo. */
  values: { base: number; max?: number }[];
}

interface Request {
  type: ComponentType | '';
  reference: string;
  package: string;
  extras: Extra[];
  specs: Map<string, Wanted>;
  problems: string[];
  unread: string;
}

const requests = new Map<string, Request>();

function readRequest(text: string): Request {
  const known = requests.get(text);
  if (known) return known;
  // A quantidade tem coluna própria: com "x1" na frente, nenhum número do texto é tomado por ela.
  const { draft, doubt } = parseLine(`x1 ${text}`);
  const problems = doubt ? [doubt.replace('; deixei como texto', '')] : [];
  const specs = new Map<string, Wanted>();
  const def = draft.type ? typeDef(draft.type) : null;
  for (const f of def?.fields ?? []) {
    const value = draft.specs[f.key]?.trim();
    if (!value) continue;
    const label = f.label.toLowerCase();
    if (!f.unit) {
      specs.set(f.key, { label, text: value, values: [] });
      continue;
    }
    const r = parseField(value, f.unit, f.range);
    if (r.kind === 'error') problems.push(`${f.label}: não entendi “${value}”.`);
    else if (r.kind === 'ambiguous') {
      problems.push(`${f.label}: “${value}” pode ser ${r.options.map((o) => o.label).join(' ou ')}.`);
      specs.set(f.key, { label, text: value, values: r.options });
    } else specs.set(f.key, { label, text: value, values: [{ base: r.base, ...(r.max === undefined ? {} : { max: r.max }) }] });
  }
  if (def && !hasIdentity(draft)) problems.push(`O projeto não informa ${def.primary === 'reference' ? 'a referência' : FIELDS[def.primary]!.label.toLowerCase()}.`);
  const request: Request = { type: draft.type, reference: draft.reference.trim(), package: draft.package, extras: draft.extras, specs, problems, unread: draft.notes };
  if (requests.size > 5000) requests.clear();
  requests.set(text, request);
  return request;
}

/** Nulo: não serve. Texto vazio: serve. Texto: pode servir, com a dúvida. */
type Verdict = string | null;

/** O que sobra de `text` depois das primeiras `count` letras e números. */
function tail(text: string, count: number): string {
  const s = normalize(text);
  let i = 0;
  for (let n = 0; n < count && i < s.length; i++) if (/[a-z0-9]/.test(s[i]!)) n++;
  return s.slice(i);
}

/** "LM35" não é o começo de "LM358": um número cortado no meio é outra peça. */
const cutsNumber = (whole: string, part: string, at: number) =>
  (/\d/.test(part[0]!) && /\d/.test(whole[at - 1] ?? '')) || (/\d/.test(part.at(-1)!) && /\d/.test(whole[at + part.length] ?? ''));

export function compareReference(wanted: string, have: string): Verdict {
  const [w, h] = [compact(wanted), compact(have)];
  if (!w || !h) return null;
  if (w === h) return '';
  if (h.startsWith(w) && !cutsNumber(h, w, 0) && /^[a-z]{1,4}$/.test(tail(have, w.length))) return '';
  const [long, short] = h.length > w.length ? [h, w] : [w, h];
  const at = long.indexOf(short);
  return at >= 0 && short.length >= 3 && !cutsNumber(long, short, at) ? `referência ${have}` : null;
}

const MAXIMUM = new Set(['tensao', 'corrente', 'potencia']);
/** Nestes tipos, a tensão é a de uso, e não a máxima suportada. */
const NOMINAL = new Set<ComponentType>(['fonte', 'sensor', 'modulo', 'motor']);
const EXACT = new Set(['tensaoSaida', 'tensaoBobina']);

function compareNumber(key: string, type: ComponentType, zener: boolean, want: { base: number; max?: number }, have: Quantity): 'serve' | 'dúvida' | 'não' {
  const [low, high] = [want.base, want.max ?? want.base];
  const top = have.max ?? have.base;
  const equal = sameValue(low, have.base) && sameValue(high, top);
  if (equal) return 'serve';
  const inside = (have.base < low || sameValue(have.base, low)) && (top > high || sameValue(top, high));
  if (key === typeDef(type).primary || EXACT.has(key) || (key === 'tensao' && zener)) return inside ? 'dúvida' : 'não';
  if (MAXIMUM.has(key) && !(key === 'tensao' && NOMINAL.has(type)) && !(key === 'corrente' && type === 'motor')) return top > high || sameValue(top, high) ? 'serve' : 'não';
  if (key === 'tolerancia') return have.base < low ? 'serve' : 'dúvida';
  return inside ? 'serve' : 'dúvida';
}

interface Fit {
  reasons: string[];
  /** Folga em relação ao pedido: a menor é usada primeiro. */
  slack: number;
}

const isZener = (v: unknown) => typeof v === 'string' && compact(v) === 'zener';

function fit(r: Request, c: Component): Fit | null {
  const reasons: string[] = [];
  let slack = 0;
  const def = typeDef(c.type);

  let sameRef = false;
  if (r.reference) {
    const verdict = c.reference ? compareReference(r.reference, c.reference) : def.primary === 'reference' || !r.type ? null : 'cadastro sem referência';
    if (verdict === null) return null;
    if (verdict) reasons.push(verdict);
    else {
      sameRef = true;
      if (compact(r.reference) !== compact(c.reference)) slack += 0.01;
    }
  } else if (!r.type) return null;
  if (r.type && r.type !== c.type) {
    // A mesma referência pode estar cadastrada com outro tipo, como um sensor guardado como módulo.
    if (!sameRef) return null;
    reasons.push(`cadastrada como ${def.label.toLowerCase()}`);
  }

  if (r.type === c.type) {
    const zener = isZener(r.specs.get('subtipo')?.text) || isZener(c.specs.subtipo);
    for (const [key, want] of r.specs) {
      // A função é só uma descrição: "timer" e "temporizador" são a mesma peça.
      if (key === 'funcao') continue;
      const have = c.specs[key];
      if (have === undefined) {
        // Com a referência igual, o que não foi cadastrado não muda a peça.
        if (!sameRef) reasons.push(`cadastro sem ${want.label}`);
        continue;
      }
      if (typeof have === 'string') {
        if (compact(have) === compact(want.text)) continue;
        if (key === 'subtipo' && def.primary === 'subtipo') return null;
        reasons.push(`${want.label}: ${have}`);
        continue;
      }
      const unit = FIELDS[key]!.unit!;
      const results = want.values.map((v) => compareNumber(key, c.type, zener, v, have));
      if (results.includes('serve')) {
        const v = want.values[results.indexOf('serve')]!;
        const [a, b] = [v.max ?? v.base, have.max ?? have.base];
        if (a > 0 && b > 0) slack += Math.abs(Math.log2(b / a));
        continue;
      }
      if (!results.includes('dúvida') && !sameRef) return null;
      reasons.push(`${want.label}: ${formatQuantity(have, unit)}`);
    }
    for (const x of r.extras) {
      const own = c.extras.find((e) => compact(e.name) === compact(x.name));
      if (own && compact(own.value) === compact(x.value)) continue;
      reasons.push(own ? `${own.name}: ${own.value}` : `cadastro sem ${x.name}`);
    }
  }

  // Entre peças que servem igual, a de cadastro mais parecido com o pedido vem antes da que tem algo a mais.
  slack += 0.001 * Object.keys(c.specs).filter((key) => !r.specs.has(key)).length;

  if (r.package) {
    const [w, h] = [compact(r.package), compact(c.package)];
    if (!h) reasons.push('cadastro sem encapsulamento');
    else if (w !== h && !(['smd', 'pth'].includes(w) && mounting(c.package) === w)) reasons.push(`encapsulamento ${c.package}`);
  }
  return { reasons, slack };
}

export function compareProject(materials: Material[], items: Component[], choices: Choices, units = 1): LineResult[] {
  const byId = new Map(items.map((c) => [c.id, c]));
  const left = new Map(items.map((c) => [c.id, c.quantity]));

  const take = (ids: string[], needed: number) => {
    const picks: LineResult['picks'] = [];
    for (const id of ids) {
      const amount = Math.min(left.get(id)!, needed);
      if (amount <= 0) continue;
      picks.push({ id, amount });
      left.set(id, left.get(id)! - amount);
      needed -= amount;
    }
    return picks;
  };

  const compareLine = (m: Material, chosen: string[] | null): LineResult => {
    const r = readRequest(m.text);
    const needed = (m.quantity ?? 0) * units;
    const problems = m.quantity === null ? [m.quantityText ? `Não entendi a quantidade “${m.quantityText}”.` : 'A quantidade não foi informada.'] : [];
    const result: LineResult = { ...m, status: 'falta', needed, picks: [], serves: [], options: [], manual: chosen !== null, problems, unread: r.unread };

    const fits = items
      .flatMap((c) => {
        const f = fit(r, c);
        return f ? [{ id: c.id, quantity: c.quantity, ...f, reasons: f.reasons }] : [];
      })
      .sort((a, b) => a.reasons.length - b.reasons.length || a.slack - b.slack || b.quantity - a.quantity);

    if (chosen) {
      // A escolha do usuário vale mais que a comparação e que as dúvidas do texto.
      result.serves = chosen;
      result.options = fits.filter((f) => !chosen.includes(f.id)).map(({ id, reasons }) => ({ id, reasons }));
    } else {
      problems.push(...r.problems);
      const sure = r.problems.length ? [] : fits.filter((f) => !f.reasons.length);
      result.serves = sure.map((f) => f.id);
      result.options = fits.filter((f) => !sure.includes(f)).map(({ id, reasons }) => ({ id, reasons }));
    }
    if (m.quantity === null) return { ...result, status: 'confirmar' };

    result.picks = take(result.serves, needed);
    const found = result.picks.reduce((n, p) => n + p.amount, 0);
    const doubtful = !chosen && result.options.some((o) => left.get(o.id)! > 0);
    result.status = found >= needed ? 'tem' : found > 0 ? 'parcial' : doubtful ? 'confirmar' : 'falta';
    return result;
  };

  // As linhas com peça escolhida reservam primeiro, para que outra linha não a use antes.
  const results: LineResult[] = [];
  const decided = materials.map((m) => {
    const choice = choices.get(m.key);
    if (!choice || choice.ignore) return choice?.ignore ? 'ignore' : null;
    const alive = choice.components.filter((id) => byId.has(id));
    return alive.length ? alive : null;
  });
  materials.forEach((m, i) => {
    const d = decided[i];
    if (d === 'ignore') {
      results[i] = { ...m, status: 'ignorada', needed: 0, picks: [], serves: [], options: [], manual: true, problems: [], unread: '' };
    } else if (d) results[i] = compareLine(m, d);
  });
  materials.forEach((m, i) => {
    results[i] ??= compareLine(m, null);
  });
  return results;
}

/** Dá para montar agora: nenhuma linha em falta ou em dúvida, e ao menos uma sai do estoque. */
export const isReady = (lines: LineResult[]) =>
  lines.some((l) => l.status === 'tem') && lines.every((l) => l.status === 'tem' || l.status === 'ignorada');

/** Total de cada peça, somando as linhas que usam a mesma. */
export function totals(lines: LineResult[]): { id: string; amount: number }[] {
  const sum = new Map<string, number>();
  for (const p of lines.flatMap((l) => l.picks)) sum.set(p.id, (sum.get(p.id) ?? 0) + p.amount);
  return [...sum].map(([id, amount]) => ({ id, amount }));
}
