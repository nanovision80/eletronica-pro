// Descompacta o pacote em pastas limpas, inicia pelo script e usa o programa como o usuário.
// Requer Playwright com Chromium. Roda em Linux (iniciar.sh) e em Windows (iniciar.cmd).
// NODE_DIR permite testar com outra versão do Node.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const ZIP = path.join(ROOT, `eletronica-pro-${require('../package.json').version}.zip`);
const SHOTS = process.env.SHOTS;
const LAN = Object.values(os.networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal)?.address;
const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'estoque-'));
const WINDOWS = process.platform === 'win32';
const problems = [];
const servers = [];
let port = Number(process.env.PORTA ?? 4300);

async function start(name, dir) {
  if (!dir) {
    dir = path.join(BASE, name);
    if (WINDOWS) {
      fs.mkdirSync(dir);
      // O tar do Windows abre ZIP; o do Git Bash, que pode vir antes no PATH, não.
      execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', ZIP, '-C', dir]);
    } else execFileSync('unzip', ['-q', ZIP, '-d', dir]);
    dir = path.join(dir, 'eletronica-pro');
  }
  const p = port++;
  const env = { ...process.env, ESTOQUE_PORTA: String(p), DISPLAY: '', WAYLAND_DISPLAY: '', PATH: [process.env.NODE_DIR, process.env.PATH].filter(Boolean).join(path.delimiter) };
  const proc = WINDOWS ? spawn('cmd.exe', ['/d', '/c', path.join(dir, 'iniciar.cmd'), 'sem-navegador'], { cwd: dir, env }) : spawn('./iniciar.sh', { cwd: dir, env });
  let log = '';
  await new Promise((ok, no) => {
    const read = (d) => { log += d; if (log.includes('Para encerrar')) ok(); };
    proc.stdout.on('data', read);
    proc.stderr.on('data', read);
    proc.on('exit', (c) => no(new Error(`servidor saiu com ${c}: ${log}`)));
  });
  proc.removeAllListeners('exit');
  const s = { dir, local: `http://localhost:${p}`, lan: `http://${LAN}:${p}`, log: () => log,
    stop: () => new Promise((ok) => { proc.on('exit', ok); kill(proc, 'SIGTERM'); }) };
  servers.push(proc);
  return s;
}
/** No Windows, encerrar só o cmd deixaria o Node aberto. */
function kill(proc, signal) {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  if (!WINDOWS) proc.kill(signal);
  else try { execFileSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* já encerrado */ }
}
async function open(browser, url, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const { origin, protocol } = new URL(url);
  page.on('request', (r) => /^https?:/.test(r.url()) && (protocol === 'file:' || !r.url().startsWith(origin)) && problems.push('rede: ' + r.url()));
  page.on('console', (m) => m.type() === 'error' && !page.expected?.test(m.text()) && problems.push(`console: ${m.text()} ${m.location().url} (de ${url})`));
  page.on('pageerror', (e) => problems.push('erro: ' + e.message));
  page.on('dialog', (d) => (page.refuse ? d.dismiss() : d.accept()));
  await page.goto(url);
  return page;
}
const btn = (at, name) => at.getByRole('button', { name, exact: true });
const dialog = (page) => page.getByRole('dialog');
const form = (page) => page.locator('form.component-form');
const field = (page, name) => page.locator('dialog[open], form.component-form').getByText(name, { exact: true }).locator('xpath=ancestor::label').locator('input, select, textarea');
const rows = (page) => page.locator('.part, tbody tr');
const expectRows = (page, n, what = '') =>
  page.waitForFunction((k) => document.querySelectorAll('.part, tbody tr').length === k, n, { timeout: 4000 }).catch(async () => {
    throw new Error(`${what}: esperava ${n} linhas, vieram ${await rows(page).count()}`);
  });
const quantity = (page, name) => page.getByLabel(new RegExp(`^Quantidade de .*${name}`));
const waitQuantity = (page, name, n, timeout = 4000) =>
  page.waitForFunction(([k, v]) => [...document.querySelectorAll('.stepper input')].some((i) => i.ariaLabel.includes(k) && i.value === v), [name, String(n)], { timeout });
/** Espera uma condição que depende do servidor. `waitForFunction` não serve: com função assíncrona, segue sem esperar o resultado. */
const waitServer = async (page, check, arg) => {
  for (let i = 0; !(await page.evaluate(check, arg)); i++) {
    assert.ok(i < 80, `o servidor não chegou ao esperado: ${check}`);
    await page.waitForTimeout(100);
  }
};
const saved = async (page, click) => {
  const [d] = await Promise.all([page.waitForEvent('download'), click()]);
  return d.path();
};
async function step(name, fn) {
  await fn();
  console.log('ok  ' + name);
}
const LIST = ['resistor 4k7 1/4W axial 50', 'capacitor eletrolítico 1000uF 25V radial 12', 'CI NE555P DIP-8 20', 'transistor NPN BC547 TO-92 3',
  'LED vermelho 5mm 100', 'módulo ESP32 tensao=3,3-5V x2', 'mosfet n IRFZ44N 55V 49A TO-220 3', 'diodo 1N4007 1000V 1A DO-41 0',
  'CI LM358 função="amplificador operacional" DIP-8 6', 'sensor DHT22 temperatura digital obs="<img src=x onerror=window.xss=1>" 2', 'cristal 32.768kHz 4'];
const openBatch = (page) => page.getByRole('button', { name: /^Cadastrar em lote/ }).click();
async function batch(page, lines) {
  await dialog(page).getByRole('textbox').fill(lines.join('\n'));
  await dialog(page).getByRole('button', { name: /^Conferir/ }).click();
  await dialog(page).getByRole('button', { name: /^Gravar/ }).click();
  await dialog(page).waitFor({ state: 'detached' });
}

async function migration(browser) {
  const s = await start('migracao');
  let json;
  await step('a versão 1 gera o backup', async () => {
    const v1 = await open(browser, pathToFileURL(path.join(ROOT, 'v1/estoque.html')).href);
    await btn(v1, 'Colar uma lista').click();
    await batch(v1, LIST);
    await v1.locator('.status').click();
    json = fs.readFileSync(await saved(v1, () => btn(v1, 'Baixar JSON').click()), 'utf8');
    await v1.context().close();
  });
  const page = await open(browser, s.lan);
  await step('importa o JSON da versão 1 sem perda, pelo IP da rede', async () => {
    assert.equal(await page.evaluate(() => window.isSecureContext), false, 'o teste precisa ocorrer em http:// de rede');
    await page.getByRole('link', { name: 'Configurações', exact: true }).click();
    const input = page.locator('input[type=file][accept*=csv]');
    await input.setInputFiles({ name: 'ruim.json', mimeType: 'application/json', buffer: Buffer.from('{"app":') });
    await page.getByText('O estoque não foi alterado').waitFor();
    await input.setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: Buffer.from(json) });
    await btn(page, 'Gravar 11 itens').click();
    await dialog(page).waitFor({ state: 'detached' });
    const now = await page.evaluate(async () => (await (await fetch('/api/components')).json()).items);
    const sort = (l) => l.sort((a, b) => a.id.localeCompare(b.id));
    assert.deepEqual(sort(now.map(({ version: _v, lowLimit: _l, ...c }) => c)), sort(JSON.parse(json).items));
    assert.equal(await page.evaluate(() => window.xss), undefined);
  });
  await step('cópia em Markdown funciona em http:// de rede', async () => {
    await btn(page, 'Markdown').click();
    await btn(page, 'Copiar').click();
    await page.getByText('Copiado.').waitFor();
    await btn(page, 'Fechar').click();
  });
  let zip;
  await step('cópia completa e restauração em instalação nova', async () => {
    zip = await saved(page, () => btn(page, 'Baixar cópia completa').click());
    await page.getByText('Cópia completa baixada').waitFor();
    const other = await start('restauracao');
    const p2 = await open(browser, other.lan + '/dados');
    await p2.locator('input[type=file][accept*=zip]').setInputFiles({ name: 'copia.zip', mimeType: 'application/zip', buffer: fs.readFileSync(zip) });
    await p2.getByText('Restaurado: copia.zip').waitFor();
    await p2.getByRole('link', { name: 'Componentes', exact: true }).click();
    await expectRows(p2, 11, 'restauração');
    await p2.getByRole('link', { name: 'Início' }).click();
    await p2.locator('.moves li').nth(7).waitFor();
    await p2.context().close();
    await other.stop();
  });
  await step('reiniciar o servidor mantém os dados e cria a cópia diária', async () => {
    page.expected = /ERR_CONNECTION|Failed to load/;
    await s.stop();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByText('Sem conexão com o servidor').first().waitFor();
    const again = await start('', s.dir);
    const p2 = await open(browser, again.lan + '/estoque');
    await expectRows(p2, 11, 'reinício');
    await p2.waitForTimeout(300);
    assert.equal(fs.readdirSync(path.join(s.dir, 'dados/backups')).filter((n) => /^estoque-/.test(n)).length, 1);
    assert.doesNotMatch(again.log(), /Experimental|Error/);
    await p2.context().close();
    await again.stop();
  });
}

async function inventory(browser) {
  const s = await start('estoque');
  const page = await open(browser, s.local);
  await step('painel vazio e primeiro cadastro', async () => {
    await page.getByRole('link', { name: 'Cadastrar componente', exact: true }).click();
    await page.waitForURL(/\/estoque\/novo$/);
    await field(page, 'Tipo').selectOption('resistor');
    await field(page, 'Resistência').fill('472');
    await btn(page, '4,7 kΩ').click();
    // O desenho acompanha o que foi preenchido: amarelo, violeta, vermelho e ouro.
    assert.deepEqual(await page.locator('.preview rect').evaluateAll((l) => l.map((e) => e.getAttribute('fill'))), ['#f2c200', '#7b3fa0', '#c8201f', '#c9a227']);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/cadastro.png` });
    // Sair com algo preenchido pergunta antes; recusar mantém tudo na tela.
    page.refuse = true;
    for (const leave of [() => page.locator('.nav').getByRole('link', { name: 'Projetos' }).click(), () => page.evaluate(() => history.back())]) {
      const [question] = await Promise.all([page.waitForEvent('dialog'), leave()]);
      assert.equal(question.message(), 'Descartar o que foi preenchido?');
      await page.waitForURL(/\/estoque\/novo$/);
    }
    page.refuse = false;
    assert.equal(await field(page, 'Resistência').inputValue(), '472');
    await field(page, 'Quantidade').fill('10');
    await btn(page, 'Salvar componente').click();
    await page.getByRole('heading', { name: 'Bem-vindo!' }).waitFor();
    await openBatch(page);
    await batch(page, LIST);
    // A janela fica no centro da tela.
    await openBatch(page);
    const b = await dialog(page).boundingBox();
    assert.ok(Math.abs(b.x + b.width / 2 - 720) < 2 && Math.abs(b.y + b.height / 2 - 450) < 2, JSON.stringify(b));
    await btn(page, 'Fechar').click();
  });
  await step('números do painel levam à lista filtrada', async () => {
    await page.locator('.stat', { hasText: '0documentos' }).waitFor();
    assert.deepEqual(await page.locator('.stat').allTextContents(), ['12componentes212 unidades', '0projetos', '0documentos', '5peças acabando']);
    await page.locator('.stat', { hasText: 'acabando' }).click();
    await expectRows(page, 5, 'acabando');
    await page.goBack();
    await page.getByRole('link', { name: /^Circuitos integrados/ }).click();
    await expectRows(page, 2, 'tipo');
    await page.reload();
    await expectRows(page, 2, 'filtro mantido ao recarregar');
    await btn(page, 'Limpar busca e filtros').click();
    await expectRows(page, 12);
  });
  await step('busca do painel, busca na lista e botão voltar', async () => {
    await page.getByRole('link', { name: 'Início' }).click();
    await page.getByLabel('Buscar em tudo').fill('4k7');
    await btn(page, 'Buscar').click();
    await expectRows(page, 2, 'busca do painel');
    await page.getByLabel('Buscar componentes').fill('tensao>=50');
    await expectRows(page, 2, 'busca na lista');
    await page.waitForURL(/q=tensao/);
    await page.goBack();
    await page.goForward();
    await expectRows(page, 2, 'voltar e avançar');
    await btn(page, 'Limpar busca e filtros').click();
  });
  const phone = await open(browser, s.local + '/estoque', { width: 390, height: 800 });
  await step('PC e celular alterando a mesma peça', async () => {
    const plus = (p) => p.getByRole('button', { name: /^Aumentar .*NE555P/ });
    await Promise.all([plus(page).evaluate((e) => { for (let i = 0; i < 5; i++) e.click(); }), plus(phone).evaluate((e) => { for (let i = 0; i < 3; i++) e.click(); })]);
    // Os cliques são enviados juntos após uma pausa; espera os dois aparelhos chegarem ao servidor.
    await waitServer(page, async () => (await (await fetch('/api/components')).json()).items.find((c) => c.reference === 'NE555P').quantity === 28);
    for (const p of [page, phone]) await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    await waitQuantity(page, 'NE555P', 28);
    await waitQuantity(phone, 'NE555P', 28);
  });
  await step('resposta atrasada não desfaz um número mais novo', async () => {
    const api = /\/api\/components(\/[^/]+\/quantity)?$/;
    const plus = (p) => p.getByRole('button', { name: /^Aumentar .*LED/ }).click();
    const shown = () => page.evaluate(() => [...document.querySelectorAll('.stepper input')].find((i) => i.ariaLabel.includes('LED')).value);
    let total = 100;
    // Segura no caminho a confirmação do clique ou a consulta que vem depois dela, e o celular soma mais um.
    for (const late of ['POST', 'GET']) {
      let arrived, release, done;
      const [held, gate, delivered] = [new Promise((ok) => (arrived = ok)), new Promise((ok) => (release = ok)), new Promise((ok) => (done = ok))];
      let posted = false;
      let used = false;
      await page.route(api, async (route) => {
        const method = route.request().method();
        const hold = !used && method === late && (late === 'POST' || posted);
        posted ||= method === 'POST';
        if (!hold) return route.continue();
        used = true;
        const response = await route.fetch();
        const body = await response.body();
        arrived();
        await gate;
        await route.fulfill({ response, body });
        done();
      });
      await plus(page);
      await held;
      await plus(phone);
      total += 2;
      await waitServer(phone, async (n) => (await (await fetch('/api/components')).json()).items.find((c) => c.type === 'led').quantity === n, total);
      const news = page.waitForResponse((r) => r.request().method() === 'GET' && api.test(r.url()) && r.status() === 200);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await news;
      await page.waitForTimeout(300);
      release();
      await delivered;
      await page.waitForTimeout(300);
      assert.equal(await shown(), String(total), `${late} atrasado`);
      await page.unroute(api);
    }
  });
  await step('clicar em + e abrir a edição em seguida não gera falso conflito', async () => {
    await page.getByRole('button', { name: /^Aumentar .*LM358/ }).click();
    await page.getByRole('link', { name: /^Editar .*LM358/ }).click();
    assert.equal(await field(page, 'Quantidade').inputValue(), '7');
    await field(page, 'Observações').fill('caixa azul');
    await btn(page, 'Salvar alterações').click();
    await form(page).waitFor({ state: 'detached' });
    await page.getByText('caixa azul').waitFor();
  });
  await step('edição com dados antigos é recusada e avisa junto do formulário', async () => {
    page.expected = /409/;
    await page.getByRole('link', { name: /^Editar .*BC547/ }).click();
    await field(page, 'Observações').fill('x');
    await phone.getByRole('button', { name: /^Diminuir .*BC547/ }).click();
    await phone.waitForTimeout(1000);
    await btn(page, 'Salvar alterações').click();
    await form(page).getByText('foi alterado em outro aparelho').waitFor();
    await btn(page, 'Voltar').click();
    await form(page).waitFor({ state: 'detached' });
    assert.equal(await page.getByText('foi alterado em outro aparelho').count(), 0);
    await waitQuantity(page, 'BC547', 2);
  });
  await step('detalhes, histórico, limite próprio, exclusão e desfazer', async () => {
    await page.getByRole('link', { name: /^Detalhes de .*NE555P/ }).click();
    await page.getByText('ajuste, de').first().waitFor();
    assert.deepEqual((await page.locator('.diff').allTextContents()).sort(), ['+20', '+3', '+5']);
    await page.getByRole('link', { name: 'Editar', exact: true }).click();
    await form(page).getByPlaceholder('5', { exact: true }).fill('30');
    await btn(page, 'Salvar alterações').click();
    await page.locator('.badge', { hasText: 'acabando' }).waitFor();
    if (SHOTS) await page.waitForTimeout(300);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/detalhes.png` });
    await btn(page, 'Excluir').click();
    await expectRows(page, 11, 'exclusão');
    await btn(page, 'Desfazer').click();
    await expectRows(page, 12, 'desfazer');
  });
  await step('cards, tabela e ordenação', async () => {
    const first = () => page.locator('.part strong, tbody .c-referencia').first().textContent();
    await page.getByText('Ordenar por').locator('xpath=ancestor::label').locator('select').selectOption('quantidade');
    await page.waitForFunction(() => document.querySelector('.part strong').textContent === '1N4007');
    // O resistor de 4,7 kΩ mostra amarelo, violeta, vermelho e ouro.
    const bands = await page.locator('.part', { hasText: '4,7 kΩ' }).first().locator('rect').evaluateAll((l) => l.map((e) => e.getAttribute('fill')));
    assert.deepEqual(bands, ['#f2c200', '#7b3fa0', '#c8201f', '#c9a227']);
    assert.equal(await page.locator('.pic img').evaluateAll((l) => l.filter((i) => i.complete && !i.naturalWidth).length), 0);
    await btn(page, 'Ver em tabela').click();
    await expectRows(page, 12, 'tabela');
    await page.reload();
    await page.locator('tbody tr').first().waitFor();
    assert.equal(await first(), await page.locator('tbody .c-referencia').first().textContent());
    await btn(page, 'Ver em cards').click();
    await expectRows(page, 12, 'cards');
  });
  await step('nome na saudação, em todos os aparelhos, e avisos no sino', async () => {
    await page.getByRole('link', { name: 'Configurações', exact: true }).click();
    const name = page.getByLabel('Aparece na saudação e no topo, em todos os aparelhos');
    await name.fill('Ana');
    await name.press('Enter');
    await page.getByRole('link', { name: 'Ana, abrir configurações' }).waitFor();
    await phone.goto(s.local);
    await phone.getByRole('heading', { name: 'Bem-vindo, Ana!' }).waitFor();
    // Cinco peças no limite geral, o NE555P com limite próprio e a cópia completa que nunca foi baixada.
    await btn(phone, '7 avisos').click();
    const list = phone.getByRole('region', { name: 'Avisos' });
    await list.getByText('Baixe uma cópia completa').waitFor();
    await list.getByRole('link', { name: 'Ver todas (6)' }).click();
    await expectRows(phone, 6, 'aviso de peças acabando');
    assert.equal(await list.count(), 0);
  });
  await step('sem rolagem lateral em 360, 768 e 1440 px, nos dois temas', async () => {
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      for (const width of [360, 768, 1440]) {
        await page.setViewportSize({ width, height: 860 });
        for (const url of ['/', '/estoque', '/estoque/novo', '/dados', '/estoque#tabela', '/teoria', '/teoria/led', '/projetos', '/datasheets']) {
          await page.evaluate((t) => localStorage.setItem('estoque-vista', t), url.endsWith('tabela') ? 'tabela' : 'cards');
          await page.goto('about:blank');
          await page.goto(s.local + url);
          await page.locator('h1').waitFor();
          await page.waitForTimeout(120);
          const [a, b] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
          assert.ok(a <= b, `${url} em ${width}px: ${a} > ${b}`);
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/v2${url.replace(/[/#]/g, '-')}-${width}-${colorScheme}.png` });
        }
      }
    }
  });
  await Promise.all([page, phone].map((p) => p.context().close()));
  await s.stop();
}

async function knowledge(browser) {
  const s = await start('teoria');
  const page = await open(browser, s.lan);
  page.setDefaultTimeout(20000);
  await openBatch(page);
  await batch(page, [...LIST, 'resistor 330 1/4W axial 7', 'resistor 0603 49,9k 1% 9']);
  const detail = async (p, name) => {
    await p.goto(s.lan + '/estoque');
    await p.getByRole('link', { name }).click();
    await p.locator('dl').first().waitFor();
  };
  await step('calculadora de cores nos dois sentidos, com o estoque ao lado', async () => {
    await page.getByRole('link', { name: 'Teoria', exact: true }).click();
    const box = page.getByRole('region', { name: 'Código de cores' });
    const answer = () => box.locator('.answer').textContent();
    assert.equal(await answer(), '4,7 kΩ ±5%');
    await box.getByText('Você tem 50 resistores de 4,7 kΩ').waitFor();
    await box.getByLabel('Faixa 3, multiplicador').selectOption('laranja');
    assert.equal(await answer(), '47 kΩ ±5%');
    await btn(box, '5 faixas').click();
    assert.equal(await answer(), '47 kΩ ±5%');
    await btn(box, '4 faixas').click();
    assert.equal(await answer(), '47 kΩ ±5%');
    await box.getByLabel('Valor').fill('49k9');
    await box.locator('.calc-fields select').selectOption('1');
    assert.equal(await answer(), '49,9 kΩ ±1%');
    assert.deepEqual(await box.locator('.bands strong').allTextContents(), ['amarelo', 'branco', 'branco', 'vermelho', 'marrom']);
    await box.getByLabel('Valor').fill('abc');
    await box.getByText('Exemplos: 220').waitFor();
  });
  await step('lei de Ohm usa as duas últimas grandezas digitadas', async () => {
    const box = page.getByRole('region', { name: 'Lei de Ohm' });
    const at = (n) => box.getByLabel(new RegExp(`\\(${n}\\)`));
    assert.equal(await at('I').inputValue(), '5 mA');
    await at('P').fill('1W');
    assert.equal(await at('R').inputValue(), '1k');
    assert.equal(await at('V').inputValue(), '31,6 V');
    await at('V').fill('');
    assert.equal(await at('I').inputValue(), '');
    await at('V').fill('10');
    assert.equal(await at('I').inputValue(), '100 mA');
  });
  await step('resistor para LED indica o valor comercial e o que há no estoque', async () => {
    const box = page.getByRole('region', { name: 'Resistor para LED' });
    assert.equal(await box.locator('.answer').textContent(), '330 Ω de 1/8 W');
    await box.getByText('Você tem 7 resistores de 330 Ω').waitFor();
    await box.locator('.calc-fields select').selectOption('azul');
    await box.getByLabel('LEDs em série').fill('2');
    await box.getByText('A fonte precisa passar de 6,2 V').waitFor();
  });
  await step('as 18 simulações abrem, respondem aos controles e param', async () => {
    const lessons = await page.locator('.lesson').evaluateAll((l) => l.map((a) => a.getAttribute('href')));
    assert.equal(lessons.length, 12);
    let sims = 0;
    for (const href of lessons) {
      await page.locator(`.lesson[href="${href}"]`).click();
      await page.locator('.sim-svg').first().waitFor();
      sims += await page.locator('.sim-svg').count();
      for (const range of await page.locator('.sim input[type=range]:enabled').all()) {
        for (const end of ['max', 'min']) await range.evaluate((e, k) => { e.value = e[k]; e.dispatchEvent(new Event('input', { bubbles: true })); }, end);
      }
      await page.waitForTimeout(60);
      const wrong = await page.locator('.sim').evaluateAll((l) => l.map((e) => /NaN|undefined|Infinity|[äöüß]/i.exec(e.textContent)?.[0]).filter(Boolean));
      assert.deepEqual(wrong, [], href);
      await page.goBack();
    }
    assert.equal(sims, 18);
  });
  await step('peça avulsa em 3D, com as marcações em texto', async () => {
    await detail(page, /^Detalhes de .*49,9 kΩ/);
    await page.locator('.model[data-ready] canvas').waitFor();
    await page.getByText('Código no corpo: 4992').waitFor();
    await page.getByText('68C').waitFor();
    await page.getByText('1,6 × 0,8 mm').waitFor();
    const shot = () => page.locator('.model').screenshot();
    const before = await shot();
    await page.locator('.model').press('ArrowRight');
    await page.waitForTimeout(300);
    assert.ok(!before.equals(await shot()), 'a seta deveria girar a peça');
    await btn(page, 'Voltar à posição inicial').click();
    await detail(page, /^Detalhes de .*4,7 kΩ/);
    assert.deepEqual(await page.locator('.bands strong').allTextContents(), ['amarelo', 'violeta', 'vermelho', 'ouro']);
    await detail(page, /^Detalhes de .*ESP32/);
    assert.equal(await page.locator('.model').count(), 0);
    await page.locator('.card .pic img').waitFor();
  });
  await step('sem suporte a 3D, fica o desenho', async () => {
    const p2 = await open(browser, s.lan);
    p2.expected = /WebGL/;
    await p2.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await detail(p2, /^Detalhes de .*49,9 kΩ/);
    await p2.locator('.card > .pic svg').waitFor();
    assert.equal(await p2.locator('.model').count(), 0);
    await p2.context().close();
  });
  await page.context().close();
  await s.stop();
}

const PROJECT = `---\r
titulo: Pisca-pisca com NE555\r
situacao: ideia\r
dificuldade: iniciante\r
etiquetas: temporizador, LED\r
---\r
\r
## Lista de materiais\r
\r
| Qtd | Componente | Observação |\r
|---:|---|---|\r
| 1 | CI NE555P DIP-8 | |\r
| 2 | resistor 4k7 1/4W | |\r
| 1 | LED verde 5mm | indica a saída |\r
| 30 cm | fio rígido | |\r
\r
## Montagem\r
\r
Siga o **esquema**: ![esquema](https://endereco.invalid/esquema.png) e ![local](img/foto.png)\r
\r
| Pino | Ligação |\r
|---|---|\r
| 1 | GND |\r
\r
- [x] conferir a polaridade\r
\r
<p style="position:fixed;inset:0" onclick="window.xss=1">texto</p><script>window.xss=1</script><img src=x onerror="window.xss=1"><a href="javascript:window.xss=1">clique</a><iframe src="https://endereco.invalid/"></iframe>\r
`;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

async function projects(browser) {
  const s = await start('projetos');
  const page = await open(browser, s.lan);
  await openBatch(page);
  await batch(page, LIST);
  const line = (text) => page.locator('.lines li', { hasText: text });
  const state = (text) => line(text).locator('.badge').textContent();
  const waitState = (text, value) => line(text).locator('.badge', { hasText: value }).waitFor();
  const mdFile = (text, name = 'pisca.md') => ({ name, mimeType: 'text/markdown', buffer: Buffer.from(text) });
  const importInput = page.locator('input[type=file][accept*=md]');
  const amount = (name) => page.evaluate(async (n) => (await (await fetch('/api/components')).json()).items.find((c) => c.reference === n || c.specs.resistencia?.raw === n || c.specs.cor === n).quantity, name);

  await step('importa um projeto .md e compara com o estoque', async () => {
    await page.getByRole('link', { name: 'Projetos', exact: true }).click();
    await page.getByText('Traga um projeto em Markdown').waitFor();
    await importInput.setInputFiles(mdFile(PROJECT));
    await btn(page, 'Importar 1 projeto').click();
    await page.getByRole('heading', { name: 'Pisca-pisca com NE555' }).waitFor();
    assert.deepEqual([await state('CI NE555P'), await state('resistor 4k7'), await state('LED verde'), await state('fio rígido')], ['tem', 'tem', 'confirmar', 'confirmar']);
    await line('LED verde').getByText('cor: vermelho').waitFor();
    await line('fio rígido').getByText('Não entendi a quantidade “30 cm”').waitFor();
  });
  await step('o texto é exibido sem executar nada nem acessar outros sites', async () => {
    const text = page.locator('.md');
    await text.getByText('Montagem').waitFor();
    // A imagem que não pôde ser copiada vira link, com o motivo.
    await text.getByRole('link', { name: 'esquema' }).waitFor();
    await text.getByText('local (imagem não incluída no arquivo)').waitFor();
    await page.getByText('imagem não foi copiada para cá').waitFor({ timeout: 25000 });
    assert.equal(await text.locator('script, iframe, img, [style], [onclick], [onerror], a[href^=javascript]').count(), 0);
    assert.equal(await text.getByText('Lista de materiais').count(), 0);
    assert.equal(await text.locator('input[type=checkbox]:disabled').count(), 1);
    await text.getByText('clique').click();
    await text.getByText('texto', { exact: true }).click();
    assert.equal(await page.evaluate(() => window.xss), undefined);
  });
  await step('confirmar uma peça e deixar uma linha sem controle', async () => {
    await btn(page, 'Montar').click();
    await dialog(page).getByText('Falta resolver').waitFor();
    assert.equal(await dialog(page).getByRole('button', { name: /^Montar/ }).isEnabled(), false);
    await btn(page, 'Fechar').click();
    await btn(line('LED verde'), 'Usar esta').click();
    await waitState('LED verde', 'tem');
    await line('fio rígido').getByRole('button', { name: /^Escolher/ }).click();
    await btn(page, 'Não controlar').click();
    await waitState('fio rígido', 'não controlar');
    await page.getByText('Pronto para montar').waitFor();
    await page.reload();
    await waitState('LED verde', 'tem');
  });
  await step('escolher outra peça pela busca e voltar ao automático', async () => {
    await line('LED verde').getByRole('button', { name: /^Escolher/ }).click();
    await dialog(page).getByLabel('Buscar peça no estoque').fill('lm358');
    await dialog(page).getByRole('checkbox').check();
    await btn(page, 'Salvar escolha').click();
    await line('LED verde').getByText('LM358').waitFor({ state: 'detached' });
    await line('LED verde').getByRole('button', { name: /^Escolher/ }).click();
    assert.equal(await dialog(page).getByRole('checkbox', { checked: true }).count(), 2);
    await btn(page, 'Voltar ao automático').click();
    await waitState('LED verde', 'confirmar');
    await btn(line('LED verde'), 'Usar esta').click();
    await waitState('LED verde', 'tem');
  });
  await step('montar desconta o que foi mostrado; desfazer devolve tudo', async () => {
    await btn(page, 'Montar').click();
    await dialog(page).getByLabel('Quantas unidades montar').fill('25');
    await dialog(page).getByText('Faltam 5', { exact: true }).waitFor();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/montar-falta.png` });
    await dialog(page).getByLabel('Quantas unidades montar').fill('3');
    await dialog(page).getByText('O que será descontado').waitFor();
    await dialog(page).getByText('−6').waitFor();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/montar.png` });
    await btn(page, 'Montar 3 unidades').click();
    await dialog(page).waitFor({ state: 'detached' });
    assert.deepEqual([await amount('NE555P'), await amount('4k7'), await amount('vermelho')], [17, 44, 97]);
    await page.getByRole('link', { name: 'Início' }).click();
    await page.locator('.moves').getByText('montagem de').first().waitFor();
    await page.locator('.card', { hasText: 'Prontos para montar' }).getByRole('link', { name: 'Pisca-pisca com NE555' }).click();
    await btn(page.locator('.card', { hasText: 'Montagens' }), 'Desfazer').click();
    await page.getByText('desfeita em').waitFor();
    assert.deepEqual([await amount('NE555P'), await amount('4k7'), await amount('vermelho')], [20, 50, 100]);
  });
  await step('exportar devolve o arquivo idêntico; a situação muda só o cabeçalho', async () => {
    const exported = async () => fs.readFileSync(await saved(page, () => btn(page, 'Exportar .md').click()), 'utf8');
    assert.equal(await exported(), PROJECT);
    await page.getByLabel('Situação').selectOption('em andamento');
    await waitServer(page, async () => (await (await fetch('/api/projects')).json())[0].status === 'em andamento');
    await page.reload();
    assert.equal(await exported(), PROJECT.replace('situacao: ideia', 'situacao: em andamento'));
  });
  await step('título repetido pede decisão, e a exclusão pode ser desfeita', async () => {
    await page.locator('.nav').getByRole('link', { name: 'Projetos' }).click();
    await importInput.setInputFiles([mdFile(PROJECT.replace('| 2 | resistor', '| 4 | resistor')), mdFile('# Sem modelo\n\ntexto', 'b.md')]);
    await dialog(page).getByText('Fora do modelo').waitFor();
    assert.equal(await dialog(page).getByRole('button', { name: /^Resolva/ }).isEnabled(), false);
    await btn(page, 'Atualizar o existente').click();
    await btn(page, 'Importar 2 projetos').click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.querySelectorAll('.project').length === 2);
    await page.getByRole('link', { name: /Sem modelo/ }).click();
    await page.getByText('fora do modelo').waitFor();
    await btn(page, 'Excluir').click();
    await page.waitForFunction(() => document.querySelectorAll('.project').length === 1);
    await btn(page, 'Desfazer').click();
    await page.waitForFunction(() => document.querySelectorAll('.project').length === 2);
    await page.getByRole('link', { name: /Pisca-pisca/ }).click();
    await waitState('LED verde', 'tem');
    await line('resistor 4k7').getByText('Usa 4 de').waitFor();
  });
  await step('datasheet: envio pela peça, repetido, biblioteca e busca externa', async () => {
    page.expected = /400/;
    await page.goto(s.lan + '/estoque?q=ne555p');
    await page.getByRole('link', { name: '1 projeto', exact: true }).waitFor();
    await page.getByRole('link', { name: /^Detalhes de .*NE555P/ }).click();
    await page.getByRole('heading', { name: 'Projetos que usam esta peça' }).waitFor();
    const send = async (name, buffer) => {
      await btn(page, 'Enviar PDF').click();
      await dialog(page).locator('input[type=file]').setInputFiles({ name, mimeType: 'application/pdf', buffer });
      await btn(page, 'Enviar').click();
    };
    await send('falso.pdf', Buffer.from('<html>'));
    await dialog(page).getByText('Este arquivo não é um PDF').waitFor();
    await btn(page, 'Fechar').click();
    await send('Folha do 555.pdf', PDF);
    const link = page.getByRole('link', { name: 'Folha do 555' });
    await link.waitFor();
    assert.equal(await link.getAttribute('target'), '_blank');
    const got = await page.evaluate(async (u) => { const r = await fetch(u); return [r.headers.get('content-type'), (await r.blob()).size]; }, await link.getAttribute('href'));
    assert.deepEqual(got, ['application/pdf', PDF.length]);
    const sites = await page.locator('.sites a').evaluateAll((l) => l.map((a) => [a.textContent, a.href.includes('NE555P'), a.rel]));
    assert.deepEqual(sites.map((x) => x[0]), ['Octopart', 'AllDatasheet', 'Mouser', 'DigiKey', 'Google']);
    assert.ok(sites.every((x) => x[1] && x[2].includes('noopener')));
    await send('outro nome.pdf', PDF);
    await page.getByText('já estava na biblioteca').waitFor();
    await page.getByRole('link', { name: 'Documentação', exact: true }).click();
    await page.getByText('1 datasheet na biblioteca').waitFor();
    await page.getByLabel('Buscar datasheets').fill('circuito integrado ne555');
    await page.getByText('1 datasheet na biblioteca').waitFor();
    await page.getByLabel('Buscar datasheets').fill('xyz');
    await page.getByText('0 datasheets na biblioteca').waitFor();
    await page.getByLabel('Buscar datasheets').fill('');
    await page.getByRole('button', { name: /^Editar/ }).click();
    await field(page, 'Título').fill('NE555 da TI');
    await btn(page, 'Salvar').click();
    await page.getByRole('heading', { name: 'NE555 da TI' }).waitFor();
  });
  await step('a cópia completa leva projetos, montagens e PDFs para uma pasta nova', async () => {
    await page.getByRole('link', { name: 'Configurações', exact: true }).click();
    const zip = await saved(page, () => btn(page, 'Baixar cópia completa').click());
    await page.getByText('Cópia completa baixada').waitFor();
    const other = await start('projetos-restaurados');
    const p2 = await open(browser, other.lan + '/dados');
    await p2.locator('input[type=file][accept*=zip]').setInputFiles({ name: 'copia.zip', mimeType: 'application/zip', buffer: fs.readFileSync(zip) });
    await p2.getByText('Restaurado: copia.zip').waitFor();
    const read = (p) => p.evaluate(async () => {
      const get = async (u) => (await fetch(u)).json();
      const list = await get('/api/projects');
      const [sheet] = await get('/api/datasheets');
      const pdf = await (await fetch(`/api/datasheets/${sheet.id}/file`)).text();
      return { items: (await get('/api/components')).items, projects: await Promise.all(list.map((x) => get(`/api/projects/${x.id}`))), sheet, pdf };
    });
    const [a, b] = [await read(page), await read(p2)];
    a.projects.concat(b.projects).forEach((x) => delete x.images);
    assert.deepEqual(b, a);
    assert.equal(b.pdf, PDF.toString());
    await p2.context().close();
    await other.stop();
  });
  await step('projeto sem rolagem lateral em 360, 768 e 1440 px, nos dois temas', async () => {
    const id = await page.evaluate(async () => (await (await fetch('/api/projects')).json()).find((p) => p.title.startsWith('Pisca')).id);
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      for (const width of [360, 768, 1440]) {
        await page.setViewportSize({ width, height: 860 });
        for (const [name, url] of [['inicio', '/'], ['projetos', '/projetos'], ['projeto', `/projetos/${id}`], ['datasheets', '/datasheets?q=ne555']]) {
          await page.goto('about:blank');
          await page.goto(s.lan + url);
          await page.locator('h1').first().waitFor();
          await page.locator('.md, .project, .sheets .card, .stats').first().waitFor();
          await page.waitForTimeout(150);
          const [a, b] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
          assert.ok(a <= b, `${url} em ${width}px: ${a} > ${b}`);
          // O menu cabe na largura, sem cortar nomes.
          assert.deepEqual(await page.locator('.nav a').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth).map((e) => e.textContent)), []);
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/v23-${name}-${width}-${colorScheme}.png`, fullPage: true });
        }
      }
    }
  });
  await page.context().close();
  await s.stop();
}

(async () => {
  let browser;
  try {
    // Sem argumento, roda tudo; com argumento, só a parte: node tests/e2e.cjs knowledge
    // Uma parte por vez: o 3D por software ocupa quase todos os núcleos, e as outras telas travariam por vários segundos.
    for (const part of [migration, inventory, knowledge, projects].filter((f) => !process.argv[2] || f.name === process.argv[2])) {
      browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
      await part(browser);
      await browser.close();
    }
    assert.deepEqual(problems, []);
    console.log('ok  nenhum erro no console e nenhuma requisição externa');
  } catch (e) {
    console.error('FALHOU', e, problems);
    process.exitCode = 1;
  } finally {
    servers.forEach((p) => kill(p, 'SIGKILL'));
    await browser?.close();
    fs.rmSync(BASE, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
})();
