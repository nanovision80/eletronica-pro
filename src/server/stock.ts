import { HTTPException } from 'hono/http-exception';
import type { CommitRow, Movement, StockResponse } from '../domain/api';
import { describe, identityKey, validateDraft, type Component, type Draft } from '../domain/component';
import { planCommit, reviewRows, type DupAction, type Row as ReviewRow } from '../domain/review';
import { uid } from '../domain/text';
import type { Database, Row } from './db';

export const DEFAULT_LOW_LIMIT = 5;

export const conflict = (message: string) => new HTTPException(409, { message });

function toComponent(r: Row): Component {
  return {
    id: r.id as string,
    type: r.type as Component['type'],
    reference: r.reference as string,
    specs: JSON.parse(r.specs as string),
    extras: JSON.parse(r.extras as string),
    package: r.package as string,
    datasheetUrl: r.datasheet_url as string,
    quantity: r.quantity as number,
    lowLimit: r.low_limit as number | null,
    notes: r.notes as string,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
    version: r.version as number,
  };
}

export class Stock {
  constructor(readonly db: Database) {
    if (!this.meta('catalogId')) this.setMeta('catalogId', uid());
  }

  meta(key: string): string | undefined {
    return this.db.get('SELECT value FROM meta WHERE key = ?', key)?.value as string | undefined;
  }

  setMeta(key: string, value: string): void {
    this.db.run('INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
  }

  rev = () => Number(this.meta('rev') ?? 0);
  bump = () => this.setMeta('rev', String(this.rev() + 1));
  lowLimit = () => Number(this.meta('lowLimit') ?? DEFAULT_LOW_LIMIT);
  userName = () => this.meta('userName') ?? '';

  items(): Component[] {
    return this.db.all('SELECT * FROM components WHERE deleted_at IS NULL ORDER BY created_at, rowid').map(toComponent);
  }

  snapshot(): StockResponse {
    return { catalogId: this.meta('catalogId')!, rev: this.rev(), lowLimit: this.lowLimit(), userName: this.userName(), items: this.items() };
  }

  movements(limit: number, componentId?: string): Movement[] {
    const where = componentId ? 'WHERE m.component_id = ?' : '';
    return this.db
      .all(
        `SELECT m.id, m.component_id AS componentId, m.label, m.before, m.after, m.reason, m.at, b.title AS project, p.id AS projectId
         FROM movements m LEFT JOIN builds b ON b.id = m.build_id LEFT JOIN projects p ON p.id = b.project_id AND p.deleted_at IS NULL
         ${where} ORDER BY m.id DESC LIMIT ?`,
        ...(componentId ? [componentId] : []), limit)
      .map((r) => ({ ...r }) as unknown as Movement);
  }

  find(id: string): Component {
    const row = this.db.get('SELECT * FROM components WHERE id = ? AND deleted_at IS NULL', id);
    if (!row) throw new HTTPException(404, { message: 'Este componente não existe mais. Ele pode ter sido excluído em outro aparelho.' });
    return toComponent(row);
  }

  private write(c: Component, before: number, reason: string): void {
    this.db.run(
      `INSERT INTO components (id, type, reference, specs, extras, package, datasheet_url, quantity, low_limit, notes, created_at, updated_at, version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET type = excluded.type, reference = excluded.reference, specs = excluded.specs, extras = excluded.extras,
         package = excluded.package, datasheet_url = excluded.datasheet_url, quantity = excluded.quantity, low_limit = excluded.low_limit,
         notes = excluded.notes, created_at = excluded.created_at, updated_at = excluded.updated_at, version = components.version + 1, deleted_at = NULL`,
      c.id, c.type, c.reference, JSON.stringify(c.specs), JSON.stringify(c.extras), c.package, c.datasheetUrl, c.quantity, c.lowLimit,
      c.notes, c.createdAt, c.updatedAt, c.version,
    );
    this.log(c, before, c.quantity, reason);
  }

  private log(c: Component, before: number, after: number, reason: string, build: number | null = null): void {
    if (before === after) return;
    this.db.run('INSERT INTO movements (component_id, label, before, after, reason, at, build_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      c.id, describe(c), before, after, reason, new Date().toISOString(), build);
  }

  /** Tira as peças de uma montagem. Só dentro de uma transação, com as quantidades já conferidas. */
  take(id: string, amount: number, build: number): void {
    const c = this.find(id);
    if (amount > c.quantity) throw conflict('O estoque mudou em outro aparelho. Confira de novo.');
    this.setQuantity(c, c.quantity - amount, 'montagem', build);
  }

  /** Devolve as peças de uma montagem. Só dentro de uma transação. */
  giveBack(id: string, label: string, amount: number, build: number): void {
    const row = this.db.get('SELECT * FROM components WHERE id = ?', id);
    if (!row) throw conflict(`Não dá para desfazer: ${label} foi excluído há mais de 30 dias. Nada foi devolvido.`);
    const c = toComponent(row);
    // Uma peça excluída volta só com as unidades devolvidas: as outras saíram do estoque na exclusão.
    this.setQuantity(c, (row.deleted_at === null ? c.quantity : 0) + amount, 'montagem desfeita', build, row.deleted_at === null ? c.quantity : 0);
  }

  private setQuantity(c: Component, after: number, reason: string, build: number | null = null, before = c.quantity): void {
    this.db.run('UPDATE components SET quantity = ?, updated_at = ?, version = version + 1, deleted_at = NULL WHERE id = ?', after, new Date().toISOString(), c.id);
    this.log(c, before, after, reason, build);
  }

  /** Grava tudo ou nada. Refaz a conferência com o estoque atual, que pode ter mudado em outro aparelho. */
  commit(rows: CommitRow[], reason: string): number {
    return this.db.transaction(() => {
      const stock = this.items();
      const review = rows.map((r): ReviewRow => ({ id: '', source: '', include: true, ...r }));
      const states = reviewRows(review, stock);
      const broken = states.findIndex((s) => !s.data);
      if (broken >= 0) throw new HTTPException(400, { message: `Item ${broken + 1}: ${states[broken]!.issues[0]?.message ?? 'dados inválidos'}` });
      if (states.some((s) => !s.resolved)) throw conflict('O estoque mudou em outro aparelho e agora há itens repetidos. Confira de novo.');
      const before = new Map(stock.map((c) => [c.id, c.quantity]));
      const changed = planCommit(review, stock);
      changed.forEach((c) => this.write(c, before.get(c.id) ?? 0, reason));
      this.bump();
      return changed.length;
    });
  }

  edit(id: string, draft: Draft, version: number, action?: DupAction): void {
    this.db.transaction(() => {
      const current = this.find(id);
      if (current.version !== version) {
        throw conflict('Este componente foi alterado em outro aparelho. Feche, confira os dados atuais e edite de novo.');
      }
      const { data, issues } = validateDraft(draft);
      if (!data) throw new HTTPException(400, { message: issues[0]!.message });
      const others = this.items().filter((c) => c.id !== id);
      const key = identityKey(data);
      const target = others.find((c) => identityKey(c) === key);
      if (target && key !== identityKey(current) && !action) throw conflict('Já existe um componente igual. Confira de novo.');
      if (target && (action === 'somar' || action === 'substituir')) {
        // Juntar com outro item: o editado deixa de existir.
        const [merged] = planCommit([{ id: '', source: '', include: true, draft, action }], others);
        this.write(merged!, target.quantity, 'junção');
        this.remove(current, 'junção');
        // Datasheets e escolhas de projetos acompanham a peça que ficou.
        for (const table of ['component_datasheets', 'project_links']) {
          this.db.run(`UPDATE OR IGNORE ${table} SET component_id = ? WHERE component_id = ?`, merged!.id, id);
        }
      } else {
        this.write({ ...data, id, createdAt: current.createdAt, updatedAt: new Date().toISOString(), version }, current.quantity, 'edição');
      }
      this.bump();
    });
  }

  /** `delta` soma ao valor atual, seja qual for. `set` é uma contagem, e só vale se ninguém mudou o valor antes. */
  quantity(id: string, change: { delta: number } | { set: number; from: number }): Component {
    return this.db.transaction(() => {
      const c = this.find(id);
      if ('set' in change && c.quantity !== change.from) {
        throw conflict(`A quantidade mudou para ${c.quantity} em outro aparelho. Confira e digite de novo.`);
      }
      const after = 'set' in change ? change.set : Math.max(0, c.quantity + change.delta);
      if (after !== c.quantity) {
        this.setQuantity(c, after, 'set' in change ? 'contagem' : 'ajuste');
        this.bump();
      }
      return this.find(id);
    });
  }

  private remove(c: Component, reason: string): void {
    this.db.run('UPDATE components SET deleted_at = ?, version = version + 1 WHERE id = ?', new Date().toISOString(), c.id);
    this.log(c, c.quantity, 0, reason);
  }

  delete(id: string): void {
    this.db.transaction(() => {
      this.remove(this.find(id), 'exclusão');
      this.bump();
    });
  }

  restore(id: string): void {
    this.db.transaction(() => {
      if (!this.db.run('UPDATE components SET deleted_at = NULL, version = version + 1 WHERE id = ? AND deleted_at IS NOT NULL', id)) return;
      const c = this.find(id);
      this.log(c, 0, c.quantity, 'exclusão desfeita');
      this.bump();
    });
  }

  setLowLimit(value: number): void {
    this.setSetting('lowLimit', String(value));
  }

  setUserName(value: string): void {
    this.setSetting('userName', value);
  }

  private setSetting(key: string, value: string): void {
    this.db.transaction(() => {
      this.setMeta(key, value);
      this.bump();
    });
  }

  /** Remove de vez o que foi excluído há mais de 30 dias. O histórico permanece. */
  purge(now = Date.now()): void {
    this.db.run('DELETE FROM components WHERE deleted_at < ?', new Date(now - 30 * 864e5).toISOString());
  }
}
