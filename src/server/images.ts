// Guarda uma cópia das imagens citadas nos projetos. A tela só mostra a cópia: o navegador nunca acessa outros sites.
import dns from 'node:dns';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import path from 'node:path';
import type { ProjectDetail } from '../domain/api';
import { IMAGE_MIME, imageType, openFolder, saveFile, sha256, type ImageType } from './files';

const MAX_SIZE = 10 * 1024 * 1024;
const MAX_IMAGES = 100;
const TIMEOUT = 20_000;
const REDIRECTS = 5;
const PARALLEL = 4;

// Um projeto baixado da internet não pode fazer o servidor consultar o roteador ou outro aparelho da casa.
// Uma lista por família: na mesma lista, o bloqueio de "::ffff:0:0" alcançaria todo endereço IPv4.
const reserved = { ipv4: new BlockList(), ipv6: new BlockList() };
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) reserved.ipv4.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 96], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) {
  reserved.ipv6.addSubnet(net, bits, 'ipv6');
}

export function isPublic(address: string): boolean {
  const family = ({ 4: 'ipv4', 6: 'ipv6' } as const)[isIP(address)];
  return family !== undefined && !reserved[family].check(address, family);
}

const LOCAL = 'O endereço é da rede local, e só imagens da internet são copiadas.';

/** Confere o endereço no momento da conexão: o nome não pode mudar de destino depois da conferência. */
const lookup: LookupFunction = (host, options, done) => {
  dns.lookup(host, { ...options, all: true }, (e, list) => {
    if (e) return done(e, '');
    if (!list.length || list.some((a) => !isPublic(a.address))) return done(new Error(LOCAL), '');
    if (options.all) return done(null, list);
    done(null, list[0]!.address, list[0]!.family);
  });
};

function get(url: URL, signal: AbortSignal): Promise<http.IncomingMessage> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(url.protocol) || (isIP(host) && !isPublic(host))) return Promise.reject(new Error(LOCAL));
  return new Promise((ok, no) => {
    const headers = { accept: 'image/*', 'accept-encoding': 'identity', 'user-agent': 'Mozilla/5.0 (compatible; estoque-componentes)' };
    (url.protocol === 'https:' ? https : http).get(url, { lookup, agent: false, signal, headers }, ok).on('error', no);
  });
}

export async function downloadImage(address: string): Promise<Uint8Array> {
  const signal = AbortSignal.timeout(TIMEOUT);
  let url = new URL(address);
  for (let hop = 0; hop <= REDIRECTS; hop++) {
    const res = await get(url, signal);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.destroy();
      url = new URL(res.headers.location, url);
      continue;
    }
    if (status !== 200) {
      res.destroy();
      throw new Error(`O site respondeu com o erro ${status}.`);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of res as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > MAX_SIZE) throw new Error('A imagem passa do limite de 10 MB.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  throw new Error('O endereço redireciona vezes demais.');
}

/** Falhas de rede vêm em inglês e com códigos; o resto já está pronto para exibir. */
function explain(e: unknown): string {
  const { code, name, message } = e as NodeJS.ErrnoException;
  if (name === 'AbortError' || name === 'TimeoutError' || code === 'ABORT_ERR') return 'O site demorou demais para responder.';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'O site não foi encontrado. Confira a conexão do servidor com a internet.';
  return code ? `Não foi possível conectar ao site (${code}).` : message;
}

const TYPES = Object.keys(IMAGE_MIME) as ImageType[];

export class Images {
  readonly dir: string;
  private readonly waiting = new Set<string>();
  private readonly errors = new Map<string, string>();

  constructor(dataDir: string, private readonly download: (url: string) => Promise<Uint8Array> = downloadImage) {
    this.dir = openFolder(dataDir, 'imagens');
  }

  private stored(url: string): string | undefined {
    const hash = sha256(url);
    return TYPES.map((t) => `${hash}.${t}`).find((name) => fs.existsSync(path.join(this.dir, name)));
  }

  state(url: string): ProjectDetail['images'][string] {
    const name = this.stored(url);
    if (name) return { local: `/api/images/${name}` };
    return this.waiting.has(url) ? { waiting: true } : { error: this.errors.get(url) ?? 'A imagem ainda não foi copiada.' };
  }

  /** Baixa o que falta. Uma imagem com problema não impede as outras. */
  async fetch(urls: string[]): Promise<void> {
    const queue = urls.filter((url) => !this.waiting.has(url) && !this.stored(url));
    queue.splice(MAX_IMAGES).forEach((url) => this.errors.set(url, `Só as primeiras ${MAX_IMAGES} imagens de um projeto são copiadas.`));
    queue.forEach((url) => this.waiting.add(url));
    const work = async () => {
      for (let url = queue.shift(); url !== undefined; url = queue.shift()) {
        try {
          const data = await this.download(url);
          const type = imageType(data);
          if (!type) throw new Error('O endereço não leva a uma imagem PNG, JPEG, GIF, WebP ou SVG.');
          saveFile(this.dir, `${sha256(url)}.${type}`, data);
          this.errors.delete(url);
        } catch (e) {
          this.errors.set(url, explain(e));
        } finally {
          this.waiting.delete(url);
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, work));
  }

  remove(urls: string[]): void {
    for (const url of urls) {
      const name = this.stored(url);
      if (name) fs.rmSync(path.join(this.dir, name), { force: true });
      this.errors.delete(url);
    }
  }
}
