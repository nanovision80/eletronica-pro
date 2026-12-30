import { uid } from './text';
import { describe, identityKey, validateDraft, type Component, type ComponentData, type Draft, type Issue } from './component';

export type DupAction = 'somar' | 'substituir' | 'separado';

/** Uma linha da conferência, vinda do lote, de uma importação ou do formulário. */
export interface Row {
  id: string;
  source: string;
  draft: Draft;
  include: boolean;
  action?: DupAction;
  /** Dúvida do interpretador que exige um "está certo" do usuário. */
  doubt?: string;
  /** Identidade preservada ao restaurar um backup. */
  original?: { id: string; createdAt: string; updatedAt: string };
}

export interface RowState {
  status: 'pronta' | 'ambígua' | 'repetida' | 'inválida';
  resolved: boolean;
  issues: Issue[];
  data?: ComponentData;
  duplicateOf?: { text: string; quantity: number; inBatch: boolean };
}

export function reviewRows(rows: Row[], stock: Component[]): RowState[] {
  const seen = new Map<string, { quantity: number; inBatch: boolean }>();
  for (const c of stock) {
    const key = identityKey(c);
    if (!seen.has(key)) seen.set(key, { quantity: c.quantity, inBatch: false });
  }
  return rows.map((row) => {
    const { data, issues } = validateDraft(row.draft);
    if (!data) {
      const status = issues.some((i) => i.kind === 'error') ? 'inválida' : 'ambígua';
      return { status, resolved: false, issues };
    }
    if (row.doubt) return { status: 'ambígua', resolved: false, issues, data };
    if (!row.include) return { status: 'pronta', resolved: true, issues, data };
    const key = identityKey(data);
    const dup = seen.get(key);
    if (!dup) {
      seen.set(key, { quantity: data.quantity, inBatch: true });
      return { status: 'pronta', resolved: true, issues, data };
    }
    const duplicateOf = { text: describe(data), ...dup };
    if (row.action === 'somar') dup.quantity += data.quantity;
    if (row.action === 'substituir') dup.quantity = data.quantity;
    return { status: 'repetida', resolved: Boolean(row.action), issues, data, duplicateOf };
  });
}

/** Monta uma gravação única. Lança erro se ainda houver linha pendente. */
export function planCommit(rows: Row[], stock: Component[], now = new Date().toISOString()): Component[] {
  const states = reviewRows(rows, stock);
  const targets = new Map<string, Component>();
  for (const c of stock) {
    const key = identityKey(c);
    if (!targets.has(key)) targets.set(key, c);
  }
  const usedIds = new Set(stock.map((c) => c.id));
  const changed = new Map<string, Component>();

  rows.forEach((row, i) => {
    if (!row.include) return;
    const { data, resolved } = states[i]!;
    if (!data || !resolved) throw new Error('Há linhas pendentes na conferência');
    const key = identityKey(data);
    const target = targets.get(key);
    if (target && row.action !== 'separado') {
      const merged: Component = {
        ...target,
        quantity: row.action === 'somar' ? target.quantity + data.quantity : data.quantity,
        datasheetUrl: target.datasheetUrl || data.datasheetUrl,
        lowLimit: target.lowLimit ?? data.lowLimit,
        notes: target.notes || data.notes,
        updatedAt: now,
      };
      targets.set(key, merged);
      changed.set(merged.id, merged);
      return;
    }
    const keep = row.original && !usedIds.has(row.original.id) ? row.original : undefined;
    const created: Component = {
      ...data,
      version: 1,
      id: keep?.id ?? uid(),
      createdAt: keep?.createdAt ?? now,
      updatedAt: keep?.updatedAt ?? now,
    };
    usedIds.add(created.id);
    if (!target) targets.set(key, created);
    changed.set(created.id, created);
  });
  return [...changed.values()];
}
