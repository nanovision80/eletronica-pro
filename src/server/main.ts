import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import type { SearchSite } from '../domain/api';
import { createApp } from './app';
import { Copies } from './copies';
import { Datasheets } from './datasheets';
import { Database } from './db';
import { Images } from './images';
import { Projects } from './projects';
import { readSearches } from './searches';
import { Stock } from './stock';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(process.env.ESTOQUE_DADOS ?? path.join(here, 'dados'));
const publicDir = path.join(here, 'site');

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function readConfig(): { porta: number; nomes: string[]; buscas: SearchSite[] } {
  const file = path.join(dataDir, 'config.json');
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify({ porta: 3000, nomes: [] }, null, 2)}\n`);
  }
  try {
    const c = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const porta = Number(process.env.ESTOQUE_PORTA ?? c.porta ?? 3000);
    if (!Number.isInteger(porta) || porta < 1 || porta > 65535) throw new Error('a porta deve estar entre 1 e 65535');
    return { porta, nomes: Array.isArray(c.nomes) ? c.nomes.map(String) : [], buscas: readSearches(c.buscas) };
  } catch (e) {
    return fail(`O arquivo ${file} tem um erro: ${(e as Error).message}`);
  }
}

const config = readConfig();
/** Endereços para abrir em outro aparelho. Adaptadores virtuais de loopback, como o do Topaz, só respondem neste computador. */
const addresses = () =>
  Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) => (/loopback/i.test(name) ? [] : list ?? []))
    .filter((a) => a.family === 'IPv4' && !a.internal)
    .map((a) => `http://${a.address}:${config.porta}`);

let db: Database;
try {
  db = new Database(path.join(dataDir, 'estoque.db'));
} catch (e) {
  fail(`Não foi possível abrir o banco em ${dataDir}: ${(e as Error).message}`);
}
const stock = new Stock(db);
const images = new Images(dataDir);
const projects = new Projects(stock, images);
const datasheets = new Datasheets(stock, dataDir);
const copies = new Copies(stock, dataDir, () => [stock, projects, datasheets].forEach((x) => x.purge()));
const app = createApp({ stock, copies, projects, datasheets, images, searches: config.buscas, names: config.nomes, addresses, dataDir });

app.use('/assets/*', async (c, next) => {
  await next();
  if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
});
app.use(serveStatic({ root: publicDir }));
// Endereços das telas, como /estoque, são resolvidos no navegador.
app.get('*', (c) => {
  if (/\.\w+$/.test(c.req.path)) return c.notFound();
  c.header('Cache-Control', 'no-cache');
  return c.html(fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8'));
});

function openBrowser(): void {
  const url = `http://localhost:${config.porta}`;
  const [cmd, ...args] = process.platform === 'win32' ? ['cmd', '/c', 'start', '', url] : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url];
  spawn(cmd!, args, { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
}
const wantsBrowser = process.argv.includes('--abrir');

const copy = () => copies.daily().catch((e: unknown) => console.error('A cópia diária falhou:', e));
const server = serve({ fetch: app.fetch, port: config.porta }, () => {
  console.log(`\nEstoque de componentes em execução.\n\n  Neste computador:  http://localhost:${config.porta}`);
  addresses().forEach((a) => console.log(`  Na rede de casa:   ${a}`));
  console.log(`\n  Dados em:          ${dataDir}\n\nPara encerrar, feche esta janela ou pressione Ctrl+C.\n`);
  if (wantsBrowser) openBrowser();
  void copy();
});
// Restaurar uma cópia com muitos PDFs por Wi-Fi pode passar dos 5 minutos que o Node permite por padrão.
if ('requestTimeout' in server) server.requestTimeout = 60 * 60 * 1000;
const timer = setInterval(copy, 60 * 60 * 1000);

/** Quem ocupa a porta é este mesmo programa, já aberto? */
async function alreadyRunning(): Promise<boolean> {
  try {
    const res = await fetch(`http://localhost:${config.porta}/api/components`, { signal: AbortSignal.timeout(2000) });
    return 'catalogId' in ((await res.json()) as object);
  } catch {
    return false;
  }
}

server.on('error', async (e: NodeJS.ErrnoException) => {
  if (e.code === 'EADDRINUSE' && wantsBrowser && (await alreadyRunning())) {
    console.log('O programa já está aberto. Abrindo o navegador.');
    openBrowser();
    setTimeout(() => process.exit(0), 500);
    return;
  }
  fail(e.code === 'EADDRINUSE'
    ? `A porta ${config.porta} já está em uso. Talvez o programa já esteja aberto; se não, mude "porta" em ${path.join(dataDir, 'config.json')}.`
    : `Não foi possível iniciar: ${e.message}`);
});

let closing = false;
function stop() {
  if (closing) return;
  closing = true;
  clearInterval(timer);
  const end = () => {
    db.close();
    process.exit(0);
  };
  server.close(end);
  setTimeout(end, 2000).unref();
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, stop);
