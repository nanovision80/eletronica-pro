import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { strToU8 } from 'fflate';
import { uid } from '../domain/text';
import { Database } from './db';
import { FOLDERS, imageType, sha256, type Folder } from './files';
import type { Stock } from './stock';
import { checkZipSize, openZip, writeZip, type Source } from './zip';

const KEEP = 14;
const DAILY = /^estoque-\d{4}-\d{2}-\d{2}\.db$/;
const SAFETY = /^antes-de-restaurar-[\d-]+\.db$/;
const DB_NAME = 'estoque.db';
const MB = 1024 * 1024;
const MAX_UPLOAD = 4000 * MB;
/** Maior arquivo aceito dentro da cópia; o banco é o único que passa dos limites de envio. */
const MAX_ENTRY = 1000 * MB;
const folders = Object.keys(FOLDERS) as Folder[];

export const localDay = (d = new Date()) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

export class Copies {
  readonly dir: string;
  private readonly temp: string;

  /** `purge` apaga de vez o que foi excluído há mais de 30 dias. */
  constructor(private readonly stock: Stock, private readonly dataDir: string, private readonly purge = () => stock.purge()) {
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
    this.purge();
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

  /** Banco, PDFs e imagens, enviados aos poucos. */
  async full(): Promise<ReadableStream<Uint8Array>> {
    const dir = path.join(this.temp, uid());
    fs.mkdirSync(dir);
    const clean = () => fs.rmSync(dir, { recursive: true, force: true });
    try {
      const file = path.join(dir, DB_NAME);
      await this.stock.db.copyTo(file);
      const readme = 'Cópia completa do Estoque de componentes.\r\nPara restaurar, abra o programa, entre em Configurações e escolha este arquivo ZIP.\r\n';
      const media = folders.flatMap((folder) => {
        const from = path.join(this.dataDir, folder);
        return fs.existsSync(from) ? fs.readdirSync(from).filter((n) => FOLDERS[folder].test(n)).map((n) => ({ name: `${folder}/${n}`, file: path.join(from, n) })) : [];
      });
      const sources: Source[] = [{ name: DB_NAME, file }, { name: 'LEIA-ME.txt', data: strToU8(readme) }, ...media];
      checkZipSize([file, ...media.map((m) => m.file)].reduce((n, f) => n + fs.statSync(f).size, 0));
      const stream = Readable.from(writeZip(sources), { objectMode: false });
      stream.once('close', clean);
      return Readable.toWeb(stream) as ReadableStream<Uint8Array>;
    } catch (e) {
      clean();
      throw e;
    }
  }

  /** Aceita o ZIP completo ou um arquivo .db avulso. */
  restoreUpload(body: ReadableStream<Uint8Array> | null): Promise<void> {
    return this.inTemp(async (dir) => {
      const upload = path.join(dir, 'envio');
      const out = await fs.promises.open(upload, 'w');
      let size = 0;
      try {
        for await (const chunk of (body ?? []) as AsyncIterable<Uint8Array>) {
          size += chunk.length;
          if (size > MAX_UPLOAD) throw new Error('O arquivo passa do limite de 4 GB');
          await out.write(chunk);
        }
      } finally {
        await out.close();
      }
      const head = Buffer.alloc(2);
      const fd = fs.openSync(upload, 'r');
      fs.readSync(fd, head, 0, 2, 0);
      fs.closeSync(fd);
      if (head.toString('latin1') !== 'PK') return this.restore(upload);

      const file = path.join(dir, DB_NAME);
      const media: { folder: Folder; name: string; from: string }[] = [];
      const zip = openZip(upload, MAX_ENTRY);
      try {
        const db = zip.entries.find((e) => e.name === DB_NAME);
        if (!db) throw new Error('O ZIP não é uma cópia completa deste programa');
        fs.writeFileSync(file, db.read());
        for (const entry of zip.entries) {
          const [folder, name = ''] = entry.name.split('/') as [Folder, string];
          if (!folders.includes(folder) || !FOLDERS[folder].test(name) || entry.name !== `${folder}/${name}`) continue;
          const data = entry.read();
          const sound = folder === 'datasheets' ? `${sha256(data)}.pdf` === name : name.endsWith(`.${imageType(data)}`);
          if (!sound) throw new Error(`A cópia tem um arquivo danificado: ${entry.name}`);
          const from = path.join(dir, name);
          fs.writeFileSync(from, data);
          media.push({ folder, name, from });
        }
      } finally {
        zip.close();
      }
      await this.restore(file, () => {
        for (const m of media) {
          const target = path.join(this.dataDir, m.folder, m.name);
          // Os arquivos atuais ficam: a cópia de segurança do banco pode precisar deles.
          if (fs.existsSync(target)) continue;
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.renameSync(m.from, target);
        }
      });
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

  private async restore(file: string, addFiles = () => undefined as void): Promise<void> {
    Database.check(file);
    addFiles();
    const rev = this.stock.rev();
    const stamp = new Date().toISOString().replace(/[^\d]/g, '').slice(0, 17);
    await this.stock.db.copyTo(path.join(this.dir, `antes-de-restaurar-${stamp}.db`));
    this.prune(SAFETY, 3);
    this.stock.db.replaceWith(file);
    // A revisão nunca volta atrás, senão os aparelhos abertos não perceberiam a troca.
    this.stock.setMeta('rev', String(Math.max(rev, this.stock.rev()) + 1));
  }
}
