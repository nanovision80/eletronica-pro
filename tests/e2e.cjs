// Descompacta o pacote em pastas limpas, inicia pelo script e usa o programa como o usuário.
// Requer Playwright com Chromium. NODE_DIR permite testar com outra versão do Node.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ZIP = path.join(ROOT, `eletronica-pro-${require('../package.json').version}.zip`);
const SHOTS = process.env.SHOTS;
const LAN = Object.values(os.networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal)?.address;
const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'estoque-'));
const problems = [];
const servers = [];
let port = Number(process.env.PORTA ?? 4300);

async function start(name, dir) {
  if (!dir) {
    dir = path.join(BASE, name);
    execFileSync('unzip', ['-q', ZIP, '-d', dir]);
    dir = path.join(dir, 'eletronica-pro');
  }
  const p = port++;
  const env = { ...process.env, ESTOQUE_PORTA: String(p), DISPLAY: '', WAYLAND_DISPLAY: '', PATH: `${process.env.NODE_DIR ?? ''}:${process.env.PATH}` };
  const proc = spawn('./iniciar.sh', { cwd: dir, env });
  let log = '';
  await new Promise((ok, no) => {
    const read = (d) => { log += d; if (log.includes('Para encerrar')) ok(); };
    proc.stdout.on('data', read);
    proc.stderr.on('data', read);
    proc.on('exit', (c) => no(new Error(`servidor saiu com ${c}: ${log}`)));
  });
  proc.removeAllListeners('exit');
  const s = { dir, local: `http://localhost:${p}`, lan: `http://${LAN}:${p}`, log: () => log,
    stop: () => new Promise((ok) => { proc.on('exit', ok); proc.kill('SIGTERM'); }) };
  servers.push(proc);
  return s;
}
async function open(browser, url, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, locale: 'pt-BR' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const origin = new URL(url).origin;
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(origin) && problems.push('rede: ' + r.url()));
  page.on('console', (m) => m.type() === 'error' && !page.expected?.test(m.text()) && problems.push(`console: ${m.text()} ${m.location().url} (de ${url})`));
  page.on('pageerror', (e) => problems.push('erro: ' + e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  return page;
}
const btn = (at, name) => at.getByRole('button', { name, exact: true });
const dialog = (page) => page.getByRole('dialog');
const field = (page, name) => dialog(page).getByText(name, { exact: true }).locator('xpath=ancestor::label').locator('input, select, textarea');
const rows = (page) => page.locator('.part, tbody tr');
const expectRows = (page, n, what = '') =>
  page.waitForFunction((k) => document.querySelectorAll('.part, tbody tr').length === k, n, { timeout: 4000 }).catch(async () => {
    throw new Error(`${what}: esperava ${n} linhas, vieram ${await rows(page).count()}`);
  });
const quantity = (page, name) => page.getByLabel(new RegExp(`^Quantidade de .*${name}`));
const waitQuantity = (page, name, n, timeout = 4000) =>
  page.waitForFunction(([k, v]) => [...document.querySelectorAll('.stepper input')].some((i) => i.ariaLabel.includes(k) && i.value === v), [name, String(n)], { timeout });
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
    const v1 = await open(browser, 'file://' + path.join(ROOT, 'v1/estoque.html'));
    await btn(v1, 'Colar uma lista').click();
    await batch(v1, LIST);
    await v1.locator('.status').click();
    json = fs.readFileSync(await saved(v1, () => btn(v1, 'Baixar JSON').click()), 'utf8');
    await v1.context().close();
  });
  const page = await open(browser, s.lan);
  await step('importa o JSON da versão 1 sem perda, pelo IP da rede', async () => {
    assert.equal(await page.evaluate(() => window.isSecureContext), false, 'o teste precisa ocorrer em http:// de rede');
    await page.getByRole('link', { name: 'Dados', exact: true }).click();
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
    await p2.getByRole('link', { name: 'Estoque', exact: true }).click();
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
    await btn(page, 'Adicionar componente').click();
    // A janela fica no centro da tela.
    const b = await dialog(page).boundingBox();
    assert.ok(Math.abs(b.x + b.width / 2 - 720) < 2 && Math.abs(b.y + b.height / 2 - 450) < 2, JSON.stringify(b));
    if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/cadastro.png` }); }
    await field(page, 'Tipo').selectOption('resistor');
    await field(page, 'Resistência').fill('472');
    await btn(page, '4,7 kΩ').click();
    await field(page, 'Quantidade').fill('10');
    await btn(page, 'Salvar').click();
    await dialog(page).waitFor({ state: 'detached' });
    await btn(page, 'Cadastrar em lote').click();
    await batch(page, LIST);
  });
  await step('números do painel levam à lista filtrada', async () => {
    assert.deepEqual(await page.locator('.stat').allTextContents(), ['12itens', '212unidades', '5acabando', '1esgotado']);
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
    await page.getByLabel('Buscar no estoque').fill('4k7');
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
    await phone.waitForTimeout(1200);
    for (const p of [page, phone]) await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    await waitQuantity(page, 'NE555P', 28);
    await waitQuantity(phone, 'NE555P', 28);
  });
  await step('clicar em + e abrir a edição em seguida não gera falso conflito', async () => {
    await page.getByRole('button', { name: /^Aumentar .*LM358/ }).click();
    await page.getByRole('button', { name: /^Editar .*LM358/ }).click();
    assert.equal(await field(page, 'Quantidade').inputValue(), '7');
    await field(page, 'Observações').fill('caixa azul');
    await btn(page, 'Salvar').click();
    await dialog(page).waitFor({ state: 'detached' });
    await page.getByText('caixa azul').waitFor();
  });
  await step('edição com dados antigos é recusada e avisa dentro da janela', async () => {
    page.expected = /409/;
    await page.getByRole('button', { name: /^Editar .*BC547/ }).click();
    await field(page, 'Observações').fill('x');
    await phone.getByRole('button', { name: /^Diminuir .*BC547/ }).click();
    await phone.waitForTimeout(1000);
    await btn(page, 'Salvar').click();
    await dialog(page).getByText('foi alterado em outro aparelho').waitFor();
    await btn(page, 'Fechar').click();
    await waitQuantity(page, 'BC547', 2);
  });
  await step('detalhes, histórico, limite próprio, exclusão e desfazer', async () => {
    await page.getByRole('link', { name: /^Detalhes de .*NE555P/ }).click();
    await page.getByText('ajuste, de').first().waitFor();
    assert.deepEqual((await page.locator('.diff').allTextContents()).sort(), ['+20', '+3', '+5']);
    await btn(page, 'Editar').click();
    await dialog(page).getByPlaceholder('5', { exact: true }).fill('30');
    await btn(page, 'Salvar').click();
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
  await step('sem rolagem lateral em 360, 768 e 1440 px, nos dois temas', async () => {
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      for (const width of [360, 768, 1440]) {
        await page.setViewportSize({ width, height: 860 });
        for (const url of ['/', '/estoque', '/dados', '/estoque#tabela', '/teoria', '/teoria/led']) {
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
  await btn(page, 'Cadastrar em lote').click();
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

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    // Sem argumento, roda tudo; com argumento, só a parte: node tests/e2e.cjs knowledge
    await Promise.all([migration, inventory, knowledge].filter((f) => !process.argv[2] || f.name === process.argv[2]).map((f) => f(browser)));
    assert.deepEqual(problems, []);
    console.log('ok  nenhum erro no console e nenhuma requisição externa');
  } catch (e) {
    console.error('FALHOU', e, problems);
    process.exitCode = 1;
  } finally {
    servers.forEach((p) => p.kill('SIGKILL'));
    await browser.close();
    fs.rmSync(BASE, { recursive: true, force: true });
  }
})();
