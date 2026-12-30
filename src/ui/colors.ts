import type { Component } from '../domain/component';
import type { Band } from '../domain/marks';
import { text } from './drawings';

export const BAND: Record<Band, string> = {
  preto: '#1b1b1b', marrom: '#7a4419', vermelho: '#c8201f', laranja: '#ea7a14', amarelo: '#f2c200', verde: '#2b8a3e',
  azul: '#1f56b5', violeta: '#7b3fa0', cinza: '#7d858c', branco: '#fafafa', ouro: '#c9a227', prata: '#b9bfc4',
};

const LED: [RegExp, string][] = [
  [/vermelh/, '#e23b35'], [/verde/, '#2fa84f'], [/azul/, '#2f6fe0'], [/amarel/, '#f0c419'], [/laranja/, '#f07f1b'], [/rosa/, '#ee6fa6'],
  [/roxo|ultraviol/, '#8a4fd0'], [/quente/, '#ffe2a8'], [/infraverm/, '#54606a'],
];
export const ledColor = (c: Component) => LED.find(([re]) => re.test(text(c, 'cor')))?.[1] ?? '#dfe8ec';

/** Cores padronizadas dos fusíveis automotivos de lâmina. */
const BLADE: Record<number, string> = { 2: '#8d959b', 3: '#7b3fa0', 5: '#c9a27a', 7.5: '#7a4419', 10: '#d22f27', 15: '#3f8fd8', 20: '#f2c200', 25: '#e9eef0', 30: '#2f9a56', 40: '#ea7a14' };
export const bladeColor = (amps: number | undefined) => BLADE[amps ?? 0] ?? '#8d959b';
