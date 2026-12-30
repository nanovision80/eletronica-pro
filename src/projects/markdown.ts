// Lê o modelo de projeto em Markdown (docs/DESIGN-v2.md, seção 6). O texto original nunca é reescrito:
// a única alteração possível é a linha da situação, no cabeçalho.
import { normalize } from '../domain/text';

export const STATUSES = ['ideia', 'em andamento', 'concluído'];

export interface Material {
  /** Identifica a linha pelo texto, para a escolha de peças sobreviver a uma nova versão do arquivo. */
  key: string;
  /** Nulo quando a quantidade não é um número inteiro maior que zero. */
  quantity: number | null;
  quantityText: string;
  text: string;
  note: string;
}

export interface ProjectFile {
  title: string;
  status: string;
  difficulty: string;
  tags: string[];
  materials: Material[];
  /** Falso quando o arquivo está fora do modelo e não há o que comparar. */
  hasMaterials: boolean;
}

/** Linhas com a quebra original no fim de cada uma. */
const splitLines = (text: string) => text.split(/(?<=\n)/);
const bare = (line: string) => line.replace(/\r?\n$/, '');

/** Índice da linha que fecha o cabeçalho, ou -1 se não houver cabeçalho. */
function headerEnd(lines: string[]): number {
  if (bare(lines[0] ?? '').replace(/^﻿/, '').trimEnd() !== '---') return -1;
  return lines.findIndex((l, i) => i > 0 && bare(l).trimEnd() === '---');
}

const FIELD = /^([^\s:#-][^:]*?)(\s*:[ \t]*)(.*)$/;
const unquote = (s: string) => /^(["'])(.*)\1$/.exec(s.trim())?.[2] ?? s.trim();

function readHeader(lines: string[]): Map<string, string[]> {
  const fields = new Map<string, string[]>();
  let last: string[] | undefined;
  for (const line of lines.slice(1, Math.max(headerEnd(lines), 1)).map(bare)) {
    const item = /^\s*-\s+(.+)$/.exec(line);
    if (item && last) {
      last.push(unquote(item[1]!));
      continue;
    }
    const m = FIELD.exec(line);
    if (!m) continue;
    const value = m[3]!.trim();
    last = value === '' ? [] : /^\[.*\]$/.test(value) ? value.slice(1, -1).split(',').map(unquote) : [unquote(value)];
    fields.set(normalize(m[1]!), last);
  }
  return fields;
}

interface Heading {
  level: number;
  text: string;
  line: number;
}

/** Títulos fora do cabeçalho e fora de blocos de código. */
function headings(lines: string[], from: number): Heading[] {
  const found: Heading[] = [];
  let fence = '';
  for (let i = from; i < lines.length; i++) {
    const line = bare(lines[i]!).replace(/^﻿/, '');
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && (!fence || (mark[0] === fence[0] && mark.length >= fence.length))) {
      fence = fence ? '' : mark;
      continue;
    }
    if (fence) continue;
    const m = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(line);
    if (m) found.push({ level: m[1]!.length, text: plain(m[2]!), line: i });
  }
  return found;
}

/** Texto de uma célula sem a formatação do Markdown. */
function plain(cell: string): string {
  return cell
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|~~|`)(.+?)\1/g, '$2')
    .replace(/(^|\s)([*_])(\S(?:.*?\S)?)\2(?=\s|$)/g, '$1$3')
    .replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const splitRow = (line: string) =>
  line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim());

const DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const COLUMNS: [keyof Omit<Material, 'key' | 'quantity'>, RegExp][] = [
  ['quantityText', /^(qtd|qtde|quant|quantidade)\.?$/],
  ['text', /^(componentes?|pecas?|materia(l|is)|descricao)$/],
  ['note', /^(obs|observacao|observacoes|notas?)\.?$/],
];

export function readQuantity(text: string): number | null {
  const m = /^(?:x\s*)?(\d{1,6})\s*(?:x|un|und|unid|unidades?|pcs?|pçs?|pecas?|peças?)?\.?$/i.exec(text.trim());
  const n = m ? Number(m[1]) : 0;
  return n > 0 ? n : null;
}

interface MaterialTable {
  materials: Material[];
  /** Linhas ocupadas pela tabela, com o título da seção quando ela não tem mais nada. */
  from: number;
  to: number;
}

function findTable(lines: string[], from: number): MaterialTable | null {
  const all = headings(lines, from);
  const at = all.findIndex((h) => /^(lista de )?materiais$/.test(normalize(h.text)));
  if (at < 0) return null;
  const start = all[at]!;
  const end = all.slice(at + 1).find((h) => h.level <= start.level)?.line ?? lines.length;

  for (let i = start.line + 1; i + 1 < end; i++) {
    const [head, rule] = [bare(lines[i]!), bare(lines[i + 1]!)];
    if (!head.includes('|') || !rule.includes('-') || !DELIMITER.test(rule)) continue;
    const names = splitRow(head).map((c) => normalize(plain(c)));
    const column = Object.fromEntries(COLUMNS.map(([key, re]) => [key, names.findIndex((n) => re.test(n))]));
    let last = i + 2;
    while (last < end && bare(lines[last]!).includes('|')) last++;
    if (column.quantityText! < 0 || column.text! < 0) {
      i = last;
      continue;
    }
    const seen = new Map<string, number>();
    const materials = lines.slice(i + 2, last).flatMap((line): Material[] => {
      const cells = splitRow(bare(line)).map(plain);
      const text = cells[column.text!] ?? '';
      if (!text) return [];
      const base = normalize(text);
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      const quantityText = cells[column.quantityText!] ?? '';
      return [{ key: n > 1 ? `${base} #${n}` : base, quantity: readQuantity(quantityText), quantityText, text, note: cells[column.note!] ?? '' }];
    });
    if (!materials.length) return null;
    const alone = [...lines.slice(start.line + 1, i), ...lines.slice(last, end)].every((l) => !l.trim());
    return { materials, from: alone ? start.line : i, to: alone ? end : last };
  }
  return null;
}

/** `name` é o nome do arquivo, usado quando não há título no cabeçalho nem no texto. */
export function readProject(markdown: string, name = ''): ProjectFile {
  const lines = splitLines(markdown);
  const header = readHeader(lines);
  const one = (key: string) => (header.get(key) ?? []).join(', ').trim();
  const body = headerEnd(lines) + 1;
  const table = findTable(lines, body);
  return {
    title: one('titulo') || headings(lines, body).find((h) => h.level === 1)?.text || name.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Projeto sem título',
    status: one('situacao'),
    difficulty: one('dificuldade'),
    tags: [...new Set((header.get('etiquetas') ?? []).flatMap((t) => t.split(',')).map((t) => t.trim()).filter(Boolean))],
    materials: table?.materials ?? [],
    hasMaterials: table !== null,
  };
}

/** O que resta para exibir: sem o cabeçalho e sem a tabela de materiais, que têm lugar próprio na tela. */
export function projectText(markdown: string): string {
  const lines = splitLines(markdown);
  const body = headerEnd(lines) + 1;
  const table = findTable(lines, body);
  const rest = table ? [...lines.slice(body, table.from), ...lines.slice(table.to)] : lines.slice(body);
  return rest.join('').replace(/^﻿/, '').trim();
}

/** Troca só a situação. Todo o resto do arquivo fica idêntico, inclusive as quebras de linha. */
export function setStatus(markdown: string, status: string): string {
  const lines = splitLines(markdown);
  const eol = /\r?\n/.exec(markdown)?.[0] ?? '\n';
  const end = headerEnd(lines);
  if (end < 0) {
    const [, bom, rest] = /^(﻿?)([\s\S]*)$/.exec(markdown)!;
    return `${bom}---${eol}situacao: ${status}${eol}---${eol}${eol}${rest}`;
  }
  const at = lines.findIndex((l, i) => i > 0 && i < end && normalize(FIELD.exec(bare(l))?.[1] ?? '') === 'situacao');
  if (at < 0) return [...lines.slice(0, end), `situacao: ${status}${eol}`, ...lines.slice(end)].join('');
  const line = lines[at]!;
  const m = FIELD.exec(bare(line))!;
  lines[at] = `${m[1]}${m[2]!.trimEnd()} ${status}${line.slice(bare(line).length)}`;
  return lines.join('');
}
