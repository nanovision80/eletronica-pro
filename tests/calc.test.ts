import { expect, test } from 'vitest';
import { E12, ledResistor, nextStandard, ohm } from '../src/domain/calc';

test('lei de Ohm: qualquer par leva ao mesmo resultado', () => {
  const all = { V: 12, I: 0.02, R: 600, P: 0.24 };
  const keys = ['V', 'I', 'R', 'P'] as const;
  for (const a of keys) for (const b of keys) {
    if (a >= b) continue;
    const r = ohm({ [a]: all[a], [b]: all[b] })!;
    for (const k of keys) expect(r[k], `${a}${b} → ${k}`).toBeCloseTo(all[k], 9);
  }
  expect(ohm({ V: 5 })).toBeNull();
  expect(ohm({ V: 5, R: 0 })).toBeNull();
  expect(ohm({ V: 5, R: 1, I: 5 })).toBeNull();
});

test('valor comercial seguinte', () => {
  expect(E12).toEqual([10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82]);
  expect([150, 151, 82, 83, 0.83, 9.9, 4700, 99000].map((r) => nextStandard(r))).toEqual([150, 180, 82, 100, 1, 10, 4700, 100000]);
});

test('resistor do LED', () => {
  const r = ledResistor(5, 2, 0.02, 1)!;
  expect(r.exact).toBeCloseTo(150, 9);
  expect(r).toMatchObject({ resistor: 150, rating: '1/8 W' });
  const many = ledResistor(12, 3.1, 0.02, 3)!;
  expect(many.exact).toBeCloseTo(135, 6);
  expect(many.resistor).toBe(150);
  expect(many.current).toBeCloseTo(0.018, 9);
  expect(ledResistor(24, 2, 0.02, 1)!.rating).toBe('1 W');
  expect(ledResistor(127, 2, 0.1, 1)!.rating).toBeNull();
  expect(ledResistor(3, 3.1, 0.02, 1)).toBeNull();
  expect(ledResistor(9, 3.1, 0.02, 3)).toBeNull();
});
