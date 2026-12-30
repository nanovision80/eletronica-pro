import { isType, typeDef } from '../domain/catalog';
import { emptyDraft, type Component, type Extra } from '../domain/component';
import type { Row } from '../domain/review';
import { uid } from '../domain/text';
import type { Quantity } from '../domain/units';

export const BACKUP_VERSION = 2;

export interface Backup {
  app: 'estoque-componentes';
  version: number;
  catalogId: string;
  savedAt: string;
  items: Component[];
}

export function toBackup(items: Component[], catalogId: string, savedAt = new Date().toISOString()): string {
  const backup: Backup = { app: 'estoque-componentes', version: BACKUP_VERSION, catalogId, savedAt, items };
  return `${JSON.stringify(backup, null, 2)}\n`;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function readQuantity(v: unknown): Quantity | null {
  if (!isObject(v) || typeof v.base !== 'number' || !Number.isFinite(v.base) || typeof v.raw !== 'string') return null;
  if (v.max !== undefined && (typeof v.max !== 'number' || !Number.isFinite(v.max))) return null;
  return { base: v.base, ...(v.max === undefined ? {} : { max: v.max as number }), raw: v.raw };
}

function readItem(v: unknown, i: number): Row {
  const fail = (why: string): never => {
    throw new Error(`Item ${i + 1} do arquivo: ${why}`);
  };
  if (!isObject(v)) return fail('formato inválido');
  const type = str(v.type);
  if (!isType(type)) return fail(`tipo desconhecido “${type}”`);
  if (!Number.isSafeInteger(v.quantity) || (v.quantity as number) < 0) return fail('quantidade inválida');
  const limit = v.lowLimit ?? null;
  if (limit !== null && (!Number.isSafeInteger(limit) || (limit as number) < 0)) return fail('limite inválido');
  if (!isObject(v.specs)) return fail('especificações ausentes');

  const draft = emptyDraft(type);
  for (const f of typeDef(type).fields) {
    const raw = v.specs[f.key];
    if (raw === undefined) continue;
    if (!f.unit) {
      if (typeof raw !== 'string') return fail(`${f.label} inválida`);
      draft.specs[f.key] = raw;
      continue;
    }
    const q = readQuantity(raw);
    if (!q) return fail(`${f.label} inválida`);
    draft.specs[f.key] = q.raw;
    draft.resolved[f.key] = q;
  }
  const known = new Set(typeDef(type).fields.map((f) => f.key));
  const lost = Object.keys(v.specs).find((k) => !known.has(k));
  if (lost) return fail(`campo desconhecido “${lost}”`);

  const extras: Extra[] = (Array.isArray(v.extras) ? v.extras : [])
    .filter(isObject)
    .map((e) => ({ name: str(e.name), value: str(e.value) }));
  Object.assign(draft, {
    reference: str(v.reference),
    extras,
    package: str(v.package),
    datasheetUrl: str(v.datasheetUrl),
    quantity: String(v.quantity),
    lowLimit: limit === null ? '' : String(limit),
    notes: str(v.notes),
  });
  const id = str(v.id);
  return {
    id: uid(),
    source: `Item ${i + 1}`,
    draft,
    include: true,
    ...(id ? { original: { id, createdAt: str(v.createdAt), updatedAt: str(v.updatedAt) } } : {}),
  };
}

export function parseBackup(text: string): { catalogId: string; savedAt: string; rows: Row[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um JSON válido');
  }
  if (!isObject(data) || data.app !== 'estoque-componentes' || !Array.isArray(data.items)) {
    throw new Error('O arquivo não é um backup deste catálogo');
  }
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
    throw new Error('O backup foi feito por uma versão mais nova do app');
  }
  return { catalogId: str(data.catalogId), savedAt: str(data.savedAt), rows: data.items.map(readItem) };
}

