import fs from 'node:fs';
import path from 'node:path';
import { HTTPException } from 'hono/http-exception';
import type { Datasheet } from '../domain/api';
import { normalize, uid } from '../domain/text';
import type { Row } from './db';
import { openFolder, saveFile, sha256 } from './files';
import { bad } from './read';
import type { Stock } from './stock';

export interface DatasheetInput {
  title: string;
  reference: string;
  components: string[];
}

const latin = (b: Uint8Array) => Buffer.from(b).toString('latin1');

/** Confere pelo conteúdo: o nome e o tipo declarado não provam nada. */
export function checkPdf(data: Uint8Array): void {
  if (!data.length) throw bad('O arquivo está vazio.');
  if (!latin(data.subarray(0, 1024)).includes('%PDF-')) throw bad('Este arquivo não é um PDF.');
  if (!latin(data.subarray(-4096)).includes('%%EOF')) throw bad('O PDF está incompleto. Baixe o arquivo de novo e repita o envio.');
}

export class Datasheets {
  readonly dir: string;

  constructor(private readonly stock: Stock, dataDir: string) {
    this.dir = openFolder(dataDir, 'datasheets');
  }

  private get db() {
    return this.stock.db;
  }

  list(): Datasheet[] {
    const links = new Map<string, string[]>();
    for (const l of this.db.all('SELECT l.* FROM component_datasheets l JOIN components c ON c.id = l.component_id AND c.deleted_at IS NULL ORDER BY l.rowid')) {
      const id = l.datasheet_id as string;
      links.set(id, [...(links.get(id) ?? []), l.component_id as string]);
    }
    const present = new Set(fs.readdirSync(this.dir));
    return this.db.all('SELECT * FROM datasheets WHERE deleted_at IS NULL ORDER BY created_at DESC, rowid DESC').map((r) => ({
      id: r.id as string,
      title: r.title as string,
      reference: r.reference as string,
      size: r.size as number,
      createdAt: r.created_at as string,
      components: links.get(r.id as string) ?? [],
      missing: !present.has(r.file as string),
    }));
  }

  private find(id: string): Row {
    const row = this.db.get('SELECT * FROM datasheets WHERE id = ? AND deleted_at IS NULL', id);
    if (!row) throw new HTTPException(404, { message: 'Este datasheet não existe mais. Ele pode ter sido excluído em outro aparelho.' });
    return row;
  }

  file(id: string): { title: string; data: Uint8Array } {
    const row = this.find(id);
    try {
      return { title: row.title as string, data: fs.readFileSync(path.join(this.dir, row.file as string)) };
    } catch {
      throw new HTTPException(404, { message: 'O PDF não está na pasta de dados. Envie o mesmo arquivo de novo para recuperá-lo.' });
    }
  }

  private link(id: string, components: string[]): void {
    for (const c of components) {
      this.stock.find(c);
      this.db.run('INSERT OR IGNORE INTO component_datasheets (component_id, datasheet_id) VALUES (?, ?)', c, id);
    }
  }

  /** O mesmo PDF, enviado de novo, só ganha as novas ligações. O arquivo é reconhecido pelo conteúdo. */
  add(data: Uint8Array, input: DatasheetInput): { id: string; created: boolean } {
    checkPdf(data);
    const file = `${sha256(data)}.pdf`;
    const target = path.join(this.dir, file);
    const absent = !fs.existsSync(target);
    if (absent) saveFile(this.dir, file, data);
    try {
      return this.db.transaction(() => {
        const old = this.db.get('SELECT id, deleted_at FROM datasheets WHERE file = ?', file);
        const id = (old?.id as string | undefined) ?? uid();
        const created = !old || old.deleted_at !== null;
        if (!old) {
          this.db.run('INSERT INTO datasheets (id, title, reference, file, size, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            id, input.title, input.reference, file, data.length, new Date().toISOString());
        } else if (created) {
          this.db.run('DELETE FROM component_datasheets WHERE datasheet_id = ?', id);
          this.db.run('UPDATE datasheets SET title = ?, reference = ?, created_at = ?, deleted_at = NULL WHERE id = ?', input.title, input.reference, new Date().toISOString(), id);
        }
        this.link(id, input.components);
        this.stock.bump();
        return { id, created };
      });
    } catch (e) {
      if (absent && !this.db.get('SELECT id FROM datasheets WHERE file = ?', file)) fs.rmSync(target, { force: true });
      throw e;
    }
  }

  edit(id: string, input: DatasheetInput): void {
    this.db.transaction(() => {
      this.find(id);
      this.db.run('UPDATE datasheets SET title = ?, reference = ? WHERE id = ?', input.title, input.reference, id);
      // Uma peça excluída não aparece na tela, mas mantém a ligação para o caso de a exclusão ser desfeita.
      this.db.run('DELETE FROM component_datasheets WHERE datasheet_id = ? AND component_id IN (SELECT id FROM components WHERE deleted_at IS NULL)', id);
      this.link(id, input.components);
      this.stock.bump();
    });
  }

  delete(id: string): void {
    this.db.transaction(() => {
      this.find(id);
      this.db.run('UPDATE datasheets SET deleted_at = ? WHERE id = ?', new Date().toISOString(), id);
      this.stock.bump();
    });
  }

  restore(id: string): void {
    this.db.transaction(() => {
      if (this.db.run('UPDATE datasheets SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL', id)) this.stock.bump();
    });
  }

  search(words: string[]): { id: string; title: string }[] {
    return this.list()
      .filter((d) => {
        const text = normalize(`${d.title} ${d.reference}`);
        return words.every((w) => text.includes(w));
      })
      .map(({ id, title }) => ({ id, title }));
  }

  /** Depois de 30 dias da exclusão, o registro e o PDF saem de vez. */
  purge(now = Date.now()): void {
    const limit = new Date(now - 30 * 864e5).toISOString();
    for (const row of this.db.all('SELECT id, file FROM datasheets WHERE deleted_at < ?', limit)) {
      this.db.run('DELETE FROM datasheets WHERE id = ?', row.id!);
      fs.rmSync(path.join(this.dir, row.file as string), { force: true });
    }
  }
}
