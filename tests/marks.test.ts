import { expect, test } from 'vitest';
import { capacitorCode, colorBands, eia96, explainBands, readBands, smdCode } from '../src/domain/marks';
import { parseLine } from '../src/batch/parse';
import { validateDraft } from '../src/domain/component';

test('cores do resistor', () => {
  const b = (r: number, t?: number) => colorBands(r, t)?.join(' ');
  expect(b(4700)).toBe('amarelo violeta vermelho ouro');
  expect(b(330, 5)).toBe('laranja laranja marrom ouro');
  expect(b(1000)).toBe('marrom preto vermelho ouro');
  expect(b(1e6)).toBe('marrom preto verde ouro');
  expect(b(10, 10)).toBe('marrom preto preto prata');
  expect(b(4.7)).toBe('amarelo violeta ouro ouro');
  expect(b(0.22)).toBe('vermelho vermelho prata ouro');
  expect(b(4700, 1)).toBe('amarelo violeta preto marrom marrom');
  expect(b(49900)).toBe('amarelo branco branco vermelho marrom');
  expect(b(4700, 20)).toBe('amarelo violeta vermelho');
  expect(b(0)).toBe('preto');
  expect(colorBands(12345)).toBeNull();
  expect(colorBands(NaN)).toBeNull();
  // Toda a série E24, em todas as décadas, volta ao mesmo valor.
  const names = ['preto', 'marrom', 'vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'violeta', 'cinza', 'branco'];
  for (const n of [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91]) {
    for (let e = -2; e <= 6; e++) {
      const bands = colorBands(Number(`${n}e${e}`))!;
      const m = bands[2] === 'ouro' ? -1 : bands[2] === 'prata' ? -2 : names.indexOf(bands[2]!);
      expect([names.indexOf(bands[0]!) * 10 + names.indexOf(bands[1]!), m]).toEqual([n, e]);
    }
  }
});

test('a tolerância do cadastro chega às cores', () => {
  const { data } = validateDraft(parseLine('resistor 4k7 1% 10').draft);
  expect(data!.specs.tolerancia).toMatchObject({ base: 1 });
});

test('códigos de SMD e de capacitor', () => {
  expect([4700, 100, 10, 4.7, 0.47, 49900, 49.9, 1e6, 0, 12345].map((r) => smdCode(r))).toEqual(['472', '101', '100', '4R7', 'R47', '4992', '49R9', '105', '0', null]);
  expect([100e-9, 10e-9, 22e-12, 4.7e-12, 1e-6, 470e-12].map(capacitorCode)).toEqual(['104', '103', '22', '4p7', '105', '471']);
});

test('séries E24 e E96: cores e códigos SMD voltam ao mesmo valor', () => {
  const e24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
  const e96 = Array.from({ length: 96 }, (_, i) => Math.round(100 * 10 ** (i / 96)));
  // Amostras da tabela publicada da série E96.
  expect([0, 1, 17, 48, 67, 95].map((i) => e96[i])).toEqual([100, 102, 150, 316, 499, 976]);
  const fromSmd = (s: string) => (s.includes('R') ? Number(s.replace('R', '.')) : Number(`${s.slice(0, -1)}e${s.at(-1)}`));
  for (let e = -1; e <= 5; e++) {
    for (const [series, tolerance] of [[e24, 5], [e96, 1]] as const) {
      for (const n of series) {
        const ohms = Number(`${n}e${e}`);
        const read = readBands(colorBands(ohms, tolerance)!)!;
        expect(read.tolerance).toBe(tolerance);
        expect(read.ohms).toBeCloseTo(ohms, 6);
        expect(fromSmd(smdCode(ohms, tolerance)!)).toBeCloseTo(ohms, 6);
      }
    }
  }
  expect([smdCode(4700, 1), smdCode(4700, 5), smdCode(4.7, 1), smdCode(100, 1)]).toEqual(['4701', '472', '4R70', '1000']);
  expect([49900, 100, 1000, 10, 1e6, 4700].map(eia96)).toEqual(['68C', '01A', '01B', '01X', '01E', null]);
});

test('leitura das faixas em texto', () => {
  const lines = (r: number, t?: number) => explainBands(colorBands(r, t)!, t === undefined).map((x) => `${x.band}: ${x.meaning}`);
  expect(lines(4700)).toEqual(['amarelo: 1º algarismo: 4', 'violeta: 2º algarismo: 7', 'vermelho: multiplicador: × 100', 'ouro: tolerância: ±5% (suposta: não está no cadastro)']);
  expect(lines(49900, 0.5)[3]).toBe('vermelho: multiplicador: × 100');
  expect(lines(49900, 0.5)[4]).toBe('verde: tolerância: ±0,5%');
  expect(lines(4.7, 5)[2]).toBe('ouro: multiplicador: × 0,1');
  expect(lines(4700, 20)).toHaveLength(3);
  expect(readBands(['preto', 'violeta', 'vermelho', 'ouro'])).toBeNull();
  expect(readBands(['ouro', 'violeta', 'vermelho', 'ouro'])).toBeNull();
  expect(readBands(['marrom', 'preto', 'preto', 'branco'])).toBeNull();
});
