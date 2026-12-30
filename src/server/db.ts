// Único módulo que conhece o SQLite. Para trocar de biblioteca, basta alterar este arquivo.
import fs from 'node:fs';
import path from 'node:path';
import { backup, DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** Marca o arquivo como nosso ("ESTQ"), para recusar outro banco na restauração. */
const APP_ID = 0x45535451;

/** Cada posição leva o banco à versão seguinte. Nunca altere uma já publicada; acrescente outra. */
const MIGRATIONS = [
  `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
   CREATE TABLE components (
     id TEXT PRIMARY KEY,
     type TEXT NOT NULL,
     reference TEXT NOT NULL,
     specs TEXT NOT NULL,
     extras TEXT NOT NULL,
     package TEXT NOT NULL,
     datasheet_url TEXT NOT NULL,
     quantity INTEGER NOT NULL CHECK (quantity >= 0),
     low_limit INTEGER CHECK (low_limit >= 0),
     notes TEXT NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     version INTEGER NOT NULL DEFAULT 1,
     deleted_at TEXT
   ) STRICT;
   CREATE TABLE movements (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     component_id TEXT NOT NULL,
     label TEXT NOT NULL,
     before INTEGER NOT NULL,
     after INTEGER NOT NULL,
     reason TEXT NOT NULL,
     at TEXT NOT NULL
   ) STRICT;
   CREATE INDEX movements_component ON movements (component_id, id);`,
  // Etapa 3: projetos e datasheets.
  `CREATE TABLE projects (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     status TEXT NOT NULL,
     tags TEXT NOT NULL,
     markdown TEXT NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     version INTEGER NOT NULL DEFAULT 1,
     deleted_at TEXT
   ) STRICT;
   -- Uma linha por peça escolhida; component_id nulo quer dizer "não controlar".
   CREATE TABLE project_links (
     project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
     line TEXT NOT NULL,
     component_id TEXT REFERENCES components (id) ON DELETE CASCADE,
     position INTEGER NOT NULL,
     UNIQUE (project_id, line, component_id)
   ) STRICT;
   CREATE INDEX project_links_component ON project_links (component_id);
   CREATE TABLE builds (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     project_id TEXT NOT NULL,
     title TEXT NOT NULL,
     units INTEGER NOT NULL CHECK (units > 0),
     at TEXT NOT NULL,
     undone_at TEXT
   ) STRICT;
   CREATE INDEX builds_project ON builds (project_id, id);
   ALTER TABLE movements ADD COLUMN build_id INTEGER;
   CREATE INDEX movements_build ON movements (build_id) WHERE build_id IS NOT NULL;
   CREATE TABLE datasheets (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     reference TEXT NOT NULL,
     file TEXT NOT NULL UNIQUE,
     size INTEGER NOT NULL,
     created_at TEXT NOT NULL,
     deleted_at TEXT
   ) STRICT;
   CREATE TABLE component_datasheets (
     component_id TEXT NOT NULL REFERENCES components (id) ON DELETE CASCADE,
     datasheet_id TEXT NOT NULL REFERENCES datasheets (id) ON DELETE CASCADE,
     PRIMARY KEY (component_id, datasheet_id)
   ) STRICT;
   CREATE INDEX component_datasheets_datasheet ON component_datasheets (datasheet_id);`,
];

export type Row = Record<string, string | number | null>;

function connect(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return db;
}

const pragma = (db: DatabaseSync, name: string) => Object.values(db.prepare(`PRAGMA ${name}`).get() as object)[0] as number | string;

export class Database {
  private db: DatabaseSync;

  constructor(readonly file: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = connect(file);
    this.migrate();
  }

  private migrate(): void {
    const version = pragma(this.db, 'user_version') as number;
    if (version > MIGRATIONS.length) {
      throw new Error('Este banco foi criado por uma versão mais nova do programa. Atualize o programa.');
    }
    MIGRATIONS.slice(version).forEach((sql, i) => {
      this.transaction(() => this.db.exec(`${sql}; PRAGMA user_version = ${version + i + 1}; PRAGMA application_id = ${APP_ID};`));
    });
  }

  all(sql: string, ...params: SQLInputValue[]): Row[] {
    return this.db.prepare(sql).all(...params) as Row[];
  }

  get(sql: string, ...params: SQLInputValue[]): Row | undefined {
    return this.db.prepare(sql).get(...params) as Row | undefined;
  }

  run(sql: string, ...params: SQLInputValue[]): number {
    return Number(this.db.prepare(sql).run(...params).changes);
  }

  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  /** Cópia consistente, mesmo com o banco em uso. Só aparece com o nome final quando está completa. */
  async copyTo(target: string): Promise<void> {
    const partial = `${target}.parcial`;
    fs.rmSync(partial, { force: true });
    await backup(this.db, partial);
    fs.renameSync(partial, target);
  }

  /** Confere se o arquivo é um banco íntegro deste programa. */
  static check(file: string): void {
    let db: DatabaseSync | undefined;
    try {
      db = new DatabaseSync(file);
      if (pragma(db, 'application_id') !== APP_ID) throw new Error('não é uma cópia deste programa');
      if ((pragma(db, 'user_version') as number) > MIGRATIONS.length) throw new Error('foi feita por uma versão mais nova');
      if (pragma(db, 'integrity_check') !== 'ok') throw new Error('o arquivo está danificado');
    } catch (e) {
      const why = (e as { code?: string }).code === 'ERR_SQLITE_ERROR' ? 'não é um banco de dados válido' : (e as Error).message;
      throw new Error(`A cópia não pode ser usada: ${why}`);
    } finally {
      db?.close();
    }
  }

  /** Troca todo o conteúdo por `file`, que já deve ter passado por `check`. */
  replaceWith(file: string): void {
    const incoming = `${this.file}.novo`;
    fs.copyFileSync(file, incoming);
    this.db.close();
    try {
      for (const suffix of ['-wal', '-shm']) fs.rmSync(this.file + suffix, { force: true });
      fs.renameSync(incoming, this.file);
    } finally {
      this.db = connect(this.file);
    }
    this.migrate();
  }

  close(): void {
    this.db.close();
  }
}
