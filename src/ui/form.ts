import { mounting } from '../domain/catalog';
import type { Component } from '../domain/component';
import { capacitorCode, colorBands, smdCode, type Band } from '../domain/marks';
import { formatValue } from '../domain/units';
import { bladeColor, ledColor } from './colors';
import { text } from './drawings';

/** Formato físico da peça, deduzido do cadastro. O desenho, o modelo 3D e o texto das marcações partem daqui. */
export type Form =
  | { kind: 'axial'; bands: Band[] | null; watts: number }
  | { kind: 'cement'; mark: string }
  | { kind: 'chip'; size: string; body: 'resistor' | 'ceramic' | 'tantalum' | 'ferrite' | 'led'; mark: string; color: string }
  | { kind: 'can'; mark: string; cv: number; smd: boolean }
  | { kind: 'disc' | 'drop'; color: string; mark: string; dark: string }
  | { kind: 'film' | 'to92' | 'relay' | 'trimmer' | 'multiturn'; mark: string }
  | { kind: 'coil'; smd: boolean; mark: string }
  | { kind: 'diode'; glass: boolean; mark: string; big: boolean }
  | { kind: 'diodeSmd' | 'bridge'; mark: string }
  | { kind: 'led'; color: string; rgb: boolean; mm: number; clear: boolean }
  | { kind: 'power'; mark: string; body: 'to220' | 'to126' | 'to247' }
  | { kind: 'sot'; mark: string; body: 'sot23' | 'sot223' | 'dpak' | 'd2pak'; pins: number }
  | { kind: 'ic'; mark: string; pins: number; style: 'dip' | 'gull' | 'quad' | 'flat' | 'sip'; pitch: number }
  | { kind: 'crystal'; tube: boolean; smd: boolean; mark: string }
  | { kind: 'header'; female: boolean; rows: number; cols: number; pitch: number }
  | { kind: 'terminal'; ways: number; pitch: number }
  | { kind: 'bladeFuse'; color: string; mark: string }
  | { kind: 'tact' | 'push' | 'toggle' | 'rocker' | 'dipSwitch' | 'limit' | 'knob' | 'encoder' | 'fader' | 'glassFuse' | 'jack' | 'jackP2' | 'usb' }
  | { kind: 'segments' | 'matrix' | 'board' | 'stepper' | 'fan' | 'pump' | 'solenoid' | 'battery' | 'adapter' | 'bag' };

/** Medidas nominais do corpo SMD, em milímetros. */
export const CHIP: Record<string, [length: number, width: number, height: number]> = {
  '0201': [0.6, 0.3, 0.23], '0402': [1, 0.5, 0.35], '0603': [1.6, 0.8, 0.45], '0805': [2, 1.25, 0.5], '1206': [3.2, 1.6, 0.55], '1210': [3.2, 2.5, 0.55],
  '1411': [3.5, 2.8, 1.9], '1812': [4.5, 3.2, 0.6], '2010': [5, 2.5, 0.6], '2512': [6.3, 3.2, 0.6], '3528': [3.5, 2.8, 1.9], '5050': [5, 5, 1.6], '5730': [5.7, 3, 0.8],
};

const FLAT = new Set(['segments', 'matrix', 'board', 'stepper', 'fan', 'pump', 'solenoid', 'battery', 'adapter', 'bag']);
/** Peças avulsas têm modelo 3D; placas, motores e fontes ficam só com o desenho. */
export const hasModel = (f: Form) => !FLAT.has(f.kind);

const base = (c: Component, key: string) => {
  const v = c.specs[key];
  return typeof v === 'object' ? v.base : undefined;
};
const compact = (v: number | undefined, unit: 'F' | 'V' | 'A') => (v === undefined ? '' : formatValue(v, unit).replace(' ', ''));

function ic(c: Component): Form {
  const p = c.package;
  const n = Number(/-?(\d+)[a-z]?$/i.exec(p)?.[1] ?? 8);
  const pins = n >= 3 && n <= 400 ? n : 8;
  if (/qfn|dfn|bga/i.test(p)) return { kind: 'ic', mark: c.reference, pins, style: 'flat', pitch: 0.5 };
  if (/qfp|plcc/i.test(p)) return { kind: 'ic', mark: c.reference, pins, style: 'quad', pitch: /plcc/i.test(p) ? 1.27 : pins <= 44 ? 0.8 : 0.5 };
  if (/ssop|msop/i.test(p)) return { kind: 'ic', mark: c.reference, pins, style: 'gull', pitch: 0.65 };
  if (/^so/i.test(p) || /^smd$/i.test(p)) return { kind: 'ic', mark: c.reference, pins, style: 'gull', pitch: 1.27 };
  if (/^(sip|zip)/i.test(p)) return { kind: 'ic', mark: c.reference, pins, style: 'sip', pitch: 2.54 };
  return { kind: 'ic', mark: c.reference, pins, style: 'dip', pitch: 2.54 };
}

const sot = (c: Component): Form => ({
  kind: 'sot', mark: c.reference, pins: Number(/^sot-?23-(\d)/i.exec(c.package)?.[1] ?? 3),
  body: /252/.test(c.package) ? 'dpak' : /263/.test(c.package) ? 'd2pak' : /223|89/.test(c.package) ? 'sot223' : 'sot23',
});
const power = (c: Component): Form => ({ kind: 'power', mark: c.reference, body: /126/.test(c.package) ? 'to126' : /247|to-?3/i.test(c.package) ? 'to247' : 'to220' });
const isPower = (c: Component) => /to-?(220|247|126|3)/i.test(c.package);

export function formOf(c: Component): Form {
  const smd = mounting(c.package) === 'smd';
  const kind = text(c, 'subtipo');
  const ref = c.reference;
  const size = /^\d{4}$/.test(c.package) ? c.package : '0805';
  const ohms = base(c, 'resistencia');
  switch (c.type) {
    case 'resistor': {
      const watts = base(c, 'potencia') ?? 0.25;
      if (smd) return { kind: 'chip', size, body: 'resistor', color: '#25292d', mark: /^0(201|402)$/.test(size) || ohms === undefined ? '' : smdCode(ohms, base(c, 'tolerancia')) ?? '' };
      if (watts >= 5) return { kind: 'cement', mark: `${watts}W ${ohms === undefined ? '' : formatValue(ohms, 'Ω').replace(' ', '')}`.trim() };
      return { kind: 'axial', bands: ohms === undefined ? null : colorBands(ohms, base(c, 'tolerancia')), watts };
    }
    case 'potenciometro': {
      const mark = ohms === undefined ? '' : smdCode(ohms) ?? '';
      if (/multivoltas/.test(kind)) return { kind: 'multiturn', mark };
      if (/deslizante/.test(kind)) return { kind: 'fader' };
      return /trimpot/.test(kind) ? { kind: 'trimmer', mark } : { kind: 'knob' };
    }
    case 'capacitor': {
      const f = base(c, 'capacitancia');
      const volts = base(c, 'tensao');
      const of = text(c, 'dieletrico') || (f !== undefined && f >= 0.99e-6 && !smd ? 'eletrolitico' : 'ceramico');
      if (/eletrolitico|supercapacitor/.test(of)) return { kind: 'can', mark: [compact(f, 'F'), compact(volts, 'V')].filter(Boolean).join(' '), cv: (f ?? 1e-5) * 1e6 * (volts ?? 25), smd };
      if (smd) return of === 'tantalo'
        ? { kind: 'chip', size: '1411', body: 'tantalum', color: '#d9a531', mark: f === undefined ? '' : capacitorCode(f) ?? '' }
        : { kind: 'chip', size, body: 'ceramic', color: '#b08d63', mark: '' };
      const code = f === undefined ? '' : capacitorCode(f) ?? '';
      if (of === 'tantalo') return { kind: 'drop', color: '#e0b02c', mark: compact(f, 'F'), dark: '#4b2608' };
      return /ceramico/.test(of) ? { kind: 'disc', color: '#d2812f', mark: code, dark: '#4b2608' } : { kind: 'film', mark: code };
    }
    case 'indutor': {
      const h = base(c, 'indutancia');
      if (/^\d{4}$/.test(c.package) && c.package <= '1812') return { kind: 'chip', size, body: 'ferrite', color: '#3b4248', mark: '' };
      return { kind: 'coil', smd, mark: h === undefined ? '' : smdCode(h * 1e6) ?? '' };
    }
    case 'diodo':
      if (kind === 'fotodiodo') return { kind: 'led', color: '#8fa7b3', rgb: false, mm: 5, clear: true };
      if (/ponte/.test(kind)) return { kind: 'bridge', mark: ref };
      if (isPower(c)) return power(c);
      if (/sot/i.test(c.package)) return sot(c);
      if (smd) return { kind: 'diodeSmd', mark: ref.slice(0, 6) };
      return { kind: 'diode', mark: ref, big: /do-?201/i.test(c.package) || /^1N54/i.test(ref), glass: !/do-?(41|201|15)/i.test(c.package) && (/sinal/.test(kind) || /do-?35/i.test(c.package) || /^1N(4148|914)/i.test(ref) || (/zener/.test(kind) && !/^1N47/i.test(ref))) };
    case 'led':
      return smd ? { kind: 'chip', size: /^\d{4}$/.test(c.package) ? c.package : '1206', body: 'led', color: ledColor(c), mark: '' }
        : { kind: 'led', color: ledColor(c), rgb: /rgb|bicolor/.test(`${kind} ${text(c, 'cor')}`), clear: false, mm: Math.min(10, Math.max(2, Number(/^(\d+)/.exec(text(c, 'tamanho'))?.[1] ?? 5))) };
    case 'transistor':
      if (smd) return sot(c);
      if (isPower(c) || (!/to-?92/i.test(c.package) && (/mosfet|igbt|darlington/.test(kind) || /^(irf|irl|tip|fqp)/i.test(ref)))) return power(c);
      return { kind: 'to92', mark: ref };
    case 'regulador':
      if (smd) return c.package && !/^(sot|to|smd)/i.test(c.package) ? ic(c) : sot({ ...c, package: /^smd$/i.test(c.package) ? 'SOT-223' : c.package });
      return /to-?92/i.test(c.package) ? { kind: 'to92', mark: ref } : power(c);
    case 'ci':
      if (/to-?92/i.test(c.package)) return { kind: 'to92', mark: ref };
      if (isPower(c)) return power(c);
      return /^(sot|to)/i.test(c.package) ? sot(c) : ic(c);
    case 'chave':
      if (/alavanca/.test(kind)) return { kind: 'toggle' };
      if (/gangorra/.test(kind)) return { kind: 'rocker' };
      if (/dip/.test(kind)) return { kind: 'dipSwitch' };
      if (/fim de curso/.test(kind)) return { kind: 'limit' };
      if (/rotativa|encoder/.test(kind)) return { kind: 'encoder' };
      return { kind: /push/.test(kind) ? 'push' : 'tact' };
    case 'rele': return { kind: 'relay', mark: ref || compact(base(c, 'tensaoBobina'), 'V') };
    case 'cristal': {
      const hz = base(c, 'frequencia');
      return { kind: 'crystal', tube: hz !== undefined && hz < 1e6 && !smd, smd, mark: hz === undefined ? '' : (hz / 1e6).toFixed(3) };
    }
    case 'conector': {
      const [, a = '', b = ''] = /^(\d+)(?:x(\d+))?/.exec(text(c, 'vias') || (/^\d+x\d+$/i.test(ref) ? ref.toLowerCase() : '')) ?? [];
      const pitch = base(c, 'passo');
      if (/borne/.test(kind)) return { kind: 'terminal', ways: Math.min(12, Number(a) || 2), pitch: pitch ?? 5.08 };
      if (/usb/.test(kind)) return { kind: 'usb' };
      if (/jack/.test(kind)) return { kind: /p2/.test(kind) ? 'jackP2' : 'jack' };
      const rows = b ? Math.min(Number(a), Number(b), 4) || 1 : /soquete/.test(kind) ? 2 : 1;
      const cols = b ? Math.max(Number(a), Number(b)) : Math.ceil((Number(a) || (rows === 2 ? 8 : 6)) / rows);
      return { kind: 'header', female: /femea|soquete|dupont/.test(kind), rows, cols: Math.min(40, cols || 6), pitch: pitch && pitch >= 1 ? pitch : 2.54 };
    }
    case 'display': return { kind: /matriz/.test(kind) ? 'matrix' : /segmentos/.test(kind) ? 'segments' : 'board' };
    case 'modulo': return { kind: 'board' };
    case 'motor': return { kind: /passo/.test(kind) ? 'stepper' : /ventoinha/.test(kind) ? 'fan' : /bomba/.test(kind) ? 'pump' : 'solenoid' };
    case 'fonte': return { kind: kind === 'pilha' ? 'battery' : 'adapter' };
    case 'fusivel':
      if (/varistor/.test(kind)) return { kind: 'disc', color: '#2f64b8', mark: ref, dark: '#ffffff' };
      if (/rearmavel/.test(kind)) return { kind: 'disc', color: '#e0b02c', mark: ref, dark: '#4b2608' };
      return /lamina/.test(kind) ? { kind: 'bladeFuse', color: bladeColor(base(c, 'corrente')), mark: base(c, 'corrente') === undefined ? '' : String(base(c, 'corrente')).replace('.', ',') } : { kind: 'glassFuse' };
    default: return { kind: 'bag' };
  }
}
