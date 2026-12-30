import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import type { BackupInfo } from '../domain/api';
import { localDay, type Copies } from './copies';
import { bad, integer, isObj, readAction, readDraft, readRow } from './read';
import { guard } from './security';
import type { Stock } from './stock';

export interface AppOptions {
  stock: Stock;
  copies: Copies;
  names: string[];
  addresses: () => string[];
  dataDir: string;
}

const REASONS = ['cadastro', 'importação'];
const MB = 1024 * 1024;

export function createApp({ stock, copies, names, addresses, dataDir }: AppOptions): Hono {
  const app = new Hono();
  app.use(guard(names));
  const limit = (size: number) =>
    bodyLimit({ maxSize: size, onError: (c) => c.json({ message: `O arquivo passa do limite de ${size / MB} MB` }, 413) });
  app.use('/api/*', async (c, next) => {
    await next();
    if (!c.res.headers.has('cache-control')) c.header('Cache-Control', 'no-store');
  });
  app.use('/api/backup/restore', limit(200 * MB));
  app.use('/api/components/*', limit(20 * MB));
  app.use('/api/settings', limit(1 * MB));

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
    stock.setLowLimit(integer((await body(c)).lowLimit));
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
    const data = await copies.full();
    c.header('Content-Type', 'application/zip');
    c.header('Content-Disposition', `attachment; filename="estoque-completo-${localDay()}.zip"`);
    return c.body(data as Uint8Array<ArrayBuffer>);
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
      else await copies.restoreUpload(new Uint8Array(await c.req.arrayBuffer()));
    } catch (e) {
      throw bad((e as Error).message);
    }
    return c.json({ ok: true });
  });

  app.all('/api/*', (c) => c.json({ message: 'Endereço não encontrado' }, 404));

  app.onError((e, c) => {
    if (e instanceof HTTPException) return c.json({ message: e.message }, e.status);
    console.error(new Date().toISOString(), c.req.method, c.req.path, e);
    return c.json({ message: 'Erro interno no servidor. Nada foi gravado; veja os detalhes na janela do programa.' }, 500);
  });
  return app;
}
