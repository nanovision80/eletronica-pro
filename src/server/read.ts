// Confere o formato do que chega pela rede antes de qualquer uso.
import { HTTPException } from 'hono/http-exception';
import type { CommitRow } from '../domain/api';
import { findType } from '../domain/catalog';
import { emptyDraft, type Draft } from '../domain/component';
import type { DupAction } from '../domain/review';
import type { Quantity } from '../domain/units';

type Obj = Record<string, unknown>;
export const bad = (message: string) => new HTTPException(400, { message });
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function text(v: unknown, max = 5000): string {
  if (v === undefined) return '';
  if (typeof v !== 'string' || v.length > max) throw bad('Texto inválido ou longo demais');
  return v;
}

export function integer(v: unknown, min = 0): number {
  if (!Number.isSafeInteger(v) || (v as number) < min || (v as number) > 999_999_999) throw bad('Número inválido');
  return v as number;
}

function quantity(v: unknown): Quantity {
  if (!isObj(v) || !Number.isFinite(v.base) || (v.max !== undefined && !Number.isFinite(v.max))) throw bad('Valor inválido');
  return { base: v.base as number, ...(v.max === undefined ? {} : { max: v.max as number }), raw: text(v.raw) };
}

const entries = (v: unknown) => (isObj(v) ? Object.entries(v) : []);

export function readDraft(v: unknown): Draft {
  if (!isObj(v)) throw bad('Componente inválido');
  const type = findType(text(v.type));
  if (!type) throw bad('Tipo de componente desconhecido');
  return {
    ...emptyDraft(type),
    reference: text(v.reference),
    specs: Object.fromEntries(entries(v.specs).map(([k, x]) => [k, text(x)])),
    resolved: Object.fromEntries(entries(v.resolved).map(([k, x]) => [k, quantity(x)])),
    extras: (Array.isArray(v.extras) ? v.extras : []).map((e) => ({ name: text((e as Obj)?.name), value: text((e as Obj)?.value) })),
    package: text(v.package),
    datasheetUrl: text(v.datasheetUrl),
    quantity: text(v.quantity),
    lowLimit: text(v.lowLimit),
    notes: text(v.notes, 50_000),
  };
}

export function readAction(v: unknown): DupAction | undefined {
  if (v === undefined) return undefined;
  if (v !== 'somar' && v !== 'substituir' && v !== 'separado') throw bad('Ação desconhecida');
  return v;
}

const DATE = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;

export function readRow(v: unknown): CommitRow {
  if (!isObj(v)) throw bad('Item inválido');
  const action = readAction(v.action);
  const o = v.original;
  const original =
    isObj(o) && /^[\w-]{8,64}$/.test(text(o.id)) && DATE.test(text(o.createdAt)) && DATE.test(text(o.updatedAt))
      ? { id: text(o.id), createdAt: text(o.createdAt), updatedAt: text(o.updatedAt) }
      : undefined;
  return { draft: readDraft(v.draft), ...(action ? { action } : {}), ...(original ? { original } : {}) };
}
