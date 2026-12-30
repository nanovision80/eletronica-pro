import { FIELDS, PACKAGE_PATTERN, TYPES, typeDef, type ComponentType, type TypeDef } from '../domain/catalog';
import { emptyDraft, hasIdentity, isWebUrl, type Draft } from '../domain/component';
import { compact, normalize } from '../domain/text';
import { hasExplicitUnit, parseField } from '../domain/units';
import { joinUnits } from '../search/search';

export interface ParsedLine {
  line: string;
  draft: Draft;
  /** Dúvida que o usuário precisa confirmar. */
  doubt?: string;
}

const aliasList = TYPES.flatMap((t) => t.aliases.map((a) => ({ alias: a, type: t.id })));
const hintList = TYPES.flatMap((t) => t.hints.map((h) => ({ hint: h, type: t.id })));

const COUNT_WORDS = 'un|und|unid|unids|unidades?|pcs?|pecas?|peças?|pçs?';
const EXPLICIT_QTY = new RegExp(`^(?:x(\\d+)|(\\d+)(?:x|${COUNT_WORDS})\\.?)$`, 'i');

const PAIR = /^([^\d\s=][^=]*)=(.+)$/;

function tokenize(line: string): string[] {
  const text = joinUnits(line.replace(/^\s*[-*•]\s+/, '').replace(/[;\t|]+|,\s+/g, ' '))
    .replace(new RegExp(`(\\d)\\s+(?=(?:${COUNT_WORDS})\\.?(?:\\s|$))`, 'gi'), '$1')
    .replace(/(^|\s)x\s+(\d+)(?=\s|$)/gi, '$1x$2')
    .replace(/(\d)\s+x$/i, '$1x');
  return (text.match(/[^\s"=]+="[^"]*"|"[^"]*"|\S+/g) ?? []).map((t) => t.replace(/"/g, ''));
}

function findAlias(tokens: string[], only?: ComponentType): { type: ComponentType; start: number; size: number } | null {
  for (let start = 0; start < tokens.length; start++) {
    for (let size = 3; size >= 1; size--) {
      if (start + size > tokens.length) continue;
      const phrase = normalize(tokens.slice(start, start + size).join(' '));
      const hit = aliasList.find((a) => a.alias === phrase && (!only || a.type === only));
      if (hit) return { type: hit.type, start, size };
    }
  }
  return null;
}

function inferType(tokens: string[]): ComponentType | '' {
  for (const t of tokens) {
    const hint = hintList.find((h) => h.hint === normalize(t));
    if (hint) return hint.type;
  }
  for (const t of tokens) {
    if (/^\d[\d.,]*[pnuµμm]?f$/i.test(t) || /^\d+[pnuµμ]\d*$/i.test(t)) return 'capacitor';
    if (/^\d[\d.,]*[nuµμm]?h$/i.test(t)) return 'indutor';
    if (/^\d[\d.,]*[km]?hz$/i.test(t)) return 'cristal';
    if (/^\d[\d.,]*[km]?(ohms?|Ω)$/i.test(t) || /^\d+[kr]\d*$/i.test(t)) return 'resistor';
  }
  return '';
}

/** Casa até três palavras seguidas com uma opção do tipo, como "alto brilho". */
function matchOption(def: TypeDef, tokens: string[], filled: Draft['specs']): { key: string; value: string; size: number } | null {
  for (let size = Math.min(3, tokens.length); size >= 1; size--) {
    const phrase = compact(tokens.slice(0, size).join(' '));
    if (!phrase) continue;
    for (const f of def.fields) {
      if (filled[f.key]) continue;
      const hit = f.options.find((o) => [o.value, ...(o.aliases ?? [])].some((n) => compact(n) === phrase));
      if (hit) return { key: f.key, value: hit.value, size };
    }
  }
  return null;
}

function assignPair(draft: Draft, def: TypeDef | null, name: string, value: string): void {
  const n = compact(name);
  if (/^(qtd|qtde|quantidade)$/.test(n)) draft.quantity = value;
  else if (/^(ref|referencia)$/.test(n)) draft.reference = value;
  else if (/^(enc|encapsulamento)$/.test(n)) draft.package = value;
  else if (/^(obs|observacao|observacoes|notas?)$/.test(n)) draft.notes = value;
  else if (n === 'datasheet') draft.datasheetUrl = value;
  else {
    const field = def?.fields.find((f) => compact(f.key) === n || compact(f.label) === n);
    if (field) draft.specs[field.key] = value;
    else draft.extras.push({ name, value });
  }
}

function fill(type: ComponentType | '', tokens: string[], quantity: string): { draft: Draft; stray: string[] } {
  const draft = emptyDraft(type);
  draft.quantity = quantity;
  const def = type ? typeDef(type) : null;
  const rest: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (isWebUrl(t)) {
      draft.datasheetUrl = t;
      continue;
    }
    const pair = PAIR.exec(t);
    if (pair) {
      assignPair(draft, def, pair[1]!, pair[2]!);
      continue;
    }
    if (!draft.package && PACKAGE_PATTERN.test(t)) {
      draft.package = t;
      continue;
    }
    if (def) {
      const option = matchOption(def, tokens.slice(i), draft.specs);
      if (option) {
        draft.specs[option.key] = option.value;
        i += option.size - 1;
        continue;
      }
      const shaped = def.fields.find((f) => f.pattern?.test(t) && !draft.specs[f.key]);
      if (shaped) {
        draft.specs[shaped.key] = t;
        continue;
      }
      // Marcação comum em potenciômetros: B10K é linear, A10K é logarítmico.
      const pot = type === 'potenciometro' ? /^([AB])(\d+[KM]\d*)$/i.exec(t) : null;
      if (pot && !draft.specs.resistencia) {
        draft.specs.curva = pot[1]!.toUpperCase() === 'B' ? 'linear' : 'logarítmica';
        draft.specs.resistencia = pot[2]!;
        continue;
      }
      const reads = (key: string) => {
        const f = FIELDS[key]!;
        return !draft.specs[key] && parseField(t, f.unit!, f.range).kind !== 'error';
      };
      const byUnit = def.fields.find((f) => f.unit && hasExplicitUnit(t, f.unit) && reads(f.key));
      const main = FIELDS[def.primary];
      const target = byUnit?.key ?? (main?.unit && 'ΩFHHz'.includes(main.unit) && reads(main.key) ? main.key : undefined);
      if (target) {
        draft.specs[target] = t;
        continue;
      }
    }
    rest.push(t);
  }

  const stray: string[] = [];
  if (rest.length && !draft.reference) {
    if (!def || def.joinReference) draft.reference = rest.splice(0).join(' ');
    else {
      let at = rest.findIndex((t) => /\d/.test(t) && (def.primary === 'reference' || !/^\d+$/.test(t)));
      if (at < 0 && def.primary === 'reference') at = 0;
      if (at >= 0) draft.reference = rest.splice(at, 1)[0]!;
    }
  }
  if (rest.length) {
    stray.push(...rest.filter((t) => /^[\d.,/]+[a-zΩµ%]*$/i.test(t)));
    const text = rest.join(' ');
    if (def?.fields.some((f) => f.key === 'funcao') && !draft.specs.funcao) draft.specs.funcao = text;
    else draft.notes = [draft.notes, text].filter(Boolean).join(' ');
  }
  return { draft, stray };
}

export function parseLine(line: string, forcedType?: ComponentType): ParsedLine {
  let tokens = tokenize(line);
  const alias = findAlias(tokens, forcedType);
  const type = forcedType ?? alias?.type ?? inferType(tokens);

  // "zener" e "bateria" são nomes do tipo e também dizem o subtipo.
  const implied: Record<string, string> = {};
  let leading = '';
  if (alias) {
    const words = tokens.slice(alias.start, alias.start + alias.size);
    if (alias.start === 1 && /^[1-9]\d*$/.test(tokens[0]!)) leading = tokens[0]!;
    // "mosfet n" pode ser maior que o próprio nome do tipo.
    const option = type ? matchOption(typeDef(type), tokens.slice(alias.start), {}) : null;
    const size = option ? Math.max(option.size, alias.size) : alias.size;
    if (option && option.size >= words.length) implied[option.key] = option.value;
    tokens = [...tokens.slice(leading ? 1 : 0, alias.start), ...tokens.slice(alias.start + size)];
  }

  const finish = (list: string[], quantity: string, doubt?: string): ParsedLine => {
    const { draft, stray } = fill(type, list, quantity);
    for (const [k, v] of Object.entries(implied)) draft.specs[k] ??= v;
    const doubts = [doubt, stray.length ? `Não sei o que é “${stray.join(' ')}”; deixei como texto.` : ''].filter(Boolean);
    return { line, draft, ...(doubts.length ? { doubt: doubts.join(' ') } : {}) };
  };

  const explicit = tokens.findIndex((t) => EXPLICIT_QTY.test(t));
  if (explicit >= 0) {
    const m = EXPLICIT_QTY.exec(tokens[explicit]!)!;
    return finish(tokens.filter((_, i) => i !== explicit), m[1] ?? m[2]!);
  }
  if (leading) return finish(tokens, leading);

  const isolated = tokens.findLastIndex((t) => /^(0|[1-9]\d*)$/.test(t) && !PACKAGE_PATTERN.test(t));
  if (isolated >= 0) {
    // Campos nomeados e links depois do número não mudam o fato de ele ser o último.
    const last = tokens.slice(isolated + 1).every((t) => PAIR.test(t) || isWebUrl(t));
    const others = tokens.filter((_, i) => i !== isolated);
    const attempt = finish(others, tokens[isolated]!, last ? undefined : `Confirme: ${tokens[isolated]} é a quantidade?`);
    const joins = type !== '' && typeDef(type).joinReference;
    if (hasIdentity(attempt.draft) && (last || !joins)) return attempt;
  }
  return finish(tokens, '');
}

export function parseBatch(text: string): ParsedLine[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => parseLine(l));
}
