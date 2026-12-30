import type { Component } from '../domain/component';
import { capacitorCode, eia96, explainBands, type BandInfo } from '../domain/marks';
import { formatValue } from '../domain/units';
import { drawingFor } from './drawings';
import { CHIP, type Form } from './form';

export interface Marking {
  bands?: BandInfo[];
  lines: string[];
}

const base = (c: Component, key: string) => {
  const v = c.specs[key];
  return typeof v === 'object' ? v.base : undefined;
};
const ORDER = 'A ordem dos terminais varia entre modelos e fabricantes: confira no datasheet.';

/** Como reconhecer a peça na bancada: cores, códigos e polaridade, em texto. */
export function markingOf(c: Component, f: Form): Marking {
  if (drawingFor(c)) return { lines: [] };
  switch (f.kind) {
    case 'axial': {
      if (!f.bands) return { lines: [base(c, 'resistencia') === undefined ? 'Cadastre a resistência para ver o código de cores.' : 'Este valor não tem código de cores padronizado.'] };
      return {
        bands: explainBands(f.bands, base(c, 'tolerancia') === undefined),
        lines: f.bands.length > 3 ? ['Leia a partir da ponta em que as faixas estão mais juntas; a da tolerância fica afastada.'] : [],
      };
    }
    case 'chip': {
      const size = c.package && /^\d{4}$/.test(c.package) ? c.package : '';
      const mm = CHIP[size]?.slice(0, 2).map((n) => n.toLocaleString('pt-BR')).join(' × ');
      const body = mm ? [`Corpo ${size}: ${mm} mm.`] : [];
      if (f.body === 'led') return { lines: ['A marca do catodo (−) varia entre fabricantes: teste com o multímetro na função diodo.', ...body] };
      if (f.body === 'tantalum') return { lines: ['A faixa marca o **positivo**, ao contrário do eletrolítico.'] };
      if (f.body !== 'resistor') return { lines: ['Costuma vir sem marcação. Fora da embalagem, só medindo.', ...body] };
      const ohms = base(c, 'resistencia');
      if (ohms === undefined) return { lines: ['Cadastre a resistência para ver o código impresso.'] };
      const value = formatValue(ohms, 'Ω');
      const lines = [f.mark ? `Código no corpo: **${f.mark}** (${value}).` : 'Pequeno demais para trazer código. Fora da fita, só medindo.'];
      const short = (base(c, 'tolerancia') ?? 5) <= 1 && size === '0603' ? eia96(ohms) : null;
      if (short) lines.push(`Nos 0603 de 1% também é comum o código EIA-96: **${short}**.`);
      return { lines: [...lines, ...body] };
    }
    case 'cement': return { lines: ['Valor e potência vêm escritos no corpo.'] };
    case 'bladeFuse': return { lines: ['A cor segue a corrente, em um padrão comum aos fusíveis automotivos.'] };
    case 'can': return { lines: [f.smd ? 'A marca preta no topo indica o **negativo**; os cantos cortados da base, o positivo.' : 'A faixa clara marca o **negativo**. Na peça nova, a perna mais curta também.'] };
    case 'disc': case 'drop': case 'film': {
      const lines: string[] = [];
      const farads = c.type === 'capacitor' ? base(c, 'capacitancia') : undefined;
      const code = farads === undefined ? null : capacitorCode(farads);
      if (f.kind === 'drop') lines.push('O sinal + e a perna mais longa marcam o **positivo**.');
      else if (code && farads !== undefined) lines.push(/^\d{3}$/.test(code) ? `Código no corpo: **${code}** = ${code.slice(0, 2)} × 10${'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(code[2])]} pF = ${formatValue(farads, 'F')}.` : `Código no corpo: **${code}**, em picofarads.`);
      if (c.type === 'capacitor' && f.kind !== 'drop') lines.push('Não tem polaridade.');
      return { lines };
    }
    case 'coil': return { lines: f.mark ? [`Código no corpo: **${f.mark}**, em microhenrys.`] : [] };
    case 'diode': case 'diodeSmd': return { lines: ['A faixa marca o **catodo** (−).'] };
    case 'led': return { lines: c.type === 'diodo' ? ['A perna longa é o anodo; o lado chanfrado, o catodo. Trabalha com polarização reversa.'] : f.rgb ? ['Com quatro pernas, a mais longa é a comum; ela pode ser anodo ou catodo, conforme o modelo.'] : ['A perna longa é o **anodo** (+). O lado chanfrado do corpo é o **catodo** (−).'] };
    case 'bridge': return { lines: ['Os terminais + e − são a saída; os marcados com ~ recebem a corrente alternada.'] };
    case 'to92': case 'power': case 'sot': return { lines: [ORDER] };
    case 'ic': return { lines: f.style === 'sip' ? ['O pino 1 fica do lado marcado.'] : ['O pino 1 fica junto ao chanfro ou ao ponto. Visto de cima, conte no **sentido anti-horário**.'] };
    case 'tact': return { lines: ['No modelo de quatro pinos, eles já vêm ligados dois a dois por dentro. Descubra os pares com o multímetro.'] };
    case 'toggle': return { lines: ['Com três terminais, o comum costuma ser o do meio.'] };
    case 'crystal': return { lines: f.mark ? [f.tube ? 'O cilindro costuma vir sem marcação legível.' : `Frequência gravada na lata, em MHz: **${f.mark}**.`] : [] };
    case 'trimmer': case 'multiturn': return { lines: f.mark ? [`Código no corpo: **${f.mark}** = ${formatValue(base(c, 'resistencia')!, 'Ω')}.`] : [] };
    case 'relay': return { lines: ['A posição dos terminais varia: confira no datasheet ou no desenho impresso.'] };
    default: return { lines: [] };
  }
}
