import { normalize } from './text';
import type { Unit } from './units';

export interface FieldDef {
  key: string;
  label: string;
  unit?: Unit;
  /** Aceita faixa, como "3,3-5V". */
  range?: boolean;
  /** Formato que identifica o campo no cadastro em lote. */
  pattern?: RegExp;
}

const defs: FieldDef[] = [
  { key: 'resistencia', label: 'Resistência', unit: 'Ω' },
  { key: 'capacitancia', label: 'Capacitância', unit: 'F' },
  { key: 'indutancia', label: 'Indutância', unit: 'H' },
  { key: 'frequencia', label: 'Frequência', unit: 'Hz' },
  { key: 'cor', label: 'Cor' },
  { key: 'subtipo', label: 'Subtipo' },
  { key: 'funcao', label: 'Função' },
  { key: 'grandeza', label: 'Grandeza' },
  { key: 'tamanho', label: 'Tamanho', pattern: /^\d+([.,]\d+)?mm$/i },
  { key: 'tensao', label: 'Tensão', unit: 'V', range: true },
  { key: 'tensaoDireta', label: 'Tensão direta', unit: 'V', range: true },
  { key: 'tensaoAlimentacao', label: 'Tensão de alimentação', unit: 'V', range: true },
  { key: 'tensaoSaida', label: 'Tensão de saída', unit: 'V', range: true },
  { key: 'tensaoBobina', label: 'Tensão da bobina', unit: 'V' },
  { key: 'corrente', label: 'Corrente', unit: 'A' },
  { key: 'capacidade', label: 'Capacidade', unit: 'Ah' },
  { key: 'potencia', label: 'Potência', unit: 'W' },
  { key: 'tolerancia', label: 'Tolerância', unit: '%' },
  { key: 'dieletrico', label: 'Dielétrico' },
  { key: 'curva', label: 'Curva' },
  { key: 'contatos', label: 'Contatos', pattern: /^(\d?[sd34]p[sd]t|\d+(na|nf))$/i },
  { key: 'polos', label: 'Polos e posições', pattern: /^(\d?[sd34]p\d*[sd]?t|\d+p\d+t)$/i },
  { key: 'vias', label: 'Vias', pattern: /^\d+(x\d+)?\s?(vias?|pinos?)$/i },
  { key: 'passo', label: 'Passo', unit: 'mm' },
  { key: 'interface', label: 'Interface', pattern: /^(i2c|spi|uart|1-wire|onewire|analogica|digital|usb|paralela)$/i },
  { key: 'resolucao', label: 'Resolução', pattern: /^\d+x\d+$/i },
];

export const FIELDS: Record<string, FieldDef> = Object.fromEntries(defs.map((d) => [d.key, d]));
export const FIELD_ORDER = defs.map((d) => d.key);

export interface Option {
  value: string;
  aliases?: string[];
}

export interface TypeField extends FieldDef {
  options: Option[];
}

export type ComponentType =
  | 'resistor' | 'potenciometro' | 'capacitor' | 'indutor' | 'diodo' | 'led' | 'transistor' | 'ci' | 'regulador'
  | 'chave' | 'rele' | 'cristal' | 'conector' | 'sensor' | 'display' | 'modulo' | 'motor' | 'fonte' | 'fusivel' | 'outro';

export interface TypeDef {
  id: ComponentType;
  label: string;
  plural: string;
  /** Nomes aceitos na busca e no lote, já sem acentos. */
  aliases: string[];
  /** Palavras que indicam o tipo, mas fazem parte da referência ("Arduino Uno"). */
  hints: string[];
  primary: string;
  fields: TypeField[];
  /** No lote, tudo que sobra vira referência ("relé 2 canais"). */
  joinReference: boolean;
}

type Opt = string | [string, ...string[]];

function type(
  id: ComponentType,
  label: string,
  plural: string,
  aliases: string[],
  primary: string,
  fields: [key: string, options?: Opt[]][],
  extra: { hints?: string[]; joinReference?: boolean } = {},
): TypeDef {
  return {
    id,
    label,
    plural,
    primary,
    aliases: [...new Set([label, plural, ...aliases].map(normalize))],
    hints: extra.hints ?? [],
    joinReference: extra.joinReference ?? false,
    fields: fields.map(([key, options = []]) => ({
      ...FIELDS[key]!,
      options: options.map((o) => (typeof o === 'string' ? { value: o } : { value: o[0], aliases: o.slice(1) })),
    })),
  };
}

const COLORS: Opt[] = [
  'branco quente', 'branco frio', 'vermelho', 'verde', 'azul', 'amarelo', 'branco', 'laranja', 'rosa', 'roxo', 'RGB',
  ['infravermelho', 'ir'], ['ultravioleta', 'uv'],
];
const POLES: Opt[] = ['SPST', 'SPDT', 'DPST', 'DPDT'];
const BUSES: Opt[] = ['I2C', 'SPI', 'UART', '1-Wire', 'analógica', 'digital'];

export const TYPES: TypeDef[] = [
  type('resistor', 'Resistor', 'Resistores', ['res'], 'resistencia', [['resistencia'], ['tolerancia'], ['potencia']]),
  type('potenciometro', 'Potenciômetro', 'Potenciômetros', ['pot', 'trimpot', 'trimpots', 'trimmer'], 'resistencia', [
    ['resistencia'],
    ['subtipo', ['rotativo', ['trimpot', 'trimmer'], 'multivoltas', 'deslizante']],
    ['curva', [['linear', 'lin'], ['logarítmica', 'log']]],
    ['potencia'],
  ]),
  type('capacitor', 'Capacitor', 'Capacitores', ['cap'], 'capacitancia', [
    ['capacitancia'],
    ['tensao'],
    ['dieletrico', [['cerâmico', 'ceramica'], 'eletrolítico', 'poliéster', 'polipropileno', 'tântalo', 'mica', 'supercapacitor']],
    ['tolerancia'],
  ]),
  type('indutor', 'Indutor', 'Indutores', ['bobina'], 'indutancia', [['indutancia'], ['corrente']]),
  type('diodo', 'Diodo', 'Diodos', ['zener', 'schottky', 'ponte retificadora'], 'reference', [
    ['subtipo', ['retificador', 'sinal', 'Zener', 'Schottky', ['ponte retificadora', 'ponte'], 'TVS', 'fotodiodo']],
    ['tensao'],
    ['corrente'],
  ]),
  type('led', 'LED', 'LEDs', [], 'cor', [
    ['cor', COLORS],
    ['tamanho'],
    ['tensaoDireta'],
    ['subtipo', ['comum', 'alto brilho', 'RGB', 'endereçável', 'bicolor']],
  ]),
  type('transistor', 'Transistor', 'Transistores', ['mosfet', 'mosfets', 'tbj', 'igbt'], 'reference', [
    ['subtipo', ['NPN', 'PNP', ['MOSFET N', 'mosfet canal n', 'nmos', 'canal n'], ['MOSFET P', 'mosfet canal p', 'pmos', 'canal p'], 'Darlington', 'IGBT', 'JFET']],
    ['tensao'],
    ['corrente'],
  ]),
  type('ci', 'Circuito integrado', 'Circuitos integrados', ['ci', 'cis', 'integrado', 'integrados'], 'reference', [
    ['funcao'],
    ['tensaoAlimentacao'],
  ]),
  type('regulador', 'Regulador de tensão', 'Reguladores de tensão', ['regulador', 'reguladores'], 'reference', [
    ['tensaoSaida'],
    ['corrente'],
  ]),
  type('chave', 'Chave / botão', 'Chaves e botões', ['chave', 'chaves', 'botao', 'botoes', 'interruptor', 'push button', 'tact switch'], 'subtipo', [
    ['subtipo', [['tact switch', 'tact', 'tactil'], ['push button', 'push-button', 'pushbutton'], ['alavanca', 'toggle'], ['gangorra', 'rocker'], ['deslizante', 'slide'], ['DIP switch', 'dip-switch'], 'rotativa', ['fim de curso', 'microswitch'], 'encoder']],
    ['polos', POLES],
    ['corrente'],
  ]),
  type('rele', 'Relé', 'Relés', [], 'tensaoBobina', [['tensaoBobina'], ['contatos', POLES], ['corrente']]),
  type('cristal', 'Cristal / oscilador', 'Cristais e osciladores', ['cristal', 'cristais', 'oscilador', 'osciladores'], 'frequencia', [['frequencia']]),
  type('conector', 'Conector', 'Conectores', ['borne', 'bornes'], 'subtipo', [
    ['subtipo', [['barra de pinos macho', 'pin header', 'barra de pinos'], 'barra de pinos fêmea', ['borne', 'borne kre', 'kre'], 'JST', 'Dupont', 'USB', ['jack P4', 'p4'], ['jack P2', 'p2'], 'soquete']],
    ['vias'],
    ['passo'],
  ]),
  type('sensor', 'Sensor', 'Sensores', [], 'reference', [
    ['grandeza', ['temperatura', 'umidade', 'luz', 'distância', 'corrente', 'pressão', 'movimento', 'gás', 'aceleração']],
    ['interface', BUSES],
    ['tensao'],
  ], { hints: ['ldr', 'ntc', 'ptc', 'dht11', 'dht22', 'ds18b20', 'hc-sr04', 'pir'], joinReference: true }),
  type('display', 'Display', 'Displays', ['lcd', 'oled'], 'reference', [
    ['subtipo', ['LCD', 'OLED', 'TFT', '7 segmentos', 'matriz de LED', 'e-paper']],
    ['resolucao'],
    ['interface', BUSES],
  ], { joinReference: true }),
  type('modulo', 'Módulo / placa', 'Módulos e placas', ['modulo', 'modulos', 'placa', 'placas', 'shield'], 'reference', [
    ['funcao'],
    ['tensao'],
  ], { hints: ['arduino', 'esp32', 'esp8266', 'nodemcu', 'raspberry'], joinReference: true }),
  type('motor', 'Motor / atuador', 'Motores e atuadores', ['motor', 'motores', 'atuador', 'servo', 'solenoide'], 'subtipo', [
    ['subtipo', [['DC', 'cc'], ['passo', 'de passo', 'stepper'], ['servo', 'servomotor'], 'vibração', 'solenoide', ['bomba', "bomba d'agua"], 'ventoinha']],
    ['tensao'],
    ['corrente'],
  ], { joinReference: true }),
  type('fonte', 'Fonte / bateria', 'Fontes e baterias', ['fonte', 'fontes', 'bateria', 'baterias', 'pilha', 'pilhas'], 'tensao', [
    ['tensao'],
    ['subtipo', ['fonte', 'bateria', 'pilha', 'carregador']],
    ['corrente'],
    ['capacidade'],
  ], { joinReference: true }),
  type('fusivel', 'Fusível / proteção', 'Fusíveis e proteções', ['fusivel', 'fusiveis', 'varistor', 'polyfuse'], 'corrente', [
    ['corrente'],
    ['tensao'],
    ['subtipo', ['vidro', 'lâmina', ['rearmável', 'ptc', 'polyfuse'], 'varistor']],
  ]),
  type('outro', 'Outro', 'Outros', [], 'reference', [], { joinReference: true }),
];

const byId = new Map(TYPES.map((t) => [t.id, t]));

export function typeDef(id: ComponentType): TypeDef {
  return byId.get(id)!;
}

export function isType(id: string): id is ComponentType {
  return byId.has(id as ComponentType);
}

/** Aceita o identificador ou qualquer nome do tipo. */
export function findType(name: string): ComponentType | undefined {
  const n = normalize(name);
  return isType(n) ? n : TYPES.find((t) => t.aliases.includes(n))?.id;
}

/** Tipos que respondem por um nome, para a busca. */
export const ALIAS_TYPES = new Map<string, Set<ComponentType>>();
for (const t of TYPES) {
  for (const a of t.aliases) ALIAS_TYPES.set(a, (ALIAS_TYPES.get(a) ?? new Set()).add(t.id));
}

export const PACKAGES = [
  'axial', 'radial', 'DIP-8', 'DIP-14', 'DIP-16', 'DIP-28', 'TO-92', 'TO-220', 'TO-126', 'TO-247', 'DO-35', 'DO-41',
  'SOT-23', 'SOT-223', 'SOIC-8', 'SOIC-14', 'SOIC-16', 'TQFP-32', '0402', '0603', '0805', '1206', '2512', 'HC-49',
];

export const PACKAGE_PATTERN =
  /^(axial|radial|smd|pth|0201|0402|0603|0805|1206|1210|1812|2010|2512|(p?dip|sip|so|soic|sop|ssop|tssop|msop|qfn|dfn|qfp|tqfp|lqfp|plcc|bga|zip)-?\d+[a-z]?|to-?\d+[a-z]*|sot-?\d+(-\d+)?|sod-?\d+|do-?\d+[a-z]*|sm[abc]|melf|hc-?49[a-z/]*)$/i;

const SMD =
  /^(smd|0201|0402|0603|0805|1206|1210|1812|2010|2512|soic?-?\d|sop|ssop|tssop|msop|qfn|dfn|qfp|tqfp|lqfp|plcc|bga|sot|sod|sm[abc]$|melf|to-?(252|263))/i;
const PTH = /^(pth|axial|radial|p?dip|sip|zip|hc|do-?(35|41|201)|to-?(3|5|18|39|92|126|220|247))/i;

/** Tecnologia de montagem deduzida do encapsulamento, para buscar por "smd" ou "pth". */
export function mounting(pkg: string): string {
  return SMD.test(pkg) ? 'smd' : PTH.test(pkg) ? 'pth' : '';
}
