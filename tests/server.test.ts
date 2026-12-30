import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterAll, beforeEach, describe as suite, expect, test } from 'vitest';
import { parseLine } from '../src/batch/parse';
import type { BackupInfo, Datasheet, FindResult, Movement, ProjectDetail, ProjectSummary, StockResponse } from '../src/domain/api';
import { toDraft, type Component } from '../src/domain/component';
import { createApp } from '../src/server/app';
import { totals } from '../src/projects/match';
import { Copies } from '../src/server/copies';
import { Datasheets } from '../src/server/datasheets';
import { Database } from '../src/server/db';
import { imageType } from '../src/server/files';
import { downloadImage, Images, isPublic } from '../src/server/images';
import { Projects } from '../src/server/projects';
import { readSearches } from '../src/server/searches';
import { Stock } from '../src/server/stock';

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'estoque-teste-'));
let n = 0;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
/** Só `https://ok/` responde; o resto falha, como um site fora do ar. */
const fakeDownload = async (url: string) => {
  await new Promise((ok) => { setTimeout(ok, 30); });
  if (!url.startsWith('https://ok/')) throw new Error('O site respondeu com o erro 404.');
  return url.endsWith('.html') ? strToU8('<html>') : PNG;
};
const opened: Database[] = [];
function start(dir = path.join(base, String(n++))) {
  const db = new Database(path.join(dir, 'estoque.db'));
  opened.push(db);
  const stock = new Stock(db);
  const images = new Images(dir, fakeDownload);
  const projects = new Projects(stock, images);
  const datasheets = new Datasheets(stock, dir);
  const copies = new Copies(stock, dir, () => [stock, projects, datasheets].forEach((x) => x.purge()));
  const app = createApp({ stock, copies, projects, datasheets, images, searches: readSearches(undefined), names: ['meu.nome'], addresses: () => [], dataDir: dir });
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
  return { dir, db, stock, projects, datasheets, copies, app, call, all, moves, add };
}
let s: ReturnType<typeof start>;
beforeEach(() => { s = start(); });
afterAll(() => {
  // O Windows não apaga um banco aberto.
  for (const db of opened) {
    try { db.close(); } catch { /* já fechado pelo próprio teste */ }
  }
  fs.rmSync(base, { recursive: true, force: true });
});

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

  test('o nome mostrado na saudação vale para todos os aparelhos e pode ser apagado', async () => {
    expect((await s.all()).userName).toBe('');
    const before = (await s.all()).rev;
    expect((await s.call('PUT', '/api/settings', { userName: '  Ana   Maria ' })).status).toBe(200);
    expect(await s.all()).toMatchObject({ userName: 'Ana Maria', lowLimit: 5, rev: before + 1 });
    expect((await s.call('PUT', '/api/settings', { userName: 'x'.repeat(41) })).status).toBe(400);
    expect((await s.call('PUT', '/api/settings', { userName: 7 })).status).toBe(400);
    expect((await s.all()).userName).toBe('Ana Maria');
    await s.call('PUT', '/api/settings', { userName: '' });
    expect(await s.all()).toMatchObject({ userName: '', lowLimit: 5 });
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

const json = async <T>(res: Response | Promise<Response>, status = 200): Promise<T> => {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
};
const md = (title: string, rows: string[], extra = '') =>
  `---\r\ntitulo: ${title}\r\nsituacao: ideia\r\n---\r\n\r\n## Lista de materiais\r\n\r\n| Qtd | Componente | Observação |\r\n|---:|---|---|\r\n${rows.map((r) => `| ${r} | |\r\n`).join('')}\r\n## Montagem\r\n${extra}`;
const PISCA = md('Pisca-pisca', ['1 | CI NE555P DIP-8', '2 | resistor 10k 1/4W', '1 | LED vermelho 5mm']);
const PARTS = ['CI NE555P DIP-8 5', 'resistor 10k 1/4W 3', 'resistor 10k 1/4W 1% 4', 'LED vermelho 5mm 9'];

const addProject = async (markdown: string, more: object = {}) => (await json<{ id: string }>(s.call('POST', '/api/projects', { markdown, name: 'arquivo.md', ...more }))).id;
const project = (id: string, units = 1) => json<ProjectDetail>(s.call('GET', `/api/projects/${id}?units=${units}`));
const build = async (id: string, units = 1) => s.call('POST', `/api/projects/${id}/builds`, { units, expected: totals((await project(id, units)).lines) });
const quantities = async () => (await s.all()).items.map((c) => c.quantity);

suite('projetos', () => {
  test('importa, lista e devolve o texto idêntico', async () => {
    await s.add(...PARTS);
    const odd = '\uFEFF# Só texto  \r\n\tcom\nquebras misturadas e “acentos” 🙂';
    const [a, b] = [await addProject(PISCA), await addProject(odd)];
    expect((await project(a)).markdown).toBe(PISCA);
    expect(await project(b)).toMatchObject({ markdown: odd, title: 'Só texto', hasMaterials: false, ready: false, lines: [] });
    const zip = unzipSync(new Uint8Array(await (await s.call('GET', '/api/projects/export')).arrayBuffer()));
    expect(Object.fromEntries(Object.entries(zip).map(([k, v]) => [k, new TextDecoder('utf-8', { ignoreBOM: true }).decode(v)]))).toEqual({ 'pisca-pisca.md': PISCA, 'so-texto.md': odd });
    const list = await json<ProjectSummary[]>(s.call('GET', '/api/projects'));
    expect(list.find((p) => p.id === a)).toMatchObject({ title: 'Pisca-pisca', status: 'ideia', ready: true, counts: { tem: 3, falta: 0 } });
    expect(list.find((p) => p.id === a)!.uses).toHaveLength(4);
  });

  test('título repetido exige decisão; atualizar mantém escolhas e montagens', async () => {
    await s.add(...PARTS, 'LED azul 5mm 9');
    const id = await addProject(PISCA);
    const blue = (await s.all()).items.find((c) => c.specs.cor === 'azul')!.id;
    await json(s.call('PUT', `/api/projects/${id}/choice`, { line: 'led vermelho 5mm', choice: [blue] }));
    await json(s.call('PUT', `/api/projects/${id}/choice`, { line: 'ci ne555p dip-8', choice: 'não controlar' }));
    await json(build(id));
    await json(s.call('POST', '/api/projects', { markdown: PISCA, name: '' }), 409);
    const next = md('PISCA-pisca', ['3 | resistor 10k 1/4W', '1 | LED vermelho 5mm']);
    expect(await addProject(next, { action: 'atualizar', target: id })).toBe(id);
    const now = await project(id);
    expect(now).toMatchObject({ markdown: next, builds: [{ units: 1, undoneAt: null }], lines: [{ manual: false }, { manual: true, picks: [{ id: blue, amount: 1 }] }] });
    expect(s.db.all('SELECT line FROM project_links')).toHaveLength(1);
    expect(await addProject(next, { action: 'separado' })).not.toBe(id);
    await json(s.call('POST', '/api/projects', { markdown: next, name: '', action: 'atualizar', target: 'nao-existe' }), 404);
  });

  test('situação muda só o cabeçalho e recusa dados antigos', async () => {
    const id = await addProject(PISCA);
    const { version } = await project(id);
    await json(s.call('PUT', `/api/projects/${id}/status`, { status: 'em andamento', version }));
    expect(await project(id)).toMatchObject({ status: 'em andamento', markdown: PISCA.replace('situacao: ideia', 'situacao: em andamento') });
    await json(s.call('PUT', `/api/projects/${id}/status`, { status: 'concluído', version }), 409);
    await json(s.call('PUT', `/api/projects/${id}/status`, { status: 'outra', version: version + 1 }), 400);
  });

  test('montar desconta tudo de uma vez; desfazer restaura as quantidades exatas', async () => {
    await s.add(...PARTS);
    const id = await addProject(PISCA);
    await json(build(id, 2));
    expect(await quantities()).toEqual([3, 0, 3, 7]);
    expect((await s.moves())[0]).toMatchObject({ reason: 'montagem', project: 'Pisca-pisca', projectId: id });
    const [b] = (await project(id)).builds;
    // Mudanças feitas depois da montagem não se perdem.
    const led = (await s.all()).items[3]!;
    await s.call('POST', `/api/components/${led.id}/quantity`, { delta: 10 });
    await json(s.call('POST', `/api/builds/${b!.id}/undo`));
    expect(await quantities()).toEqual([5, 3, 4, 19]);
    expect((await project(id)).builds[0]!.undoneAt).toBeTruthy();
    await json(s.call('POST', `/api/builds/${b!.id}/undo`), 409);
    expect(await quantities()).toEqual([5, 3, 4, 19]);
  });

  test('com peça em falta ou em dúvida, nada é descontado', async () => {
    await s.add('CI NE555P DIP-8 5', 'resistor 10k 1/4W 3');
    const id = await addProject(PISCA);
    const before = [await s.all(), await s.moves()];
    expect((await json<{ message: string }>(build(id), 409)).message).toContain('LED vermelho 5mm');
    await s.add('LED azul 5mm 3');
    expect((await json<{ message: string }>(build(id), 409)).message).toContain('Confirme antes');
    expect((await s.all()).items.slice(0, 2)).toEqual((before[0] as StockResponse).items);
    expect(await s.moves()).toHaveLength((before[1] as Movement[]).length + 1);
    expect((await project(id)).builds).toEqual([]);
  });

  test('estoque alterado depois da conferência impede a montagem', async () => {
    const items = await s.add(...PARTS);
    const id = await addProject(PISCA);
    const expected = totals((await project(id, 2)).lines);
    await s.call('POST', `/api/components/${items[1]!.id}/quantity`, { delta: -2 });
    expect((await json<{ message: string }>(s.call('POST', `/api/projects/${id}/builds`, { units: 2, expected }), 409)).message).toContain('mudou em outro aparelho');
    expect(await quantities()).toEqual([5, 1, 4, 9]);
  });

  test('desfazer traz de volta uma peça excluída, só com as unidades devolvidas', async () => {
    const items = await s.add(...PARTS);
    const id = await addProject(PISCA);
    const { build: b } = await json<{ build: number }>(build(id));
    await s.call('DELETE', `/api/components/${items[3]!.id}`);
    await json(s.call('POST', `/api/builds/${b}/undo`));
    expect(await quantities()).toEqual([5, 3, 4, 1]);
    const again = await json<{ build: number }>(build(id));
    await s.call('DELETE', `/api/components/${items[0]!.id}`);
    s.stock.purge(Date.now() + 40 * 864e5);
    const rest = await quantities();
    expect((await json<{ message: string }>(s.call('POST', `/api/builds/${again.build}/undo`), 409)).message).toContain('mais de 30 dias');
    expect(await quantities()).toEqual(rest);
  });

  test('juntar peças leva as escolhas e os datasheets', async () => {
    const [a, b] = await s.add('resistor 4k7 50', 'resistor 1k 5');
    const id = await addProject(md('X', ['1 | resistor 2k']));
    await json(s.call('PUT', `/api/projects/${id}/choice`, { line: 'resistor 2k', choice: [b!.id] }));
    const pdf = await json<{ id: string }>(upload('a', [b!.id]));
    await json(s.call('PUT', `/api/components/${b!.id}`, { ...editBody(b!, { specs: { resistencia: '4k7' }, resolved: {} }), action: 'somar' }));
    expect((await project(id)).lines[0]).toMatchObject({ status: 'tem', manual: true, serves: [a!.id] });
    expect((await json<Datasheet[]>(s.call('GET', '/api/datasheets')))[0]).toMatchObject({ id: pdf.id, components: [a!.id] });
  });

  test('excluir, desfazer e apagar de vez', async () => {
    const id = await addProject(md('A', ['1 | x'], '![](https://ok/a.png) ![](https://ok/b.png)'));
    await s.projects.background;
    const other = await addProject(md('B', ['1 | x'], '![](https://ok/b.png)'));
    const files = () => fs.readdirSync(path.join(s.dir, 'imagens')).length;
    expect(files()).toBe(2);
    await json(s.call('DELETE', `/api/projects/${id}`));
    await json(s.call('GET', `/api/projects/${id}`), 404);
    await json(s.call('POST', `/api/projects/${id}/restore`));
    await project(id);
    await json(s.call('DELETE', `/api/projects/${id}`));
    s.projects.purge();
    expect(files()).toBe(2);
    s.projects.purge(Date.now() + 40 * 864e5);
    expect(files()).toBe(1);
    expect((await project(other)).images).toMatchObject({ 'https://ok/b.png': { local: expect.stringMatching(/^\/api\/images\//) } });
  });

  test('imagens: copia, mostra o erro de cada uma e serve só o que é imagem', async () => {
    const id = await addProject(md('A', ['1 | x'], '![](https://ok/a.png) ![](https://fora/b.png) ![](https://ok/pagina.html)'));
    expect((await project(id)).images['https://ok/a.png']).toEqual({ waiting: true });
    const rev = s.stock.rev();
    await s.projects.background;
    expect(s.stock.rev()).toBeGreaterThan(rev);
    const { images } = await project(id);
    expect(images['https://fora/b.png']).toEqual({ error: 'O site respondeu com o erro 404.' });
    expect(images['https://ok/pagina.html']).toEqual({ error: expect.stringContaining('não leva a uma imagem') });
    const { local } = images['https://ok/a.png'] as { local: string };
    const res = await s.call('GET', local);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
    for (const name of ['..%2Festoque.db', 'x.png', `${'0'.repeat(64)}.png`]) expect((await s.call('GET', `/api/images/${name}`)).status).toBe(404);
  });

  test('pedidos malformados', async () => {
    for (const body of [{}, { markdown: 5 }, { markdown: ' ' }, { markdown: 'a\0b' }, { markdown: '\ud800' }, { markdown: 'x', action: 'apagar' }, { markdown: 'x', action: 'atualizar', target: '' }]) await json(s.call('POST', '/api/projects', body), 400);
    const id = await addProject(PISCA);
    for (const choice of [undefined, [], ['../x'], 5]) await json(s.call('PUT', `/api/projects/${id}/choice`, { line: 'led vermelho 5mm', choice }), 400);
    await json(s.call('PUT', `/api/projects/${id}/choice`, { line: 'led vermelho 5mm', choice: ['nao-existe'] }), 404);
    await json(s.call('PUT', `/api/projects/${id}/choice`, { line: 'outra', choice: 'não controlar' }), 409);
    for (const body of [{ units: 0, expected: [] }, { units: 1 }, { units: 1, expected: [null] }, { units: 1e6, expected: [] }]) await json(s.call('POST', `/api/projects/${id}/builds`, body), 400);
    await json(s.call('GET', `/api/projects/${id}?units=abc`), 400);
    await json(s.call('POST', '/api/builds/99/undo'), 404);
  });
});

const pdfBytes = (text: string) => strToU8(`%PDF-1.4\n${text}\n%%EOF\n`);
const upload = (text: string, components: string[] = [], title = text, reference = '') =>
  s.call('POST', `/api/datasheets?${new URLSearchParams([['title', title], ['reference', reference], ...components.map((c) => ['component', c])])}`, pdfBytes(text));

suite('datasheets', () => {
  const list = () => json<Datasheet[]>(s.call('GET', '/api/datasheets'));

  test('envia, liga, abre e não duplica', async () => {
    const [a, b] = await s.add('CI NE555P 5', 'CI LM358 5');
    const first = await json<{ id: string; created: boolean }>(upload('conteúdo', [a!.id], 'NE555: “timer”', 'NE555'));
    expect(first.created).toBe(true);
    expect(await json(upload('conteúdo', [b!.id], 'outro nome'))).toEqual({ id: first.id, created: false });
    expect(await list()).toMatchObject([{ title: 'NE555: “timer”', reference: 'NE555', components: [a!.id, b!.id], missing: false }]);
    expect(fs.readdirSync(path.join(s.dir, 'datasheets'))).toHaveLength(1);
    const res = await s.call('GET', `/api/datasheets/${first.id}/file`);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(decodeURIComponent(/filename\*=UTF-8''(.*)$/.exec(res.headers.get('content-disposition')!)![1]!)).toBe('NE555: “timer”.pdf');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(pdfBytes('conteúdo'));
  });

  test('só aceita PDF inteiro, com título e peças que existem', async () => {
    const url = '/api/datasheets?title=x';
    for (const body of [strToU8('<html>'), new Uint8Array(0), pdfBytes('x'.repeat(9000)).slice(0, 8000)]) await json(s.call('POST', url, body), 400);
    await json(s.call('POST', '/api/datasheets', pdfBytes('x')), 400);
    await json(upload('x', ['nao-existe']), 404);
    expect((await s.call('POST', url, new Uint8Array(50 * 1024 * 1024 + 1))).status).toBe(413);
    expect(await list()).toEqual([]);
    expect(fs.readdirSync(path.join(s.dir, 'datasheets'))).toEqual([]);
  });

  test('edita, exclui, desfaz e apaga de vez', async () => {
    const [a] = await s.add('CI NE555P 5');
    const { id } = await json<{ id: string }>(upload('x', [a!.id]));
    await json(s.call('PUT', `/api/datasheets/${id}`, { title: 'Novo', reference: 'R', components: [] }));
    expect(await list()).toMatchObject([{ title: 'Novo', reference: 'R', components: [] }]);
    // Editar enquanto a peça está excluída não perde a ligação, se a exclusão for desfeita.
    await json(s.call('PUT', `/api/datasheets/${id}`, { title: 'Novo', reference: 'R', components: [a!.id] }));
    await s.call('DELETE', `/api/components/${a!.id}`);
    await json(s.call('PUT', `/api/datasheets/${id}`, { title: 'Novo', reference: 'R', components: [] }));
    await s.call('POST', `/api/components/${a!.id}/restore`);
    expect((await list())[0]!.components).toEqual([a!.id]);
    await json(s.call('DELETE', `/api/datasheets/${id}`));
    expect(await list()).toEqual([]);
    await json(s.call('POST', `/api/datasheets/${id}/restore`));
    expect(await list()).toHaveLength(1);
    await json(s.call('DELETE', `/api/datasheets/${id}`));
    // Enviar de novo um PDF excluído o traz de volta com os novos dados.
    expect(await json(upload('x', [a!.id], 'De volta'))).toEqual({ id, created: true });
    expect(await list()).toMatchObject([{ title: 'De volta', components: [a!.id] }]);
    await json(s.call('DELETE', `/api/datasheets/${id}`));
    s.datasheets.purge(Date.now() + 40 * 864e5);
    expect(fs.readdirSync(path.join(s.dir, 'datasheets'))).toEqual([]);
  });

  test('PDF apagado da pasta é indicado e volta com um novo envio', async () => {
    const { id } = await json<{ id: string }>(upload('x'));
    const dir = path.join(s.dir, 'datasheets');
    fs.rmSync(path.join(dir, fs.readdirSync(dir)[0]!));
    expect(await list()).toMatchObject([{ missing: true }]);
    await json(s.call('GET', `/api/datasheets/${id}/file`), 404);
    await json(upload('x'));
    expect(await list()).toMatchObject([{ missing: false }]);
  });

  test('busca do painel em projetos e datasheets', async () => {
    await addProject(PISCA);
    await json(upload('x', [], 'Folha do temporizador', 'NE555'));
    const find = (q: string) => json<FindResult>(s.call('GET', `/api/find?q=${encodeURIComponent(q)}`));
    expect(await find('ne555')).toMatchObject({ projects: [{ title: 'Pisca-pisca' }], datasheets: [{ title: 'Folha do temporizador' }] });
    expect(await find('TEMPORIZADOR folha')).toMatchObject({ projects: [], datasheets: [{}] });
    expect(await find(' ')).toEqual({ projects: [], datasheets: [] });
  });

  test('sites da busca externa vêm da configuração', () => {
    expect(readSearches(undefined).map((x) => x.name)).toEqual(['Octopart', 'AllDatasheet', 'Mouser', 'DigiKey', 'Google']);
    expect(readSearches([{ nome: 'A', endereco: 'https://a/?q={q}' }])).toEqual([{ name: 'A', url: 'https://a/?q={q}' }]);
    for (const bad of ['x', [{}], [null], [{ nome: 'A', endereco: 'javascript:{q}' }], [{ nome: 'A', endereco: 'https://a/' }]]) expect(() => readSearches(bad)).toThrow();
  });
});

suite('cópia completa com arquivos', () => {
  test('restaura estoque, projetos, montagens, PDFs e imagens em uma pasta nova', async () => {
    const [a] = await s.add(...PARTS);
    const markdown = `${PISCA}![](https://ok/a.png)`;
    const id = await addProject(markdown);
    await s.projects.background;
    const { build: b } = await json<{ build: number }>(build(id));
    const pdf = await json<{ id: string }>(upload('conteúdo', [a!.id], 'Folha'));
    const zip = new Uint8Array(await (await s.call('GET', '/api/backup/full')).arrayBuffer());
    expect(Object.keys(unzipSync(zip)).map((k) => k.replace(/[0-9a-f]{64}/, '#'))).toEqual(['estoque.db', 'LEIA-ME.txt', 'datasheets/#.pdf', 'imagens/#.png']);
    const before = [await s.all(), await s.moves(), await project(id)] as const;

    const old = s;
    s = start();
    await json(upload('de antes'));
    await json(s.call('POST', '/api/backup/restore', zip));
    expect((await s.all()).items).toEqual(before[0].items);
    expect(await s.moves()).toEqual(before[1]);
    expect(await project(id)).toEqual(before[2]);
    expect(new Uint8Array(await (await s.call('GET', `/api/datasheets/${pdf.id}/file`)).arrayBuffer())).toEqual(pdfBytes('conteúdo'));
    await json(s.call('POST', `/api/builds/${b}/undo`));
    expect(await quantities()).toEqual([5, 3, 4, 9]);
    // Voltar à cópia de segurança encontra o PDF que havia antes.
    await json(s.call('POST', `/api/backup/restore?copy=${s.copies.list()[0]!.name}`));
    expect(await json<Datasheet[]>(s.call('GET', '/api/datasheets'))).toMatchObject([{ title: 'de antes', missing: false }]);
    for (const x of [old, s]) expect(fs.readdirSync(path.join(x.dir, 'temp'))).toEqual([]);
  });

  test('cópia adulterada é recusada e nada muda', async () => {
    await json(upload('x'));
    const files = unzipSync(new Uint8Array(await (await s.call('GET', '/api/backup/full')).arrayBuffer()));
    const name = Object.keys(files).find((k) => k.startsWith('datasheets/'))!;
    const rev = s.stock.rev();
    expect((await json<{ message: string }>(s.call('POST', '/api/backup/restore', zipSync({ ...files, [name]: pdfBytes('outro') })), 400)).message).toContain('danificado');
    const good = zipSync(files);
    const broken = good.slice();
    broken[60] = broken[60]! ^ 0xff;
    await json(s.call('POST', '/api/backup/restore', broken), 400);
    expect(s.stock.rev()).toBe(rev);
    // Nomes fora do padrão são ignorados, e não gravados.
    await json(s.call('POST', '/api/backup/restore', zipSync({ ...files, '../fora.txt': strToU8('x'), 'datasheets/../../fora.pdf': strToU8('x') })));
    expect(fs.existsSync(path.join(base, 'fora.txt')) || fs.existsSync(path.join(base, 'fora.pdf'))).toBe(false);
  });

  test('banco da versão 2.2 é atualizado ao restaurar', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    await s.add('CI NE555P 5');
    const zip = unzipSync(new Uint8Array(await (await s.call('GET', '/api/backup/full')).arrayBuffer()));
    const file = path.join(base, 'antigo.db');
    fs.writeFileSync(file, zip['estoque.db']!);
    const db = new DatabaseSync(file);
    db.exec(`DROP INDEX movements_build; ALTER TABLE movements DROP COLUMN build_id; DROP TABLE project_links; DROP TABLE component_datasheets;
      DROP TABLE projects; DROP TABLE builds; DROP TABLE datasheets; PRAGMA user_version = 1;`);
    db.close();
    const other = start();
    await json(other.call('POST', '/api/backup/restore', new Uint8Array(fs.readFileSync(file))));
    expect((await other.all()).items).toMatchObject([{ reference: 'NE555P', quantity: 5 }]);
    expect(await json(other.call('GET', '/api/projects'))).toEqual([]);
  });
});

suite('imagens da internet', () => {
  test('endereços da rede local são recusados', async () => {
    for (const a of ['127.0.0.1', '10.0.0.1', '192.168.0.1', '172.16.5.4', '169.254.1.1', '100.64.0.1', '0.0.0.0', '255.255.255.255', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:192.168.0.1', 'x', '']) expect(isPublic(a), a).toBe(false);
    for (const a of ['8.8.8.8', '172.32.0.1', '2606:4700::1111']) expect(isPublic(a), a).toBe(true);
    const http = await import('node:http');
    let hits = 0;
    const server = http.createServer((_, res) => { hits++; res.end(PNG); });
    await new Promise<void>((ok) => { server.listen(0, () => ok()); });
    const { port } = server.address() as { port: number };
    for (const host of ['127.0.0.1', 'localhost', '[::1]', '0x7f.1', '2130706433']) await expect(downloadImage(`http://${host}:${port}/a.png`), host).rejects.toThrow('rede local');
    server.close();
    expect(hits).toBe(0);
  });

  test('formato pelo conteúdo', () => {
    const type = (x: string) => imageType(Uint8Array.from(x, (c) => c.charCodeAt(0)));
    expect(['\xff\xd8\xff\xe0', 'GIF89a', 'RIFF1234WEBP', '<svg xmlns="x">', '<?xml version="1.0"?>\n<!-- a -->\n<!DOCTYPE svg PUBLIC "a" "b">\n<svg>'].map(type)).toEqual(['jpg', 'gif', 'webp', 'svg', 'svg']);
    for (const x of ['', '<html><svg>', '%PDF-1.4', 'GIF']) expect(type(x), x).toBeNull();
  });
});
