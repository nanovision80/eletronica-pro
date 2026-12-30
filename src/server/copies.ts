import fs from 'node:fs';
import path from 'node:path';
import { strToU8, unzip, zip } from 'fflate';
import { uid } from '../domain/text';
import { Database } from './db';
import type { Stock } from './stock';

const KEEP = 14;
const DAILY = /^estoque-\d{4}-\d{2}-\d{2}\.db$/;
const SAFETY = /^antes-de-restaurar-[\d-]+\.db$/;
const DB_NAME = 'estoque.db';

export const localDay = (d = new Date()) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

export class Copies {
  readonly dir: string;
  private readonly temp: string;

  constructor(private readonly stock: Stock, dataDir: string) {
    this.dir = path.join(dataDir, 'backups');
    this.temp = path.join(dataDir, 'temp');
    fs.mkdirSync(this.dir, { recursive: true });
    fs.rmSync(this.temp, { recursive: true, force: true });
    fs.mkdirSync(this.temp, { recursive: true });
  }

  list() {
    return fs
      .readdirSync(this.dir)
      .filter((n) => DAILY.test(n) || SAFETY.test(n))
      .map((name) => {
        const s = fs.statSync(path.join(this.dir, name));
        return { name, size: s.size, at: s.mtime.toISOString() };
      })
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  /** Uma cópia por dia, só se algo mudou, para que as 14 guardadas sejam todas diferentes. */
  async daily(day = localDay()): Promise<boolean> {
    const rev = String(this.stock.rev());
    const name = `estoque-${day}.db`;
    if (this.stock.meta('copiedRev') === rev || rev === '0') return false;
    if (this.stock.meta('copiedDay') === day && fs.existsSync(path.join(this.dir, name))) return false;
    this.stock.purge();
    await this.stock.db.copyTo(path.join(this.dir, name));
    this.stock.setMeta('copiedRev', rev);
    this.stock.setMeta('copiedDay', day);
    this.prune(DAILY, KEEP);
    return true;
  }

  private prune(kind: RegExp, keep: number): void {
    const names = fs.readdirSync(this.dir).filter((n) => kind.test(n)).sort().reverse();
    names.slice(keep).forEach((n) => fs.rmSync(path.join(this.dir, n)));
  }

  private async inTemp<T>(work: (dir: string) => Promise<T>): Promise<T> {
    const dir = path.join(this.temp, uid());
    fs.mkdirSync(dir);
    try {
      return await work(dir);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  full(): Promise<Uint8Array> {
    return this.inTemp(async (dir) => {
      const file = path.join(dir, DB_NAME);
      await this.stock.db.copyTo(file);
      const readme = 'Cópia completa do Estoque de componentes.\r\nPara restaurar, abra o programa, entre em Dados e escolha este arquivo ZIP.\r\n';
      return new Promise((ok, no) => zip({ [DB_NAME]: fs.readFileSync(file), 'LEIA-ME.txt': strToU8(readme) }, (e, data) => (e ? no(e) : ok(data))));
    });
  }

  /** Aceita o ZIP completo ou um arquivo .db avulso. */
  restoreUpload(bytes: Uint8Array): Promise<void> {
    return this.inTemp(async (dir) => {
      let content: Uint8Array | undefined = bytes;
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
        const files = await new Promise<Record<string, Uint8Array>>((ok, no) =>
          unzip(bytes, { filter: (f) => f.name === DB_NAME }, (e, data) => (e ? no(new Error('O arquivo ZIP está danificado')) : ok(data))));
        content = files[DB_NAME];
        if (!content) throw new Error('O ZIP não é uma cópia completa deste programa');
      }
      const file = path.join(dir, DB_NAME);
      fs.writeFileSync(file, content);
      await this.restore(file);
    });
  }

  restoreCopy(name: string): Promise<void> {
    if (!this.list().some((c) => c.name === name)) throw new Error('Esta cópia não existe mais');
    return this.inTemp(async (dir) => {
      const file = path.join(dir, DB_NAME);
      fs.copyFileSync(path.join(this.dir, name), file);
      await this.restore(file);
    });
  }

  private async restore(file: string): Promise<void> {
    Database.check(file);
    const rev = this.stock.rev();
    const stamp = new Date().toISOString().replace(/[^\d]/g, '').slice(0, 17);
    await this.stock.db.copyTo(path.join(this.dir, `antes-de-restaurar-${stamp}.db`));
    this.prune(SAFETY, 3);
    this.stock.db.replaceWith(file);
    // A revisão nunca volta atrás, senão os aparelhos abertos não perceberiam a troca.
    this.stock.setMeta('rev', String(Math.max(rev, this.stock.rev()) + 1));
  }
}
