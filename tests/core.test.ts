import { describe as suite, expect, test } from 'vitest';
import { parseBatch, parseLine } from '../src/batch/parse';
import { TYPES } from '../src/domain/catalog';
import { identityKey, validateDraft, type Component, type Draft } from '../src/domain/component';
import { planCommit, reviewRows, type Row } from '../src/domain/review';
import { canonicalText, formatValue, parseField, parseValue, type Unit } from '../src/domain/units';
import { uid } from '../src/domain/text';
import { toBackup } from '../src/io/backup';
import { parseCsv, readCsv, toCsv } from '../src/io/csv';
import { rowsFromBackup, rowsFromFile } from '../src/io/import';
import { toMarkdown } from '../src/io/markdown';
import { search } from '../src/search/search';

const value = (s: string, u: Unit) => {
  const r = parseValue(s, u);
  return r.kind === 'ok' ? r.base : r.kind === 'ambiguous' ? r.options.map((o) => o.label) : 'erro';
};
const rowOf = (draft: Draft, over: Partial<Row> = {}): Row => ({ id: uid(), source: '', draft, include: true, ...over });
const stockOf = (...lines: string[]): Component[] =>
  planCommit(lines.map((l) => {
    const p = parseLine(l);
    const { issues } = validateDraft(p.draft);
    if (issues.length || p.doubt) throw new Error(`${l}: ${JSON.stringify(issues)} ${p.doubt}`);
    return rowOf(p.draft, { action: 'separado' });
  }), []);

suite('valores', () => {
  test.each<[string, Unit, number]>([
    ['4k7', 'Ω', 4700], ['4,7k', 'Ω', 4700], ['4.7k', 'Ω', 4700], ['4700', 'Ω', 4700], ['4K7 ohm', 'Ω', 4700],
    ['0R47', 'Ω', 0.47], ['R47', 'Ω', 0.47], ['470', 'Ω', 470], ['470R', 'Ω', 470], ['472R', 'Ω', 472], ['1M', 'Ω', 1e6], ['0', 'Ω', 0],
    ['2M2', 'Ω', 2.2e6], ['1.234,5', 'Ω', 1234.5],
    ['100n', 'F', 1e-7], ['0,1uF', 'F', 1e-7], ['100000pF', 'F', 1e-7], ['104', 'F', 1e-7], ['104K', 'F', 1e-7], ['4n7', 'F', 4.7e-9],
    ['1000µF', 'F', 1e-3], ['229', 'F', 2.2e-12],
    ['1/4W', 'W', 0.25], ['0,25W', 'W', 0.25], ['1/4', 'W', 0.25],
    ['±5%', '%', 5], ['500mA', 'A', 0.5], ['500MA', 'A', 0.5], ['3V3', 'V', 3.3], ['-12V', 'V', -12], ['12Vdc', 'V', 12],
    ['16mhz', 'Hz', 16e6], ['32.768kHz', 'Hz', 32768], ['10uH', 'H', 1e-5], ['2200mAh', 'Ah', 2.2], ['2,54mm', 'mm', 2.54],
  ])('%s em %s', (s, u, n) => expect(value(s, u)).toBeCloseTo(n, 15));

  test.each<[string, Unit, string[]]>([
    ['1m', 'Ω', ['1 MΩ', '0,001 Ω']],
    ['472', 'Ω', ['472 Ω', '4,7 kΩ']],
    ['1.000', 'Ω', ['1 kΩ', '1 Ω']],
    ['10', 'F', ['10 µF', '10 pF']],
    ['16', 'Hz', ['16 MHz', '16 kHz', '16 Hz']],
  ])('%s em %s é ambíguo', (s, u, labels) => expect(value(s, u)).toEqual(labels));

  test.each<[string, Unit]>([['abc', 'Ω'], ['1 1/2W', 'W'], ['100nF', 'Ω'], ['10k', 'F'], ['', 'V'], ['1/0', 'W'], ['5V', 'A'], ['1N4733A', 'A'], ['2N2222A', 'A']])(
    '%s em %s é recusado', (s, u) => expect(value(s, u)).toBe('erro'));

  test('faixa', () => {
    expect(parseField('3,3-5V', 'V', true)).toEqual({ kind: 'ok', base: 3.3, max: 5 });
    expect(parseField('1.2 a 37V', 'V', true)).toEqual({ kind: 'ok', base: 1.2, max: 37 });
    expect(parseField('3,3-5V', 'V').kind).toBe('error');
  });

  test('o texto canônico é lido de volta sem ambiguidade', () => {
    const units: Unit[] = ['Ω', 'F', 'H', 'V', 'A', 'W', 'Hz', '%', 'Ah', 'mm'];
    for (const u of units) {
      for (let e = u === 'F' || u === 'H' ? -11 : -1; e <= (u === 'F' ? -1 : 6); e++) {
        for (const m of [1, 1.234, 2.2, 4.7, 4.72, 9.99]) {
          const base = m * 10 ** e;
          const text = canonicalText({ base }, u);
          const r = parseValue(text, u);
          expect(r.kind, `${text} (${u})`).toBe('ok');
          if (r.kind === 'ok') expect(Math.abs(r.base / base - 1), text).toBeLessThan(1e-6);
        }
      }
    }
  });
  test('identificadores são válidos e únicos', () => {
    const ids = Array.from({ length: 1000 }, uid);
    expect(new Set(ids).size).toBe(1000);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  test('formatos', () => {
    expect(formatValue(4700, 'Ω')).toBe('4,7 kΩ');
    expect(formatValue(1e-7, 'F')).toBe('100 nF');
    expect(formatValue(1e-3, 'F')).toBe('1000 µF');
  });
});

suite('lote', () => {
  const one = (l: string) => {
    const p = parseLine(l);
    return { ...p, ...p.draft };
  };
  test('exemplos do design', () => {
    expect(one('resistor 4k7 1/4W 50')).toMatchObject({ type: 'resistor', specs: { resistencia: '4k7', potencia: '1/4W' }, quantity: '50' });
    expect(one('capacitor 100nF 50V ceramico x30')).toMatchObject({
      type: 'capacitor', specs: { capacitancia: '100nF', tensao: '50V', dieletrico: 'cerâmico' }, quantity: '30' });
    expect(one('CI NE555P DIP-8 10')).toMatchObject({ type: 'ci', reference: 'NE555P', package: 'DIP-8', quantity: '10' });
    expect(one('transistor BC547 TO-92 25un')).toMatchObject({ type: 'transistor', reference: 'BC547', package: 'TO-92', quantity: '25' });
  });
  test('número único não vira quantidade', () => {
    expect(one('CI 4017')).toMatchObject({ reference: '4017', quantity: '' });
    expect(one('CI 4017 5')).toMatchObject({ reference: '4017', quantity: '5' });
    expect(one('resistor 470')).toMatchObject({ specs: { resistencia: '470' }, quantity: '' });
    expect(one('resistor 470 1/4W')).toMatchObject({ specs: { resistencia: '470', potencia: '1/4W' }, quantity: '' });
    expect(one('resistor 10k 1206')).toMatchObject({ package: '1206', quantity: '' });
  });
  test('quantidade no meio pede confirmação', () => {
    expect(one('resistor 4k7 50 1/4W')).toMatchObject({ quantity: '50', doubt: expect.stringContaining('50') });
  });
  test('número sobrando é apontado', () => expect(one('capacitor 100nF 50 30').doubt).toContain('50'));
  test('variações', () => {
    expect(one('50 resistores 10k 5%')).toMatchObject({ type: 'resistor', quantity: '50', specs: { resistencia: '10k', tolerancia: '5%' } });
    expect(one('LED vermelho 5mm 100')).toMatchObject({ type: 'led', specs: { cor: 'vermelho', tamanho: '5mm' }, quantity: '100' });
    expect(one('led branco quente alto brilho 5 mm 10 un')).toMatchObject({ specs: { cor: 'branco quente', subtipo: 'alto brilho', tamanho: '5mm' }, quantity: '10' });
    expect(one('eletrolitico 100 uF 25 V 10')).toMatchObject({ type: 'capacitor', specs: { capacitancia: '100uF', tensao: '25V', dieletrico: 'eletrolítico' } });
    expect(one('zener 1N4733A 5V1 20')).toMatchObject({ type: 'diodo', reference: '1N4733A', specs: { subtipo: 'Zener', tensao: '5V1' } });
    expect(one('mosfet n IRFZ44N TO-220 4')).toMatchObject({ type: 'transistor', reference: 'IRFZ44N', specs: { subtipo: 'MOSFET N' } });
    expect(one('Arduino Uno 2')).toMatchObject({ type: 'modulo', reference: 'Arduino Uno', quantity: '2' });
    expect(one('módulo relé 2 canais 5V')).toMatchObject({ type: 'modulo', reference: 'relé 2 canais', specs: { tensao: '5V' }, quantity: '' });
    expect(one('potenciometro B10K 3')).toMatchObject({ specs: { resistencia: '10K', curva: 'linear' }, quantity: '3' });
    expect(one('cristal 16MHz HC-49 5')).toMatchObject({ type: 'cristal', specs: { frequencia: '16MHz' }, package: 'HC-49' });
    expect(one('regulador 7805 TO-220 8')).toMatchObject({ type: 'regulador', reference: '7805', quantity: '8' });
    expect(one('bateria 18650 3,7V 2200mAh 4')).toMatchObject({ type: 'fonte', reference: '18650', specs: { subtipo: 'bateria', tensao: '3,7V', capacidade: '2200mAh' } });
    expect(one('push button 6x6mm 20')).toMatchObject({ type: 'chave', specs: { subtipo: 'push button' }, quantity: '20' });
    expect(one('capacitor 104 20')).toMatchObject({ specs: { capacitancia: '104' }, quantity: '20' });
    expect(one('CI LM358 função="amplificador operacional" qtd=6')).toMatchObject({ reference: 'LM358', specs: { funcao: 'amplificador operacional' }, quantity: '6' });
  });
  test('quantidade seguida de campo nomeado ou link', () => {
    expect(one('sensor DHT22 2 obs="gaveta 3"')).toMatchObject({ reference: 'DHT22', quantity: '2', notes: 'gaveta 3' });
    expect(one('CI LM358 4 https://exemplo.com/lm358.pdf')).toMatchObject({ quantity: '4', datasheetUrl: 'https://exemplo.com/lm358.pdf' });
    expect(one('sensor DHT22 2 obs=x').doubt).toBeUndefined();
  });
  test('sem tipo, linha inválida; linhas vazias e comentários são ignorados', () => {
    const rows = parseBatch('\n# caixa azul\nxyz123 4\n');
    expect(rows).toHaveLength(1);
    expect(reviewRows([rowOf(rows[0]!.draft)], [])[0]!.status).toBe('inválida');
  });
  test('todo nome de tipo é reconhecido como o próprio tipo', () => {
    for (const t of TYPES) for (const a of t.aliases) expect(parseLine(`${a} ABC1 3`).draft.type, a).toBe(t.id);
  });
});

const demo = () => stockOf(
  'resistor 4.7k 1/4W axial 50', 'resistor 10k 1/4W axial 100', 'resistor 1k 0805 200', 'resistor 100k 7',
  'capacitor eletrolítico 100uF 25V radial 30', 'capacitor eletrolítico 100uF 16V radial 3', 'capacitor cerâmico 100nF 50V 30',
  'capacitor eletrolítico 10uF 125V 2', 'CI NE555P DIP-8 10', 'CI NE556N DIP-14 2', 'CI LM358 DIP-8 6', 'LED vermelho 5mm 40',
  'transistor BC547 TO-92 25', 'módulo ESP32 tensao=3,3-5V x1');

suite('busca', () => {
  const items = demo();
  const names = (q: string) => search(items, q).items.map((c) => c.reference || Object.values(c.specs).map((v) => (typeof v === 'string' ? v : v.raw)).join(' '));
  test.each<[string, string[]]>([
    ['4k7', ['4.7k 1/4W']], ['4700', ['4.7k 1/4W']], ['ne55', ['NE555P', 'NE556N']],
    ['resistencia:1k..10k', ['1k', '4.7k 1/4W', '10k 1/4W']], ['qtd<5', ['NE556N', 'ESP32', 'x']],
    ['resistor -smd', ['4.7k 1/4W', '10k 1/4W', '100k']], ['smd', ['1k']], ['tipo:led', ['vermelho 5mm']],
    ['to-92', ['BC547']], ['to92', ['BC547']], ['ref=LM358', ['LM358']], ['tensao:4v', ['ESP32']],
  ])('%s', (q, expected) => {
    if (expected.includes('x')) expect(names(q)).toHaveLength(4);
    else expect(names(q)).toEqual(expected);
  });
  test('termos combinados e tensão exata', () => {
    expect(search(items, 'capacitor eletrolitico 25v').items).toHaveLength(1);
    expect(search(items, 'capacitor 100 nF').items).toHaveLength(1);
    expect(search(items, 'tensao>=25').items).toHaveLength(3);
    expect(search(items, 'tensao >= 25 qtd>=30').items).toHaveLength(2);
  });
  test('"ci" não traz capacitores', () => expect(new Set(search(items, 'ci').items.map((c) => c.type))).toEqual(new Set(['ci'])));
  test('aproximação', () => {
    const r = search(items, 'LM385');
    expect(r.approximate).toBe(true);
    expect(r.items.map((c) => c.reference)).toEqual(['LM358']);
    expect(search(items, 'zzzzzz').items).toEqual([]);
  });
  test('campo desconhecido avisa e consulta incompleta não quebra', () => {
    expect(search(items, 'xpto:3').warnings).toHaveLength(1);
    for (const q of ['tensao>=', '-', '"', ':', 'a:"', '>=', '..', 'tensao:..', '((', '\\']) expect(() => search(items, q)).not.toThrow();
    expect(search(items, 'tensao>=').items).toHaveLength(items.length);
  });
  test('referência exata vem primeiro', () => {
    const s = stockOf('CI NE555P 1', 'CI NE555 1', 'CI SNE555 1');
    expect(search(s, 'ne555').items.map((c) => c.reference)).toEqual(['NE555', 'NE555P', 'SNE555']);
  });
  test('menos de 50 ms com 5.000 itens', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ ...items[i % items.length]!, id: String(i), reference: `REF${i}` }));
    search(many, 'aquecimento');
    const times = ['4k7', 'ref49', 'capacitor eletrolitico 25v', 'tensao>=25', 'naoexiste'].map((q) => {
      const t = performance.now();
      search(many, q);
      return [q, Math.round(performance.now() - t)];
    });
    console.log('tempos em ms:', JSON.stringify(times));
    for (const [q, ms] of times) expect(ms, String(q)).toBeLessThan(50);
  });
});

suite('duplicados', () => {
  const draft = (l: string) => parseLine(l).draft;
  const key = (l: string) => identityKey(validateDraft(draft(l)).data!);
  test('mesmo valor escrito de outra forma é o mesmo item', () => {
    expect(key('resistor 4k7 1')).toBe(key('resistor 4.7k 1'));
    expect(key('resistor 4k7 1/4W 1')).not.toBe(key('resistor 4k7 1W 1'));
    expect(key('CI NE555 DIP-8 1')).toBe(key('ci ne555 dip8 1'));
  });
  test('exige decisão e aplica cada uma', () => {
    const stock = stockOf('resistor 4k7 50');
    const row = rowOf(draft('resistor 4.7k 10'));
    expect(reviewRows([row], stock)[0]).toMatchObject({ status: 'repetida', resolved: false, duplicateOf: { quantity: 50 } });
    expect(() => planCommit([row], stock)).toThrow();
    expect(planCommit([{ ...row, action: 'somar' }], stock)).toMatchObject([{ id: stock[0]!.id, quantity: 60 }]);
    expect(planCommit([{ ...row, action: 'substituir' }], stock)).toMatchObject([{ id: stock[0]!.id, quantity: 10 }]);
    expect(planCommit([{ ...row, action: 'separado' }], stock)[0]!.id).not.toBe(stock[0]!.id);
    expect(planCommit([{ ...row, include: false }], stock)).toEqual([]);
  });
  test('repetição dentro do próprio lote', () => {
    const rows = ['resistor 1k 5', 'resistor 1k 7'].map((l) => rowOf(draft(l)));
    expect(reviewRows(rows, []).map((s) => s.status)).toEqual(['pronta', 'repetida']);
    expect(planCommit([rows[0]!, { ...rows[1]!, action: 'somar' }], [])).toMatchObject([{ quantity: 12 }]);
  });
});

suite('exportação e importação', () => {
  const items = [...demo(), ...stockOf('resistor 4k7 1/4W axial 0', 'CI 4017 0')];
  items[3]!.extras = [{ name: 'lote | a=b', value: 'x\\y; "z"' }];
  items[5]!.lowLimit = 2;
  items[4]!.notes = '=1+1\nsegunda linha <img src=x onerror=alert(1)> | fim';
  const strip = (list: Component[]) => list.map(({ createdAt: _c, updatedAt: _u, id: _i, ...c }) => c);

  test('JSON em catálogo vazio reproduz os mesmos itens, com ids e datas', () => {
    const rows = rowsFromBackup(toBackup(items, 'cat'));
    expect(planCommit(rows, [])).toEqual(items);
  });
  test('reimportar o mesmo JSON pede decisão em tudo', () => {
    const states = reviewRows(rowsFromBackup(toBackup(items.slice(0, 10), 'cat')), items);
    expect(states.every((s) => s.status === 'repetida')).toBe(true);
  });
  test('CSV preserva os dados', () => {
    const rows = parseCsv(toCsv(items)).map((r) => ({ ...r, action: 'separado' as const }));
    const back = planCommit(rows, []);
    expect(back.map(identityKey)).toEqual(items.map(identityKey));
    expect(back.map((c) => [c.lowLimit, c.quantity, c.notes.replace(/\s+/g, ' ')])).toEqual(items.map((c) => [c.lowLimit, c.quantity, c.notes.replace(/\s+/g, ' ')]));
    expect(strip(back)[3]!.extras).toEqual(items[3]!.extras);
  });
  test('CSV não gera fórmulas', () => expect(toCsv(items)).toContain("'=1+1"));
  test('CSV de planilha: vírgula, 0805 sem zero, coluna extra e Windows-1252', () => {
    const [r] = parseCsv('Tipo,Resistência,Encapsulamento,Qtd,Gaveta\nresistor,"4,7k",805,9,A3\n');
    expect(r!.draft).toMatchObject({ type: 'resistor', specs: { resistencia: '4,7k' }, package: '0805', quantity: '9', extras: [{ name: 'Gaveta', value: 'A3' }] });
    const latin = Uint8Array.from('Tipo;Refer\xeancia;Qtd\nM\xf3dulo;X1;2', (ch) => ch.charCodeAt(0));
    expect(rowsFromFile('a.csv', latin.buffer)[0]!.draft).toMatchObject({ type: 'modulo', reference: 'X1' });
    expect(() => readCsv('a;"b')).toThrow();
  });
  test('arquivos inválidos são recusados', () => {
    const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
    const bad = JSON.parse(toBackup(items, 'c'));
    bad.items[2].quantity = -1;
    for (const s of ['{', '{}', '{"app":"estoque-componentes","version":99,"items":[]}', JSON.stringify(bad)]) {
      expect(() => rowsFromFile('b.json', bytes(s))).toThrow();
    }
    expect(() => rowsFromFile('b.csv', bytes('nome;qtd\na;1'))).toThrow();
  });
  test('Markdown', () => {
    const md = toMarkdown(items, new Date(2026, 11, 29));
    console.log(md);
    expect(md).toContain('| 4,7 kΩ | 0,25 W |');
    expect(md).toContain('## Esgotados (2 itens)');
    expect(md).not.toContain('<img');
    for (const block of md.split('\n\n').filter((b) => b.startsWith('|'))) {
      const cols = block.trim().split('\n').map((l) => l.replace(/\\[\\|]/g, '').split('|').length);
      expect(new Set(cols).size, block).toBe(1);
    }
  });
});
