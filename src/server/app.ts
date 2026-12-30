import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import type { BackupInfo, FindResult, SearchSite } from '../domain/api';
import { normalize } from '../domain/text';
import { localDay, type Copies } from './copies';
import type { Datasheets } from './datasheets';
import { FOLDERS, IMAGE_MIME, type ImageType } from './files';
import type { Images } from './images';
import type { Projects } from './projects';
import { bad, id, integer, isObj, list, readAction, readChoice, readDatasheet, readDraft, readImport, readRow, text } from './read';
import { guard } from './security';
import type { Stock } from './stock';

export interface AppOptions {
  stock: Stock;
  copies: Copies;
  projects: Projects;
  datasheets: Datasheets;
  images: Images;
  searches: SearchSite[];
  names: string[];
  addresses: () => string[];
  dataDir: string;
}

const REASONS = ['cadastro', 'importação'];
const MB = 1024 * 1024;

export function createApp({ stock, copies, projects, datasheets, images, searches, names, addresses, dataDir }: AppOptions): Hono {
  const app = new Hono();
  app.use(guard(names));
  const limit = (size: number) =>
    bodyLimit({ maxSize: size, onError: (c) => c.json({ message: `O arquivo passa do limite de ${size / MB} MB` }, 413) });
  app.use('/api/*', async (c, next) => {
    await next();
    if (!c.res.headers.has('cache-control')) c.header('Cache-Control', 'no-store');
  });
  app.use('/api/datasheets/*', limit(50 * MB));
  app.use('/api/projects/*', limit(5 * MB));
  app.use('/api/components/*', limit(20 * MB));
  app.use('/api/settings', limit(1 * MB));

  const units = (v: unknown) => {
    const n = integer(v, 1);
    if (n > 10_000) throw bad('Monte no máximo 10.000 unidades por vez');
    return n;
  };

  const body = async (c: { req: { json: () => Promise<unknown> } }) => {
    const v = await c.req.json().catch(() => null);
    if (!isObj(v)) throw bad('Pedido inválido');
    return v;
  };

  app.get('/api/components', (c) => {
    const etag = `"${stock.meta('catalogId')}-${stock.rev()}"`;
    c.header('ETag', etag);
    c.header('Cache-Control', 'no-cache');
    return c.req.header('if-none-match') === etag ? c.body(null, 304) : c.json(stock.snapshot());
  });

  app.post('/api/components/commit', async (c) => {
    const v = await body(c);
    if (!Array.isArray(v.rows) || !v.rows.length) throw bad('Nenhum item para gravar');
    const reason = REASONS.includes(v.reason as string) ? (v.reason as string) : 'cadastro';
    return c.json({ changed: stock.commit(v.rows.map(readRow), reason) });
  });

  app.put('/api/components/:id', async (c) => {
    const v = await body(c);
    stock.edit(c.req.param('id'), readDraft(v.draft), integer(v.version), readAction(v.action));
    return c.json({ ok: true });
  });

  app.post('/api/components/:id/quantity', async (c) => {
    const v = await body(c);
    const change = v.set === undefined ? { delta: integer(v.delta, -999_999_999) } : { set: integer(v.set), from: integer(v.from) };
    return c.json(stock.quantity(c.req.param('id'), change));
  });

  app.delete('/api/components/:id', (c) => {
    stock.delete(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.post('/api/components/:id/restore', (c) => {
    stock.restore(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/movements', (c) => {
    const n = Number(c.req.query('limit') ?? 20);
    return c.json(stock.movements(Number.isInteger(n) ? Math.min(Math.max(n, 1), 500) : 20, c.req.query('component')));
  });

  app.put('/api/settings', async (c) => {
    const v = await body(c);
    if (v.userName === undefined) stock.setLowLimit(integer(v.lowLimit));
    else stock.setUserName(text(v.userName, 40).replace(/\s+/g, ' ').trim());
    return c.json({ ok: true });
  });

  app.get('/api/backup', (c) =>
    c.json({
      copies: copies.list(),
      lastDownload: stock.meta('downloadedAt') ?? null,
      changedSinceDownload: stock.meta('downloadedRev') !== String(stock.rev()),
      addresses: addresses(),
      dataDir,
    } satisfies BackupInfo),
  );

  app.get('/api/backup/full', async (c) => {
    const data = await copies.full().catch((e: Error) => { throw bad(e.message); });
    c.header('Content-Type', 'application/zip');
    c.header('Content-Disposition', `attachment; filename="estoque-completo-${localDay()}.zip"`);
    return c.body(data);
  });

  app.post('/api/backup/downloaded', (c) => {
    stock.setMeta('downloadedAt', new Date().toISOString());
    stock.setMeta('downloadedRev', String(stock.rev()));
    return c.json({ ok: true });
  });

  app.post('/api/backup/restore', async (c) => {
    const name = c.req.query('copy');
    try {
      if (name) await copies.restoreCopy(name);
      else await copies.restoreUpload(c.req.raw.body);
    } catch (e) {
      throw bad((e as Error).message);
    }
    return c.json({ ok: true });
  });

  app.get('/api/projects', (c) => c.json(projects.list()));

  app.post('/api/projects', async (c) => {
    const { markdown, name, action } = readImport(await body(c));
    return c.json({ id: projects.add(markdown, name, action) });
  });

  app.get('/api/projects/export', (c) => {
    c.header('Content-Type', 'application/zip');
    c.header('Content-Disposition', `attachment; filename="projetos-${localDay()}.zip"`);
    return c.body(projects.export() as Uint8Array<ArrayBuffer>);
  });

  app.get('/api/projects/:id', (c) => c.json(projects.detail(c.req.param('id'), units(Number(c.req.query('units') ?? 1)))));

  app.put('/api/projects/:id/status', async (c) => {
    const v = await body(c);
    projects.setStatus(c.req.param('id'), text(v.status), integer(v.version));
    return c.json({ ok: true });
  });

  app.put('/api/projects/:id/choice', async (c) => {
    const v = await body(c);
    projects.choose(c.req.param('id'), text(v.line), readChoice(v));
    return c.json({ ok: true });
  });

  app.post('/api/projects/:id/images', (c) => {
    projects.retryImages(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.post('/api/projects/:id/builds', async (c) => {
    const v = await body(c);
    const expected = list(v.expected, (p) => {
      if (!isObj(p)) throw bad('Lista inválida');
      return { id: id(p.id), amount: integer(p.amount, 1) };
    });
    return c.json({ build: projects.build(c.req.param('id'), units(v.units), expected) });
  });

  app.post('/api/builds/:id/undo', (c) => {
    projects.undo(integer(Number(c.req.param('id'))));
    return c.json({ ok: true });
  });

  app.delete('/api/projects/:id', (c) => {
    projects.delete(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.post('/api/projects/:id/restore', (c) => {
    projects.restore(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/images/:name', (c) => {
    const name = c.req.param('name');
    const file = path.join(images.dir, name);
    if (!FOLDERS.imagens.test(name) || !fs.existsSync(file)) return c.json({ message: 'Imagem não encontrada' }, 404);
    c.header('Content-Type', IMAGE_MIME[name.split('.')[1] as ImageType]);
    c.header('Cache-Control', 'private, max-age=31536000, immutable');
    // Um SVG aberto direto no endereço não pode executar nada com a origem do programa.
    c.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    return c.body(fs.readFileSync(file) as Uint8Array<ArrayBuffer>);
  });

  app.get('/api/datasheets', (c) => c.json(datasheets.list()));

  app.post('/api/datasheets', async (c) => {
    const q = c.req.query();
    const input = readDatasheet({ title: q.title, reference: q.reference, components: c.req.queries('component') ?? [] });
    return c.json(datasheets.add(new Uint8Array(await c.req.arrayBuffer()), input));
  });

  app.get('/api/datasheets/:id/file', (c) => {
    const { title, data } = datasheets.file(c.req.param('id'));
    c.header('Content-Type', 'application/pdf');
    c.header('Content-Disposition', `inline; filename="datasheet.pdf"; filename*=UTF-8''${encodeURIComponent(`${title}.pdf`).replace(/['()*]/g, (x) => `%${x.charCodeAt(0).toString(16)}`)}`);
    return c.body(data as Uint8Array<ArrayBuffer>);
  });

  app.put('/api/datasheets/:id', async (c) => {
    datasheets.edit(c.req.param('id'), readDatasheet(await body(c)));
    return c.json({ ok: true });
  });

  app.delete('/api/datasheets/:id', (c) => {
    datasheets.delete(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.post('/api/datasheets/:id/restore', (c) => {
    datasheets.restore(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/api/searches', (c) => c.json(searches));

  /** A busca do painel cobre também projetos e datasheets. As peças são buscadas no navegador. */
  app.get('/api/find', (c) => {
    const words = normalize(c.req.query('q') ?? '').split(' ').filter(Boolean);
    const found: FindResult = words.length ? { projects: projects.search(words), datasheets: datasheets.search(words) } : { projects: [], datasheets: [] };
    return c.json(found);
  });

  app.all('/api/*', (c) => c.json({ message: 'Endereço não encontrado' }, 404));

  app.onError((e, c) => {
    if (e instanceof HTTPException) return c.json({ message: e.message }, e.status);
    console.error(new Date().toISOString(), c.req.method, c.req.path, e);
    return c.json({ message: 'Erro interno no servidor. Nada foi gravado; veja os detalhes na janela do programa.' }, 500);
  });
  return app;
}
