export type Unit = 'Ω' | 'F' | 'H' | 'V' | 'A' | 'W' | 'Hz' | '%' | 'Ah' | 'mm';

/** Valor na unidade base. `max` só existe quando foi informada uma faixa, como "3,3-5V". */
export interface Quantity {
  base: number;
  max?: number;
  raw: string;
}

export interface ValueOption {
  base: number;
  label: string;
}

export type ParseResult =
  | { kind: 'ok'; base: number; max?: number; note?: string }
  | { kind: 'ambiguous'; options: ValueOption[] }
  | { kind: 'error' };

const SUFFIX: Record<Unit, RegExp> = {
  Ω: /(ohms?|Ω|r)$/i,
  F: /(farads?|f)$/i,
  H: /(henrys?|h)$/i,
  V: /(volts?|vcc|vdc|vac|vca|v)$/i,
  A: /(amperes?|amps?|a)$/i,
  W: /(watts?|w)$/i,
  Hz: /(hertz|hz)$/i,
  '%': /%$/,
  Ah: /ah$/i,
  mm: /mm$/i,
};

const ALLOWED: Record<Unit, string> = {
  Ω: 'mkg', F: 'pnum', H: 'pnum', V: 'umk', A: 'pnum', W: 'umk', Hz: 'mkg', '%': '', Ah: 'm', mm: '',
};

const round = (n: number) => Number(n.toPrecision(10));

/** Multiplicadores possíveis de um prefixo, do mais provável para o menos provável. */
function multipliers(prefix: string, unit: Unit): number[] {
  if (prefix === '') return [1];
  const p = prefix.toLowerCase();
  if (!ALLOWED[unit].includes(p)) return [];
  switch (p) {
    case 'p': return [1e-12];
    case 'n': return [1e-9];
    case 'u': return [1e-6];
    case 'k': return [1e3];
    case 'g': return [1e9];
    default: break;
  }
  if (unit === 'Hz') return [1e6];
  if (unit === 'Ω') return prefix === 'M' ? [1e6] : [1e6, 1e-3];
  // "10MF" em capacitores antigos quer dizer microfarad.
  if (unit === 'F') return prefix === 'm' ? [1e-3] : [1e-6, 1e-3];
  return [1e-3];
}

/** Aceita vírgula ou ponto decimal. Devolve duas leituras quando "1.000" pode ser mil ou um. */
function readNumber(s: string): number[] {
  if (!/^(\d[\d.,]*|[.,]\d+)$/.test(s)) return [];
  const seps = s.match(/[.,]/g) ?? [];
  if (seps.length === 0) return [Number(s)];
  const kinds = new Set(seps);
  if (kinds.size === 2) {
    const decimal = seps[seps.length - 1]!;
    const [int, frac, ...more] = s.split(decimal);
    if (more.length > 0 || !frac || !/^\d{1,3}([.,]\d{3})+$/.test(int!)) return [];
    return [Number(`${int!.replace(/[.,]/g, '')}.${frac}`)];
  }
  if (seps.length > 1) {
    return /^\d{1,3}([.,]\d{3})+$/.test(s) ? [Number(s.replace(/[.,]/g, ''))] : [];
  }
  const [int, frac] = s.split(/[.,]/) as [string, string];
  if (frac === '') return [];
  const asDecimal = Number(`${int || '0'}.${frac}`);
  return /^[1-9]\d{0,2}$/.test(int) && frac.length === 3 ? [Number(int + frac), asDecimal] : [asDecimal];
}

/** Código de dígitos: "104" vale 10 × 10^4. */
function digitCode(code: string): number {
  const exp = Number(code.slice(-1));
  return Number(code.slice(0, -1)) * 10 ** (exp === 8 ? -2 : exp === 9 ? -1 : exp);
}

function cleanSymbols(s: string): string {
  return s.replace(/[µμ]/g, 'u').replace(/\u2126/g, 'Ω').replace(/−/g, '-').trim();
}

function settle(bases: number[], unit: Unit, note?: string): ParseResult {
  const unique = [...new Set(bases.map(round))];
  if (unique.length === 1) return { kind: 'ok', base: unique[0]!, ...(note ? { note } : {}) };
  return { kind: 'ambiguous', options: unique.map((base) => ({ base, label: formatValue(base, unit) })) };
}

const FAIL: ParseResult = { kind: 'error' };

export function parseValue(input: string, unit: Unit): ParseResult {
  let s = cleanSymbols(input);
  if (s === '' || /\d\s+\d/.test(s)) return FAIL;
  s = s.replace(/\s+/g, '').replace(/^(±|\+\/-)/, '');

  if (unit === 'V' && s.startsWith('-')) {
    const r = parseValue(s.slice(1), unit);
    if (r.kind === 'ok') return { ...r, base: -r.base };
    if (r.kind === 'ambiguous') return settle(r.options.map((o) => -o.base), unit);
    return r;
  }

  const point = unit === 'Ω' ? /^(\d*)r(\d+)$/i : unit === 'V' ? /^(\d+)v(\d+)$/i : null;
  const p = point?.exec(s);
  if (p) return { kind: 'ok', base: round(Number(`${p[1] || '0'}.${p[2]}`)) };

  // Capacitor com letra de tolerância, como "104K" ou "472J".
  const marked = unit === 'F' ? /^(\d{3})(?:[JKZjkz]|M)$/.exec(s) : null;
  if (marked) return { kind: 'ok', base: round(digitCode(marked[1]!) * 1e-12), note: `código ${marked[1]}` };

  const core = s.replace(SUFFIX[unit], '');
  const hasUnit = core !== s;

  const fraction = /^(\d+)\/([1-9]\d*)$/.exec(core);
  if (fraction) return { kind: 'ok', base: round(Number(fraction[1]) / Number(fraction[2])) };

  // No máximo duas casas: "1N4733A" é uma referência, não 1,4733 nA.
  const infix = /^(\d+)([a-z])(\d{1,2})$/i.exec(core);
  if (infix) {
    const mult = multipliers(infix[2]!, unit);
    return mult.length ? settle(mult.map((m) => m * Number(`${infix[1]}.${infix[3]}`)), unit) : FAIL;
  }

  const plain = /^([\d.,]+)([a-z]?)$/i.exec(core);
  if (!plain) return FAIL;
  let numbers = readNumber(plain[1]!);
  const prefix = plain[2]!;
  const mult = multipliers(prefix, unit);
  if (!numbers.length || !mult.length) return FAIL;
  // "32.768kHz" é sempre decimal.
  if (unit === 'Hz' && prefix) numbers = numbers.slice(-1);

  if (prefix === '' && !hasUnit) {
    const isCode = /^[1-9]\d[1-9]$/.test(core);
    const scaled = (...factors: number[]) => factors.flatMap((f) => numbers.map((n) => n * f));
    if (unit === 'F') {
      if (isCode) return { kind: 'ok', base: round(digitCode(core) * 1e-12), note: `código ${core}` };
      const code = /^[1-9]\d0$/.test(core) ? [digitCode(core) * 1e-12] : [];
      return settle([...scaled(1e-6, 1e-12), ...code], unit);
    }
    if (unit === 'H') return settle([...scaled(1e-6, 1e-3), ...(isCode ? [digitCode(core) * 1e-6] : [])], unit);
    if (unit === 'Hz' && numbers[0]! < 1000) return settle(scaled(1e6, 1e3, 1), unit);
    if ((unit === 'A' || unit === 'Ah') && numbers[0]! >= 100) return settle(scaled(1e-3, 1), unit);
    if (unit === 'Ω' && /^[1-9]\d{1,2}[1-9]$/.test(core)) return settle([Number(core), digitCode(core)], unit);
  }
  return settle(numbers.flatMap((n) => mult.map((m) => n * m)), unit);
}

/** Como `parseValue`, mas aceita faixas quando o campo permite. */
export function parseField(input: string, unit: Unit, range = false): ParseResult {
  const single = parseValue(input, unit);
  if (single.kind !== 'error' || !range) return single;
  const m = /^(.+?)\s*(?:-|–|~|\.\.|\sa\s|\saté\s)\s*(.+)$/i.exec(cleanSymbols(input));
  if (!m) return single;
  const low = parseValue(m[1]!, unit);
  const high = parseValue(m[2]!, unit);
  if (low.kind !== 'ok' || high.kind !== 'ok' || low.base >= high.base) return single;
  return { kind: 'ok', base: low.base, max: high.base };
}

/** Todas as leituras possíveis; usada pela busca. */
export function candidates(input: string, unit: Unit): number[] {
  const r = parseValue(input, unit);
  return r.kind === 'ok' ? [r.base] : r.kind === 'ambiguous' ? r.options.map((o) => o.base) : [];
}

export function hasExplicitUnit(input: string, unit: Unit): boolean {
  const s = cleanSymbols(input);
  return SUFFIX[unit].test(s) || (unit === 'Ω' && /^\d*r\d+$/i.test(s)) || (unit === 'V' && /^\d+v\d+$/i.test(s));
}

const SCALES: Record<Unit, [limit: number, factor: number, symbol: string][]> = {
  Ω: [[1e3, 1, 'Ω'], [1e6, 1e3, 'kΩ'], [1e9, 1e6, 'MΩ'], [Infinity, 1e9, 'GΩ']],
  F: [[1e-9, 1e-12, 'pF'], [1e-6, 1e-9, 'nF'], [0.1, 1e-6, 'µF'], [Infinity, 1, 'F']],
  H: [[1e-6, 1e-9, 'nH'], [1e-3, 1e-6, 'µH'], [1, 1e-3, 'mH'], [Infinity, 1, 'H']],
  V: [[0.1, 1e-3, 'mV'], [1e4, 1, 'V'], [Infinity, 1e3, 'kV']],
  A: [[1e-3, 1e-6, 'µA'], [1, 1e-3, 'mA'], [Infinity, 1, 'A']],
  W: [[0.01, 1e-3, 'mW'], [1e4, 1, 'W'], [Infinity, 1e3, 'kW']],
  Hz: [[1e3, 1, 'Hz'], [1e6, 1e3, 'kHz'], [1e9, 1e6, 'MHz'], [Infinity, 1e9, 'GHz']],
  '%': [[Infinity, 1, '%']],
  Ah: [[10, 1e-3, 'mAh'], [Infinity, 1, 'Ah']],
  mm: [[Infinity, 1, 'mm']],
};

export function formatValue(base: number, unit: Unit): string {
  const abs = Math.abs(base);
  const [, factor, symbol] = base === 0 ? ([0, 1, unit] as const) : SCALES[unit].find(([limit]) => abs < limit)!;
  const n = Number((base / factor).toPrecision(9)).toString().replace('.', ',');
  return symbol === '%' ? `${n}%` : `${n} ${symbol}`;
}

export function formatQuantity(q: { base: number; max?: number }, unit: Unit): string {
  return q.max === undefined ? formatValue(q.base, unit) : `${formatValue(q.base, unit)} a ${formatValue(q.max, unit)}`;
}

/** Texto que, lido de novo por `parseField`, dá sempre o mesmo valor, sem ambiguidade. */
export function canonicalText(q: { base: number; max?: number }, unit: Unit): string {
  return formatQuantity(q, unit).replace(/,(\d{3})(?!\d)/g, ',$10');
}

export function sameValue(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-6 * Math.max(Math.abs(a), Math.abs(b));
}
