// Arquivos guardados fora do banco: os PDFs e as cópias das imagens dos projetos.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { uid } from '../domain/text';

/** Pastas dentro de `dados`, com os únicos nomes aceitos em cada uma. A cópia completa leva as duas. */
export const FOLDERS = {
  datasheets: /^[0-9a-f]{64}\.pdf$/,
  imagens: /^[0-9a-f]{64}\.(png|jpg|gif|webp|svg)$/,
};
export type Folder = keyof typeof FOLDERS;

export const sha256 = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');

/** Só aparece com o nome final quando está completo. */
export function saveFile(dir: string, name: string, data: Uint8Array): void {
  const partial = path.join(dir, `${uid()}.parcial`);
  try {
    fs.writeFileSync(partial, data);
    fs.renameSync(partial, path.join(dir, name));
  } finally {
    fs.rmSync(partial, { force: true });
  }
}

/** Cria a pasta e apaga o que uma gravação interrompida deixou. */
export function openFolder(dataDir: string, folder: Folder): string {
  const dir = path.join(dataDir, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.readdirSync(dir).filter((n) => n.endsWith('.parcial')).forEach((n) => fs.rmSync(path.join(dir, n), { force: true }));
  return dir;
}

export type ImageType = 'png' | 'jpg' | 'gif' | 'webp' | 'svg';
export const IMAGE_MIME: Record<ImageType, string> = {
  png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
};

/** Formato pelo conteúdo, sem confiar no nome nem no que o site declara. */
export function imageType(data: Uint8Array): ImageType | null {
  const head = Buffer.from(data.subarray(0, 4096));
  const bytes = head.toString('latin1');
  if (bytes.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (bytes.startsWith('\xff\xd8\xff')) return 'jpg';
  if (/^GIF8[79]a/.test(bytes)) return 'gif';
  if (/^RIFF[\s\S]{4}WEBP/.test(bytes)) return 'webp';
  const text = head.toString('utf8').replace(/^﻿/, '').replace(/<!--[\s\S]*?-->/g, '');
  return /^\s*(<\?xml[^>]*>\s*)?(<!DOCTYPE\s[^>[]*(\[[\s\S]*?\]\s*)?>\s*)?<svg[\s>]/i.test(text) ? 'svg' : null;
}
