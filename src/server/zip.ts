// Grava e lê a cópia completa sem carregar tudo na memória: com muitos PDFs, ela não caberia em um Raspberry.
import fs from 'node:fs';
import { crc32, inflateRawSync } from 'node:zlib';
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';

export type Source = { name: string } & ({ file: string } | { data: Uint8Array });

/** O formato usado guarda posições em 32 bits. */
const MAX_TOTAL = 4e9;

export function checkZipSize(total: number): void {
  if (total > MAX_TOTAL) throw new Error('Os arquivos somam mais de 4 GB e não cabem em um ZIP. Copie a pasta de dados com o programa fechado.');
}

export async function* writeZip(sources: Source[]): AsyncGenerator<Uint8Array> {
  let ready: Uint8Array[] = [];
  const zip = new Zip((e, chunk) => {
    if (e) throw e;
    ready.push(chunk);
  });
  const flush = () => {
    const out = ready;
    ready = [];
    return out;
  };
  for (const s of sources) {
    const data = 'file' in s ? new Uint8Array(await fs.promises.readFile(s.file)) : s.data;
    // PDFs e imagens já vêm comprimidos.
    const entry = /\.(pdf|png|jpg|gif|webp)$/.test(s.name) ? new ZipPassThrough(s.name) : new ZipDeflate(s.name, { level: 6 });
    zip.add(entry);
    entry.push(data, true);
    yield* flush();
  }
  zip.end();
  yield* flush();
}

export interface Entry {
  name: string;
  size: number;
  read: () => Buffer;
}

const DAMAGED = () => new Error('O arquivo ZIP está danificado');

/** Lê a lista de arquivos pelo índice do fim do ZIP. O conteúdo só é lido, e conferido, em `read`. */
export function openZip(file: string, maxEntry: number): { entries: Entry[]; close: () => void } {
  const fd = fs.openSync(file, 'r');
  const total = fs.fstatSync(fd).size;
  const slice = (at: number, length: number) => {
    if (at < 0 || length < 0 || at + length > total) throw DAMAGED();
    const b = Buffer.alloc(length);
    if (fs.readSync(fd, b, 0, length, at) !== length) throw DAMAGED();
    return b;
  };
  try {
    const end = slice(Math.max(0, total - 65_557), Math.min(total, 65_557));
    const at = end.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
    if (at < 0 || at + 22 > end.length) throw DAMAGED();
    const index = slice(end.readUInt32LE(at + 16), end.readUInt32LE(at + 12));
    const entries: Entry[] = [];
    for (let p = 0, n = end.readUInt16LE(at + 10); n > 0; n--) {
      if (p + 46 > index.length || index.readUInt32LE(p) !== 0x02014b50) throw DAMAGED();
      const [method, crc, packed, size] = [index.readUInt16LE(p + 10), index.readUInt32LE(p + 16), index.readUInt32LE(p + 20), index.readUInt32LE(p + 24)];
      const [nameLength, extra, comment, start] = [index.readUInt16LE(p + 28), index.readUInt16LE(p + 30), index.readUInt16LE(p + 32), index.readUInt32LE(p + 42)];
      entries.push({
        name: index.toString('utf8', p + 46, p + 46 + nameLength),
        size,
        read: () => {
          if (size > maxEntry || packed > maxEntry) throw new Error('A cópia tem um arquivo maior que o permitido');
          const head = slice(start, 30);
          const raw = slice(start + 30 + head.readUInt16LE(26) + head.readUInt16LE(28), packed);
          let data: Buffer;
          try {
            data = method === 0 ? raw : inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) });
          } catch {
            throw DAMAGED();
          }
          if (data.length !== size || crc32(data) !== crc) throw DAMAGED();
          return data;
        },
      });
      p += 46 + nameLength + extra + comment;
    }
    return { entries, close: () => fs.closeSync(fd) };
  } catch (e) {
    fs.closeSync(fd);
    throw e;
  }
}
