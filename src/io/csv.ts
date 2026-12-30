import { FIELDS, FIELD_ORDER, findType, typeDef } from '../domain/catalog';
import { emptyDraft, type Component } from '../domain/component';
import type { Row } from '../domain/review';
import { compact, uid } from '../domain/text';
import { canonicalText } from '../domain/units';

const FIRST = ['Tipo', 'Referência'];
const LAST = ['Campos livres', 'Encapsulamento', 'Quantidade', 'Limite', 'Datasheet', 'Observações'];

/** Planilhas executam células iniciadas por estes sinais como fórmula. */
const FORMULA = /^[=+@\t\r]|^-(?![\d.,\s]+\D{0,4}$)/;

function quote(text: string): string {
  const safe = FORMULA.test(text) || /^'/.test(text) ? `'${text}` : text;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const escapeExtra = (s: string) => s.replace(/[\\|=]/g, '\\$&');

export function toCsv(items: Component[]): string {
  const keys = FIELD_ORDER.filter((k) => items.some((c) => c.specs[k] !== undefined));
  const rows = items.map((c) => [
    typeDef(c.type).label,
    c.reference,
    ...keys.map((k) => {
      const v = c.specs[k];
      return v === undefined ? '' : typeof v === 'string' ? v : canonicalText(v, FIELDS[k]!.unit!);
    }),
    c.extras.map((e) => `${escapeExtra(e.name)}=${escapeExtra(e.value)}`).join(' | '),
    c.package,
    String(c.quantity),
    c.lowLimit === null ? '' : String(c.lowLimit),
    c.datasheetUrl,
    c.notes,
  ]);
  const header = [...FIRST, ...keys.map((k) => FIELDS[k]!.label), ...LAST];
  return `\uFEFF${[header, ...rows].map((r) => r.map(quote).join(';')).join('\r\n')}\r\n`;
}

/** Leitor de CSV com aspas, incluindo quebras de linha dentro das células. */
export function readCsv(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, '');
  const head = (body.split(/\r?\n/, 1)[0] ?? '').replace(/"[^"]*"/g, '');
  const sep = [';', '\t', ','].reduce((best, s) => (head.split(s).length > head.split(best).length ? s : best), ';');
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (body[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && value === '') quoted = true;
    else if (ch === sep) {
      row.push(value);
      value = '';
    } else if (ch === '\n') {
      rows.push([...row, value.replace(/\r$/, '')]);
      row = [];
      value = '';
    } else value += ch;
  }
  if (quoted) throw new Error('O CSV tem aspas que não foram fechadas');
  if (value || row.length) rows.push([...row, value.replace(/\r$/, '')]);
  return rows.filter((r) => r.some((c) => c.trim()));
}

function readExtras(text: string): { name: string; value: string }[] {
  const unescape = (s: string) => s.replace(/\\(.)/g, '$1').trim();
  return (text.match(/(?:\\.|[^\\|])+/g) ?? []).flatMap((part) => {
    if (!part.trim()) return [];
    const m = /^((?:\\.|[^\\=])*)=([\s\S]*)$/.exec(part);
    return [m ? { name: unescape(m[1]!), value: unescape(m[2]!) } : { name: '', value: unescape(part) }];
  });
}

const HEADERS: Record<string, string> = {
  tipo: 'type', categoria: 'type', referencia: 'reference', ref: 'reference', camposlivres: 'extras',
  encapsulamento: 'package', quantidade: 'quantity', qtd: 'quantity', qtde: 'quantity', limite: 'lowLimit', datasheet: 'datasheetUrl',
  observacoes: 'notes', observacao: 'notes', notas: 'notes',
  ...Object.fromEntries(FIELD_ORDER.flatMap((k) => [[compact(k), k], [compact(FIELDS[k]!.label), k]])),
};

export function parseCsv(text: string): Row[] {
  const [header, ...lines] = readCsv(text);
  if (!header) throw new Error('O CSV está vazio');
  const columns = header.map((h) => ({ title: h.trim(), key: HEADERS[compact(h)] }));
  if (!columns.some((c) => c.key === 'type')) throw new Error('O CSV precisa de uma coluna “Tipo”');

  return lines.map((cells, i) => {
    const get = (j: number) => (cells[j] ?? '').trim().replace(/^'(?=[=+@\-'\t\r])/, '');
    const type = findType(get(columns.findIndex((c) => c.key === 'type')));
    const draft = emptyDraft(type ?? '');
    const own = new Set(type ? typeDef(type).fields.map((f) => f.key) : []);
    columns.forEach(({ title, key }, j) => {
      const value = get(j);
      if (!value || key === 'type') return;
      if (key === 'reference' || key === 'quantity' || key === 'lowLimit' || key === 'datasheetUrl' || key === 'notes') draft[key] = value;
      // Planilhas transformam 0805 em 805.
      else if (key === 'package') draft.package = /^(201|402|603|805)$/.test(value) ? `0${value}` : value;
      else if (key === 'extras') draft.extras.push(...readExtras(value));
      else if (key && own.has(key)) draft.specs[key] = value;
      else draft.extras.push({ name: title || `Coluna ${j + 1}`, value });
    });
    return { id: uid(), source: `Linha ${i + 2}`, draft, include: true };
  });
}

/** Planilhas antigas salvam CSV em Windows-1252, e não em UTF-8. */
export function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
