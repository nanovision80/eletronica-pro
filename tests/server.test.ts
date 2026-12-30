import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeEach, describe as suite, expect, test } from 'vitest';
import { parseLine } from '../src/batch/parse';
import type { BackupInfo, Movement, StockResponse } from '../src/domain/api';
import { toDraft, type Component } from '../src/domain/component';
import { createApp } from '../src/server/app';
import { Copies } from '../src/server/copies';
import { Database } from '../src/server/db';
import { Stock } from '../src/server/stock';

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'estoque-teste-'));
let n = 0;
function start(dir = path.join(base, String(n++))) {
  const db = new Database(path.join(dir, 'estoque.db'));
  const stock = new Stock(db);
  const copies = new Copies(stock, dir);
  const app = createApp({ stock, copies, names: ['meu.nome'], addresses: () => [], dataDir: dir });
  const call = (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) =>
    app.request(url, {
      method,
      headers: { host: 'localhost:3000', 'x-estoque': '1', ...headers },
      ...(body === undefined ? {} : { body: body instanceof Uint8Array ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body) }),
    });
  const all = async () => (await (await call('GET', '/api/components')).json()) as StockResponse;
  const moves = async (q = '') => (await (await call('GET', `/api/movements${q}`)).json()) as Movement[];
  const add = async (...lines: string[]) => {
    const res = await call('POST', '/api/components/commit', { reason: 'cadastro', rows: lines.map((l) => ({ draft: parseLine(l).draft })) });
    expect(res.status, await res.clone().text()).toBe(200);
    return (await all()).items;
  };
  return { dir, db, stock, copies, app, call, all, moves, add };
}
let s: ReturnType<typeof start>;
beforeEach(() => { s = start(); });
afterAll(() => fs.rmSync(base, { recursive: true, force: true }));

const editBody = (c: Component, over: object = {}) => ({ version: c.version, draft: { ...toDraft(c), ...over } });

suite('estoque no servidor', () => {
  test('cadastra, lista e registra o histórico', async () => {
    const [c] = await s.add('resistor 4k7 1/4W 50');
    expect(c).toMatchObject({ type: 'resistor', quantity: 50, version: 1, lowLimit: null, specs: { resistencia: { base: 4700, raw: '4k7' } } });
    expect(await s.moves()).toMatchObject([{ before: 0, after: 50, reason: 'cadastro', label: 'Resistor 4,7 kΩ 0,25 W' }]);
  });

  test('dois aparelhos somando ao mesmo tempo não perdem nada', async () => {
    const [c] = await s.add('CI NE555 10');
    await Promise.all(Array.from({ length: 20 }, (_, i) => s.call('POST', `/api/components/${c!.id}/quantity`, { delta: i % 2 ? 1 : 2 })));
    expect((await s.all()).items[0]!.quantity).toBe(40);
    await s.call('POST', `/api/components/${c!.id}/quantity`, { delta: -100 });
    expect((await s.all()).items[0]!.quantity).toBe(0);
  });

  test('contagem só vale se ninguém mudou antes', async () => {
    const [c] = await s.add('CI NE555 10');
    expect((await s.call('POST', `/api/components/${c!.id}/quantity`, { set: 7, from: 9 })).status).toBe(409);
    expect((await s.call('POST', `/api/components/${c!.id}/quantity`, { set: 7, from: 10 })).status).toBe(200);
    expect((await s.moves())[0]).toMatchObject({ before: 10, after: 7, reason: 'contagem' });
  });

  test('edição de item já alterado em outro aparelho é recusada', async () => {
    const [c] = await s.add('CI NE555 10');
    await s.call('POST', `/api/components/${c!.id}/quantity`, { delta: 1 });
    expect((await s.call('PUT', `/api/components/${c!.id}`, editBody(c!, { notes: 'x' }))).status).toBe(409);
    const [now] = (await s.all()).items;
    expect(now).toMatchObject({ quantity: 11, notes: '' });
    expect((await s.call('PUT', `/api/components/${c!.id}`, editBody(now!, { notes: 'x', lowLimit: '3' }))).status).toBe(200);
    expect((await s.all()).items[0]).toMatchObject({ quantity: 11, notes: 'x', lowLimit: 3 });
  });

  test('repetido exige decisão; lote com problema não grava nada', async () => {
    await s.add('resistor 4k7 50');
    const rows = ['resistor 1k 5', 'resistor 4.7k 10'].map((l) => ({ draft: parseLine(l).draft }));
    expect((await s.call('POST', '/api/components/commit', { rows })).status).toBe(409);
    expect((await s.all()).items).toHaveLength(1);
    expect((await s.call('POST', '/api/components/commit', { rows: [rows[0], { ...rows[1], action: 'somar' }] })).status).toBe(200);
    expect((await s.all()).items.map((c) => c.quantity).sort((a, b) => a - b)).toEqual([5, 60]);
  });

  test('itens do mesmo lote mantêm a ordem digitada, mesmo após alterações', async () => {
    const values = Array.from({ length: 30 }, (_, i) => `REF${i}`);
    const items = await s.add(...values.map((v) => `CI ${v} 1`));
    await s.call('POST', `/api/components/${items[4]!.id}/quantity`, { delta: 1 });
    await s.call('DELETE', `/api/components/${items[7]!.id}`);
    await s.call('POST', `/api/components/${items[7]!.id}/restore`);
    expect((await s.all()).items.map((c) => c.reference)).toEqual(values);
  });

  test('editar até ficar igual a outro junta os dois', async () => {
    const [a, b] = await s.add('resistor 4k7 50', 'resistor 1k 5');
    const edited = editBody(b!, { specs: { resistencia: '4k7' }, resolved: {} });
    expect((await s.call('PUT', `/api/components/${b!.id}`, edited)).status).toBe(409);
    expect((await s.call('PUT', `/api/components/${b!.id}`, { ...edited, action: 'somar' })).status).toBe(200);
    expect((await s.all()).items).toMatchObject([{ id: a!.id, quantity: 55 }]);
  });

  test('excluir e desfazer', async () => {
    const [c] = await s.add('CI NE555 10');
    await s.call('DELETE', `/api/components/${c!.id}`);
    expect((await s.all()).items).toEqual([]);
    expect((await s.call('DELETE', `/api/components/${c!.id}`)).status).toBe(404);
    await s.call('POST', `/api/components/${c!.id}/restore`);
    expect((await s.all()).items).toMatchObject([{ id: c!.id, quantity: 10 }]);
    expect((await s.moves()).map((m) => [m.before, m.after])).toEqual([[0, 10], [10, 0], [0, 10]]);
  });

  test('responde 304 quando nada mudou', async () => {
    const etag = (await s.call('GET', '/api/components')).headers.get('etag')!;
    expect((await s.call('GET', '/api/components', undefined, { 'if-none-match': etag })).status).toBe(304);
    await s.add('CI NE555 1');
    expect((await s.call('GET', '/api/components', undefined, { 'if-none-match': etag })).status).toBe(200);
  });

  test('dados malformados são recusados sem erro interno', async () => {
    const draft = parseLine('CI NE555 1').draft;
    for (const rows of [[], [null], [{}], 'x', [{ draft: { ...draft, type: '__proto__' } }], [{ draft: { ...draft, quantity: '-1' } }], [{ draft: { ...draft, quantity: 5 } }],
      [{ draft: { ...draft, datasheetUrl: 'javascript:alert(1)' } }], [{ draft: { ...draft, resolved: { tensaoAlimentacao: { base: null, raw: '' } } } }], [{ draft, action: 'apagar' }]]) {
      expect((await s.call('POST', '/api/components/commit', { rows })).status, JSON.stringify(rows)).toBe(400);
    }
    for (const q of [{}, { delta: 1.5 }, { delta: '1' }, { set: -1, from: 0 }]) expect((await s.call('POST', '/api/components/abc/quantity', q)).status).toBe(400);
    expect((await s.all()).items).toEqual([]);
  });

  test('reabrir o banco mantém tudo', async () => {
    await s.add('CI NE555 10');
    s.db.close();
    expect((await start(s.dir).all()).items).toMatchObject([{ reference: 'NE555', quantity: 10 }]);
  });
});

suite('segurança', () => {
  const post = (headers: Record<string, string>) => s.app.request('/api/settings', { method: 'PUT', headers: { host: '192.168.0.10:3000', ...headers }, body: '{"lowLimit":9}' });
  test('gravação vinda de outro site é recusada', async () => {
    expect((await post({})).status).toBe(403);
    expect((await post({ 'x-estoque': '1', origin: 'http://malicioso.com' })).status).toBe(403);
    expect((await post({ 'x-estoque': '1', 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect((await post({ 'x-estoque': '1', origin: 'http://192.168.0.10:3000', 'sec-fetch-site': 'same-origin' })).status).toBe(200);
  });
  test('só endereços conhecidos são atendidos', async () => {
    const get = async (host: string) => (await s.app.request('/api/components', { headers: { host } })).status;
    for (const h of ['localhost:3000', '192.168.0.10:3000', '[::1]:3000', 'meu.nome', os.hostname(), `${os.hostname()}.local:3000`]) expect(await get(h), h).toBe(200);
    for (const h of ['malicioso.com', 'localhost.malicioso.com', '192.168.0.10.malicioso.com', '']) expect(await get(h), h).toBe(403);
  });
  test('leitura não é liberada para outros sites', async () => {
    const res = await s.call('GET', '/api/components', undefined, { origin: 'http://malicioso.com' });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  });
});

suite('cópias', () => {
  const info = async () => (await (await s.call('GET', '/api/backup')).json()) as BackupInfo;
  test('uma por dia com mudança, até 14', async () => {
    const [c] = await s.add('CI NE555 1');
    expect(await s.copies.daily('2027-01-01')).toBe(true);
    expect(await s.copies.daily('2027-01-02')).toBe(false);
    for (let d = 2; d <= 20; d++) {
      await s.call('POST', `/api/components/${c!.id}/quantity`, { delta: 1 });
      expect(await s.copies.daily(`2027-01-${String(d).padStart(2, '0')}`)).toBe(true);
      expect(await s.copies.daily(`2027-01-${String(d).padStart(2, '0')}`)).toBe(false);
    }
    const names = fs.readdirSync(s.copies.dir).sort();
    expect(names).toHaveLength(14);
    expect(names[0]).toBe('estoque-2027-01-07.db');
  });

  test('cópia completa restaura em uma pasta nova', async () => {
    await s.add('resistor 4k7 50', 'CI NE555 3');
    await s.call('PUT', '/api/settings', { lowLimit: 8 });
    const zip = new Uint8Array(await (await s.call('GET', '/api/backup/full')).arrayBuffer());
    const [before, history] = [await s.all(), await s.moves()];
    const other = start();
    await other.add('CI LM358 9');
    const old = (await other.all()).rev;
    expect((await other.call('POST', '/api/backup/restore', zip)).status).toBe(200);
    const after = await other.all();
    expect(after).toMatchObject({ items: before.items, lowLimit: 8, catalogId: before.catalogId });
    expect(after.rev).toBeGreaterThan(old);
    expect(await other.moves()).toEqual(history);
    // O que havia antes pode ser recuperado.
    const [safety] = other.copies.list();
    expect((await other.call('POST', `/api/backup/restore?copy=${safety!.name}`)).status).toBe(200);
    expect((await other.all()).items).toMatchObject([{ reference: 'LM358' }]);
    expect(fs.readdirSync(path.join(other.dir, 'temp'))).toEqual([]);
  });

  test('arquivo errado não altera nada', async () => {
    await s.add('CI NE555 1');
    const other = path.join(base, 'outro.db');
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(other);
    db.exec('CREATE TABLE a (b)');
    db.close();
    const full = new Uint8Array(await (await s.call('GET', '/api/backup/full')).arrayBuffer());
    for (const b of [strToU8('qualquer coisa'), new Uint8Array(0), zipSync({ 'a.txt': strToU8('x') }), full.slice(0, 900), new Uint8Array(fs.readFileSync(other))]) {
      const res = await s.call('POST', '/api/backup/restore', b);
      expect(res.status).toBe(400);
    }
    expect((await s.call('POST', '/api/backup/restore?copy=../estoque.db')).status).toBe(400);
    expect((await s.all()).items).toHaveLength(1);
    expect((await info()).copies).toEqual([]);
  });

  test('lembrete de baixar a cópia', async () => {
    await s.add('CI NE555 1');
    expect((await info()).changedSinceDownload).toBe(true);
    await s.call('POST', '/api/backup/downloaded');
    expect((await info()).changedSinceDownload).toBe(false);
  });
});
