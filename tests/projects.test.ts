import { describe as suite, expect, test } from 'vitest';
import { parseLine } from '../src/batch/parse';
import { validateDraft, type Component } from '../src/domain/component';
import { imageUrls } from '../src/projects/images';
import { projectText, readProject, readQuantity, setStatus } from '../src/projects/markdown';
import { compareProject, compareReference, isReady, totals, type Choices } from '../src/projects/match';

const MODEL = `---
titulo: Pisca-pisca com NE555
situacao: ideia
dificuldade: iniciante
etiquetas: temporizador, LED
---

## Lista de materiais

| Qtd | Componente | Observação |
|---:|---|---|
| 1 | CI NE555P DIP-8 | |
| 2 | resistor 10k 1/4W | |
| 1 | capacitor eletrolítico 10uF 16V | |
| 1 | LED vermelho 5mm | indica a saída |

## Montagem

Texto livre, com imagens por link, código e tabelas.
`;

suite('leitura do .md', () => {
  test('modelo da especificação', () => {
    const p = readProject(MODEL, 'x.md');
    expect(p).toMatchObject({ title: 'Pisca-pisca com NE555', status: 'ideia', difficulty: 'iniciante', tags: ['temporizador', 'LED'], hasMaterials: true });
    expect(p.materials.map((m) => [m.quantity, m.text, m.note])).toEqual([
      [1, 'CI NE555P DIP-8', ''], [2, 'resistor 10k 1/4W', ''], [1, 'capacitor eletrolítico 10uF 16V', ''], [1, 'LED vermelho 5mm', 'indica a saída'],
    ]);
    expect(projectText(MODEL)).toBe('## Montagem\n\nTexto livre, com imagens por link, código e tabelas.');
  });

  test('variações do cabeçalho e da tabela', () => {
    const p = readProject('\uFEFF---\r\nTítulo: "Fonte: 5V"\r\netiquetas: [fonte, bancada]\r\nsituação: rascunho\r\n---\r\n# Outro\r\n### Lista de Materiais\r\nCompre antes.\r\n\r\nComponente | Qtd.\r\n--- | ---\r\n**resistor** `4k7` | 2 un\r\nresistor 4k7 | x3\r\n[regulador LM7805](http://a.b) \\| 5V | ~4\r\n\r\nFim.\r\n### Montagem\r\nx\r\n');
    expect(p).toMatchObject({ title: 'Fonte: 5V', status: 'rascunho', tags: ['fonte', 'bancada'] });
    expect(p.materials.map((m) => [m.key, m.quantity])).toEqual([['resistor 4k7', 2], ['resistor 4k7 #2', 3], ['regulador lm7805 | 5v', null]]);
    expect(projectText('---\ntitulo: a\n---\n## Materiais\nAntes.\n\n| Qtd | Componente |\n|--|--|\n| 1 | x |\n\nDepois.')).toBe('## Materiais\nAntes.\n\n\nDepois.');
  });

  test('etiquetas em lista, título no texto e no nome do arquivo', () => {
    expect(readProject('---\netiquetas:\n  - a\n  - b\n---\n# Do *texto*\n').tags).toEqual(['a', 'b']);
    expect(readProject('# Do *texto*\n').title).toBe('Do texto');
    expect(readProject('nada', 'meu projeto.md').title).toBe('meu projeto');
  });

  test('fora do modelo: importa, mas sem materiais', () => {
    for (const text of ['', 'só texto', '## Lista de materiais\n\n- resistor', '## Lista de materiais\n\n| A | B |\n|---|---|\n| 1 | 2 |',
      '```\n## Lista de materiais\n\n| Qtd | Componente |\n|---|---|\n| 1 | x |\n```', '---\nsem fim', '## Lista de materiais\n## Outra\n| Qtd | Componente |\n|---|---|\n| 1 | x |']) {
      expect(readProject(text), text).toMatchObject({ materials: [], hasMaterials: false });
    }
  });

  test('quantidades', () => {
    expect(['1', '10 un', '2x', 'x4', '3 pçs', '5 peças'].map(readQuantity)).toEqual([1, 10, 2, 4, 3, 5]);
    expect(['', '0', '1,5', '2-3', '~2', 'alguns', '1 m'].map(readQuantity)).toEqual([null, null, null, null, null, null, null]);
  });

  test('trocar a situação só mexe nessa linha', () => {
    expect(setStatus(MODEL, 'concluído')).toBe(MODEL.replace('situacao: ideia', 'situacao: concluído'));
    expect(setStatus(setStatus(MODEL, 'concluído'), 'ideia')).toBe(MODEL);
    const crlf = `\uFEFF${MODEL.replace(/\n/g, '\r\n')}`;
    expect(setStatus(crlf, 'em andamento')).toBe(crlf.replace('situacao: ideia', 'situacao: em andamento'));
    expect(setStatus('---\r\ntitulo: a\r\n---\r\nx', 'ideia')).toBe('---\r\ntitulo: a\r\nsituacao: ideia\r\n---\r\nx');
    expect(setStatus('\uFEFF# a\n', 'ideia')).toBe('\uFEFF---\nsituacao: ideia\n---\n\n# a\n');
    expect(setStatus('---\nsituação:\n---\n', 'ideia')).toBe('---\nsituação: ideia\n---\n');
    for (const t of ['', '# a', '---\nx: 1\n---\n']) expect(readProject(setStatus(t, 'concluído')).status).toBe('concluído');
  });

  test('imagens da internet', () => {
    expect(imageUrls('![a](https://a.com/x y.png)\n![a](<https://a.com/x y.png> "t") ![b](img/local.png) [link](https://a.com/z.png)\n\n| x |\n|---|\n| ![c][r] |\n\n<img alt="d" src="https://a.com/d.png?a=1&amp;b=2">\n\n`![e](https://a.com/e.png)`\n\n![f](data:image/png;base64,AA==)\n\n[r]: https://a.com/r.png'))
      .toEqual(['https://a.com/x%20y.png', 'https://a.com/r.png', 'https://a.com/d.png?a=1&b=2']);
  });
});

const stock = (...lines: string[]): Component[] =>
  lines.map((l, i) => {
    const { data, issues } = validateDraft(parseLine(l).draft);
    if (!data) throw new Error(`${l}: ${issues[0]?.message}`);
    return { ...data, id: `c${i}`, createdAt: '', updatedAt: '', version: 1 };
  });
const need = (...rows: [number, string][]) =>
  readProject(`## Lista de materiais\n\n| Qtd | Componente |\n|---|---|\n${rows.map(([q, t]) => `| ${q} | ${t} |`).join('\n')}\n`).materials;
const one = (text: string, items: string[], quantity = 1) => compareProject(need([quantity, text]), stock(...items), new Map())[0]!;
const status = (text: string, ...items: string[]) => one(text, items).status;

suite('comparação com o estoque', () => {
  test('referência', () => {
    for (const have of ['NE555', 'NE555P', 'ne-555p']) expect(compareReference('NE555', have), have).toBe('');
    for (const [want, have] of [['NE555P', 'NE555'], ['555', 'NE555P'], ['7805', 'L7805CV'], ['ESP32', 'ESP32-C3'], ['ESP32', 'ESP32 DevKit']]) expect(compareReference(want!, have!), have).toBeTruthy();
    for (const [want, have] of [['LM35', 'LM358'], ['LM358', 'LM35'], ['1N400', '1N4007'], ['BC547', 'BC548'], ['55', 'NE555']]) expect(compareReference(want!, have!), have).toBeNull();
    expect(status('CI NE555', 'CI NE555P 1')).toBe('tem');
    expect(status('CI NE555P', 'CI NE555 1')).toBe('confirmar');
    expect(status('NE555P', 'CI NE555P 1')).toBe('tem');
    expect(status('sensor DHT22', 'módulo DHT22 1')).toBe('confirmar');
  });

  test('valor principal precisa ser igual', () => {
    expect(status('resistor 10k', 'resistor 0,01M 1')).toBe('tem');
    expect(status('resistor 10k', 'resistor 12k 1')).toBe('falta');
    expect(status('fonte 5V', 'fonte 12V 1')).toBe('falta');
    expect(status('cristal 16MHz', 'cristal 8MHz 1')).toBe('falta');
  });

  test('tensão, potência e corrente: o estoque pode ser maior, nunca menor', () => {
    expect(status('capacitor 10uF 16V', 'capacitor 10uF 25V 1')).toBe('tem');
    expect(status('capacitor 10uF 16V', 'capacitor 10uF 10V 1')).toBe('falta');
    expect(status('capacitor 10uF 16V', 'capacitor 10uF 1')).toBe('confirmar');
    expect(status('resistor 10k 1/4W', 'resistor 10k 1W 1')).toBe('tem');
    expect(status('resistor 10k 1W', 'resistor 10k 1/4W 1')).toBe('falta');
    expect(status('transistor BC547 100mA', 'transistor BC547 1')).toBe('tem');
    expect(status('transistor IRFZ44N 60V', 'transistor IRFZ44N 55V 1')).toBe('confirmar');
  });

  test('tensão de Zener, de saída e de bobina precisa ser igual', () => {
    expect(status('zener 5V1 BZX55', 'zener 5V1 BZX55 1')).toBe('tem');
    expect(compareProject(need([1, 'diodo zener tensao=5V1 ref=BZX']), stock('diodo zener tensao=6V2 ref=BZX 1'), new Map())[0]!.status).toBe('confirmar');
    expect(status('relé 5V', 'relé 12V 1')).toBe('falta');
    expect(status('relé 5V 5A', 'relé 5V 10A 1')).toBe('tem');
  });

  test('cor, subtipo, dielétrico e encapsulamento pedem confirmação', () => {
    expect(status('LED vermelho 5mm', 'LED vermelho 5mm 1')).toBe('tem');
    expect(one('LED vermelho 5mm', ['LED azul 5mm 1'])).toMatchObject({ status: 'confirmar', options: [{ id: 'c0', reasons: ['cor: azul'] }] });
    expect(status('capacitor cerâmico 100nF', 'capacitor poliéster 100nF 1')).toBe('confirmar');
    expect(status('capacitor cerâmico 100nF', 'capacitor 100nF 1')).toBe('confirmar');
    expect(one('CI NE555P DIP-8', ['CI NE555P SOIC-8 1']).options[0]!.reasons).toEqual(['encapsulamento SOIC-8']);
    expect(one('CI NE555P DIP-8', ['CI NE555P 1']).options[0]!.reasons).toEqual(['cadastro sem encapsulamento']);
    expect(status('CI NE555P', 'CI NE555P SOIC-8 1')).toBe('tem');
    expect(status('resistor 10k smd', 'resistor 10k 0805 1')).toBe('tem');
  });

  test('texto ambíguo nunca vira "tem"', () => {
    expect(one('capacitor 100', ['capacitor 100uF 5']).problems[0]).toMatch(/pode ser 100 µF ou 100 pF/);
    expect(status('capacitor 100', 'capacitor 100uF 5')).toBe('confirmar');
    expect(status('LED 5mm', 'LED azul 5mm 5')).toBe('confirmar');
    expect(one('resistor 10k para o LED', ['resistor 10k 5'])).toMatchObject({ status: 'tem', unread: 'para o LED' });
    // Um número solto no texto não pode ser tomado pela quantidade.
    expect(one('módulo relé 2 canais', ['módulo relé 2 canais x3'])).toMatchObject({ status: 'tem', needed: 1 });
  });

  test('soma os itens que servem, do mais próximo ao mais folgado', () => {
    const r = one('resistor 10k 5%', ['resistor 10k 1% 8', 'resistor 10k 5% 3'], 10);
    expect(r).toMatchObject({ status: 'tem', picks: [{ id: 'c1', amount: 3 }, { id: 'c0', amount: 7 }] });
    expect(one('capacitor 10uF 16V', ['capacitor 10uF 100V 5', 'capacitor 10uF 25V 5']).picks).toEqual([{ id: 'c1', amount: 1 }]);
    expect(one('resistor 10k', ['resistor 10k 1/4W 2', 'resistor 12k 9'], 3)).toMatchObject({ status: 'parcial', picks: [{ id: 'c0', amount: 2 }] });
    expect(one('resistor 10k', ['resistor 10k 0'])).toMatchObject({ status: 'falta', serves: ['c0'] });
  });

  test('duas linhas não usam a mesma unidade', () => {
    const items = stock('resistor 10k 1/4W 3');
    const lines = compareProject(need([2, 'resistor 10k'], [2, 'resistor 10k 1/4W']), items, new Map());
    expect(lines.map((l) => l.status)).toEqual(['tem', 'parcial']);
    expect(totals(lines)).toEqual([{ id: 'c0', amount: 3 }]);
    expect(compareProject(need([1, 'resistor 10k']), items, new Map(), 4)[0]).toMatchObject({ status: 'parcial', needed: 4 });
  });

  test('a escolha do usuário vale, reserva primeiro e some com a peça', () => {
    const items = stock('LED azul 5mm 1', 'LED vermelho 5mm 5');
    const rows = need([1, 'LED azul 5mm'], [1, 'LED verde 5mm'], [2, 'fio']);
    const choices: Choices = new Map([['led verde 5mm', { ignore: false, components: ['c0'] }], ['fio', { ignore: true }]]);
    const lines = compareProject(rows, items, choices);
    expect(lines.map((l) => [l.status, l.manual])).toEqual([['confirmar', false], ['tem', true], ['ignorada', true]]);
    expect(isReady(lines)).toBe(false);
    expect(isReady(lines.slice(1))).toBe(true);
    expect(isReady(lines.slice(2))).toBe(false);
    expect(compareProject(rows, items.slice(1), choices)[1]).toMatchObject({ status: 'confirmar', manual: false });
  });
});
