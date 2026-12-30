/** Contas das calculadoras. Tudo em unidades básicas: V, A, Ω, W. */
export type OhmKey = 'V' | 'I' | 'R' | 'P';

/** Lei de Ohm: com duas grandezas positivas, calcula as outras duas. */
export function ohm(known: Partial<Record<OhmKey, number>>): Record<OhmKey, number> | null {
  const { V, I, R, P } = known;
  const given = [V, I, R, P].filter((x) => x !== undefined);
  if (given.length !== 2 || given.some((x) => !(x > 0) || !Number.isFinite(x))) return null;
  const v = V ?? (I !== undefined ? (R !== undefined ? I * R : P! / I) : Math.sqrt(P! * R!));
  const i = I ?? (R !== undefined ? v / R : P! / v);
  return { V: v, I: i, R: R ?? v / i, P: P ?? v * i };
}

export const E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
export const E12 = E24.filter((_, i) => i % 2 === 0);

/** Menor valor comercial maior ou igual ao pedido. */
export function nextStandard(ohms: number, series = E12): number {
  const exp = Math.floor(Math.log10(ohms) + 1e-9) - 1;
  const hit = series.find((n) => Number(`${n}e${exp}`) >= ohms * (1 - 1e-9));
  return hit ? Number(`${hit}e${exp}`) : Number(`10e${exp + 1}`);
}

/** Queda típica por cor, a 20 mA. O valor exato vem do datasheet. */
export const LED_COLORS: [color: string, forward: number][] = [
  ['vermelho', 2], ['amarelo', 2.1], ['laranja', 2.1], ['verde', 3], ['azul', 3.1], ['branco', 3.1], ['rosa', 3.1], ['roxo', 3.2], ['infravermelho', 1.3],
];

const RATINGS: [watts: number, text: string][] = [[0.125, '1/8 W'], [0.25, '1/4 W'], [0.5, '1/2 W'], [1, '1 W'], [2, '2 W'], [5, '5 W']];

export interface LedResult {
  exact: number;
  resistor: number;
  current: number;
  power: number;
  /** Potência comercial com folga de duas vezes; nula se passar de 5 W. */
  rating: string | null;
}

/** Resistor para `count` LEDs em série. Nulo quando a fonte não vence a queda dos LEDs. */
export function ledResistor(supply: number, forward: number, current: number, count: number): LedResult | null {
  const drop = supply - forward * count;
  if (!(drop > 0) || !(current > 0) || !(forward > 0) || !(count >= 1)) return null;
  const exact = drop / current;
  const resistor = nextStandard(exact);
  const real = drop / resistor;
  const power = drop * real;
  return { exact, resistor, current: real, power, rating: RATINGS.find(([w]) => w >= power * 2 * (1 - 1e-9))?.[1] ?? null };
}
