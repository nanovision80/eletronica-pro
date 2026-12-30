import type { Row } from '../domain/review';
import { identityKey, validateDraft } from '../domain/component';
import { parseBackup } from './backup';
import { decodeText, parseCsv } from './csv';

/** Itens repetidos dentro de um backup foram mantidos separados de propósito. */
export function rowsFromBackup(text: string): Row[] {
  const seen = new Set<string>();
  return parseBackup(text).rows.map((row) => {
    const { data } = validateDraft(row.draft);
    const key = data && identityKey(data);
    if (!key) return row;
    if (seen.has(key)) return { ...row, action: 'separado' };
    seen.add(key);
    return row;
  });
}

export function rowsFromFile(name: string, bytes: ArrayBuffer): Row[] {
  const text = decodeText(bytes);
  const rows = /\.json$/i.test(name) || /^\uFEFF?\s*\{/.test(text) ? rowsFromBackup(text) : parseCsv(text);
  if (!rows.length) throw new Error('O arquivo não tem nenhum componente');
  return rows;
}
