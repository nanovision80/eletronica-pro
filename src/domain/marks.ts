/** Marcações impressas nas peças: cores do resistor e códigos numéricos. */
export const BAND_NAMES = ['preto', 'marrom', 'vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'violeta', 'cinza', 'branco', 'ouro', 'prata'] as const;
export type Band = (typeof BAND_NAMES)[number];

const TOLERANCE: [number, Band][] = [[0.05, 'cinza'], [0.1, 'violeta'], [0.25, 'azul'], [0.5, 'verde'], [1, 'marrom'], [2, 'vermelho'], [5, 'ouro'], [10, 'prata']];

/** Escreve `value` como inteiro de `digits` algarismos vezes 10^exp; nulo se não couber sem arredondar. */
function split(value: number, digits: number): { n: number; exp: number } | null {
  if (!(value > 0) || !Number.isFinite(value)) return null;
  const exp = Math.floor(Math.log10(value) + 1e-9) - digits + 1;
  const n = Math.round(value / 10 ** exp);
  return n < 10 ** digits && Math.abs(n * 10 ** exp - value) <= value * 1e-6 ? { n, exp } : null;
}

/**
 * Faixas de cor de um resistor PTH. Sem tolerância informada, supõe a mais comum:
 * 5% com dois algarismos e 1% com três. Nulo quando o valor não tem código.
 */
export function colorBands(ohms: number, tolerance?: number): Band[] | null {
  if (ohms === 0) return ['preto'];
  const two = split(ohms, 2);
  const five = !two || (tolerance !== undefined && tolerance <= 2);
  const parts = five ? split(ohms, 3) : two;
  if (!parts || parts.exp < -2 || parts.exp > 9) return null;
  const last = tolerance === undefined ? (five ? 'marrom' : 'ouro') : TOLERANCE.find(([t]) => t === tolerance)?.[1];
  const multiplier = parts.exp === -1 ? 'ouro' : parts.exp === -2 ? 'prata' : BAND_NAMES[parts.exp]!;
  return [...String(parts.n).split('').map((d) => BAND_NAMES[Number(d)]!), multiplier, ...(last ? [last] : [])];
}

const VALUE_OF = new Map<Band, number>([...BAND_NAMES.slice(0, 10).map((b, i): [Band, number] => [b, i]), ['ouro', -1], ['prata', -2]]);

/** Valor de 4 ou 5 faixas; nulo se alguma cor não couber na posição. */
export function readBands(bands: readonly Band[]): { ohms: number; tolerance: number } | null {
  const digits = bands.slice(0, -2).map((b) => VALUE_OF.get(b)!);
  const tolerance = TOLERANCE.find(([, b]) => b === bands.at(-1))?.[0];
  if (digits.length < 2 || digits.length > 3 || digits.some((d) => d < 0) || !digits[0] || tolerance === undefined) return null;
  return { ohms: Number(`${digits.join('')}e${VALUE_OF.get(bands.at(-2)!)}`), tolerance };
}

export interface BandInfo {
  band: Band;
  meaning: string;
}

/** O que cada faixa quer dizer, em texto. */
export function explainBands(bands: readonly Band[], assumedTolerance: boolean): BandInfo[] {
  if (bands.length === 1) return [{ band: bands[0]!, meaning: 'faixa única: 0 Ω, usado como ponte' }];
  // Tolerância sem cor (20%): só três faixas.
  const digits = bands.length === 3 ? 2 : bands.length - 2;
  return bands.map((band, i) => {
    const v = VALUE_OF.get(band)!;
    if (i < digits) return { band, meaning: `${i + 1}º algarismo: ${v}` };
    if (i === digits) return { band, meaning: `multiplicador: × ${v < 0 ? (v === -1 ? '0,1' : '0,01') : (10 ** v).toLocaleString('pt-BR')}` };
    const t = TOLERANCE.find(([, b]) => b === band)![0].toLocaleString('pt-BR');
    return { band, meaning: `tolerância: ±${t}%${assumedTolerance ? ' (suposta: não está no cadastro)' : ''}` };
  });
}

/** Código de um resistor SMD: 472 ou 4R7; com tolerância de até 2%, quatro caracteres: 4701. */
export function smdCode(ohms: number, tolerance?: number): string | null {
  if (ohms === 0) return '0';
  const precise = tolerance !== undefined && tolerance <= 2;
  const parts = (precise ? null : split(ohms, 2)) ?? split(ohms, 3);
  if (!parts || parts.exp > 9) return null;
  if (parts.exp >= 0) return `${parts.n}${parts.exp}`;
  const s = String(parts.n);
  const at = s.length + parts.exp;
  return at < 0 ? null : `${s.slice(0, at)}R${s.slice(at)}`;
}

/** Código EIA-96 (duas casas e uma letra), comum em resistores 0603 de 1%: 68C é 49,9 kΩ. */
export function eia96(ohms: number): string | null {
  const parts = split(ohms, 3);
  const letter = parts && 'YXABCDEF'[parts.exp + 2];
  if (!parts || !letter) return null;
  const i = Array.from({ length: 96 }, (_, k) => Math.round(100 * 10 ** (k / 96))).indexOf(parts.n);
  return i < 0 ? null : `${String(i + 1).padStart(2, '0')}${letter}`;
}

/** Código de um capacitor cerâmico, em picofarads: 104 é 100 nF. */
export function capacitorCode(farads: number): string | null {
  const pf = farads * 1e12;
  const parts = split(pf, 2);
  if (!parts || parts.exp > 9) return null;
  return parts.exp >= 1 ? `${parts.n}${parts.exp}` : String(Number(pf.toPrecision(2))).replace('.', 'p');
}
