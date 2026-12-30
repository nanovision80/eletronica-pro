// Ícones de traço, desenhados para o programa em uma grade de 24 x 24.
const PATHS = {
  home: 'M3.500 11.500 12 4l8.500 7.500M6 9.800V20h4.200v-5.500h3.600V20H18V9.800',
  chip: 'M7 7h10v10H7zM10.200 10.200h3.600v3.600h-3.600zM9.500 7V3.500M14.500 7V3.500M9.500 20.500V17M14.500 20.500V17M7 9.500H3.500M7 14.500H3.500M20.500 9.500H17M20.500 14.500H17',
  folder: 'M3.500 18.500v-13h6l2 2.500h9v10.500z',
  book: 'M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20',
  cap: 'M2.500 9.500 12 5l9.500 4.500L12 14zM6.500 11.500v5c2.500 2.500 8.500 2.500 11 0v-5M21.500 9.500v5.500',
  gear: 'M12 2.800v3M12 18.200v3M2.800 12h3M18.200 12h3M5.500 5.500l2.100 2.100M16.400 16.400l2.100 2.100M18.500 5.500l-2.100 2.100M7.600 16.400l-2.100 2.100M18.200 12a6.200 6.200 0 1 1-12.400 0 6.200 6.200 0 0 1 12.400 0zM14.500 12a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4M12 5V3.500',
  search: 'M17 10.500a6.500 6.500 0 1 1-13 0 6.500 6.500 0 0 1 13 0zM15.300 15.300l5.200 5.200',
  user: 'M16 8.500a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500',
  info: 'M20.500 12a8.500 8.500 0 1 1-17 0 8.500 8.500 0 0 1 17 0zM12 11v5.500M12 7.500v.1',
  image: 'M4 5h16v14H4zM4 16l4.500-4.500 3.500 3.500 3-3 5 5M15.500 8.800v.1',
  layers: 'M12 4 3.500 8.300 12 12.600l8.500-4.300zM3.500 12.200 12 16.500l8.500-4.300M3.500 16.200 12 20.500l8.500-4.300',
  clock: 'M20.500 12a8.500 8.500 0 1 1-17 0 8.500 8.500 0 0 1 17 0zM12 7v5l3.500 2',
  alert: 'M12 4 2.800 19.500h18.400zM12 10v4.500M12 17v.1',
  list: 'M8.500 6.500h12M8.500 12h12M8.500 17.500h12M4 6.500v.1M4 12v.1M4 17.500v.1',
  check: 'M20.500 12a8.500 8.500 0 1 1-17 0 8.500 8.500 0 0 1 17 0zM8 12.200l2.800 2.800L16 9.500',
  calendar: 'M4 6h16v14H4zM4 10.500h16M8.500 6V3.500M15.500 6V3.500',
  file: 'M6 3.500h8l4.500 4.500v12.500H6zM14 3.500V8h4.500M9 12.500h6.500M9 16h6.500',
  back: 'M19.500 12h-15M10.500 6l-6 6 6 6',
  next: 'M4.500 12h15M13.500 6l6 6-6 6',
  chevron: 'M9 5.500l6.500 6.500L9 18.500',
  save: 'M4.500 4.500h11.500l3.500 3.500v11.500h-15zM8 4.500v5h7v-5M8 19.500V14h8v5.500',
  reset: 'M19.500 12.500a7.500 7.500 0 1 1-2.200-5.800l2.200 2.300M19.500 4.500V9H15',
  eye: 'M2.500 12C5 7.500 8.200 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.700 6.500-9.500 6.500s-7-2-9.500-6.500zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  pencil: 'M4 20l1-4.500L16.500 4 20 7.500 8.500 19zM14 6.500l3.500 3.500',
  trash: 'M4 6.500h16M9 6.500v-3h6v3M6 6.500l.8 14h10.400l.8-14M10 10.500v6M14 10.500v6',
  plus: 'M12 5v14M5 12h14',
  download: 'M12 4v11M7 10.500l5 5 5-5M4.500 20h15',
  upload: 'M12 16V5M7 9.500l5-5 5 5M4.500 20h15',
  phone: 'M7 3h10v18H7zM11 18h2',
} as const;

export type IconName = keyof typeof PATHS;

/** Decorativo: quem usa precisa ter um texto ou um `aria-label` ao lado. */
export const Icon = ({ name }: { name: IconName }) => (
  <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

const PINS = [22, 32, 42];

/** Marca do programa: um circuito integrado visto de cima. */
export const Logo = () => (
  <svg className="logo" viewBox="0 0 64 64" aria-hidden="true">
    <path d={PINS.map((p) => `M${p} 3v58M3 ${p}h58`).join('')} />
    <rect x="10" y="10" width="44" height="44" rx="7" />
    <rect className="die" x="22" y="22" width="20" height="20" rx="3" />
    <circle className="die" cx="32" cy="32" r="3.500" />
  </svg>
);

export const Bulb = () => (
  <svg className="bulb" viewBox="0 0 64 64" aria-hidden="true">
    <path className="ray" d="M32 3v5M9 13l4 4M55 13l-4 4M3 34h5M56 34h5" />
    <path className="glass" d="M32 13a17 17 0 0 0-9.500 31c2 1.500 2.500 3 2.500 5h14c0-2 .5-3.500 2.500-5A17 17 0 0 0 32 13z" />
    <path className="base" d="M25 53h14M27 58h10" />
  </svg>
);

/** Trilhas da placa do banner, em coordenadas do plano da placa. */
const TRACES = ['M-40 30H70L110 70H180', 'M-40 60H50L90 100H180', 'M-40 90H30L70 130H180', 'M-40 190H90L120 160H180', 'M-40 220H110L150 180H180',
  'M200 -40V40L215 55V90', 'M230 -40V30L235 45V90', 'M260 -40V90', 'M290 -40V30L275 50V90', 'M330 -40V20L295 60V90',
  'M320 120H380L420 80H560', 'M320 145H400L440 105H560', 'M320 170H560', 'M320 195H390L430 235H560', 'M200 230V280L170 310V380', 'M230 230V380', 'M260 230V290L290 320V380', 'M290 230V270L330 310V380'];
const VIAS: [number, number][] = [[70, 30], [50, 60], [30, 90], [90, 190], [110, 220], [380, 120], [400, 145], [390, 195], [200, 280], [260, 290], [330, 20], [290, 270]];

function Package({ x, y, size, height, pins }: { x: number; y: number; size: number; height: number; pins: number }) {
  const step = size / (pins + 1);
  const at = Array.from({ length: pins }, (_, i) => (i + 1) * step);
  const plane = (z: number) => `translate(${330} ${-6 - z}) matrix(.86 .3 -.62 .5 0 0) translate(${x} ${y})`;
  return (
    <>
      <g transform={plane(1)}>
        <path className="pin" d={at.map((p) => `M${p} -9V${size + 9}M-9 ${p}H${size + 9}`).join('')} strokeWidth={step * 0.5} />
      </g>
      {Array.from({ length: height }, (_, z) => <rect key={z} className="side" transform={plane(z + 2)} width={size} height={size} rx="4" />)}
      <g transform={plane(height + 2)}>
        <rect className="top" width={size} height={size} rx="4" />
        <circle className="dot" cx={size * 0.14} cy={size * 0.14} r={size * 0.045} />
      </g>
    </>
  );
}

/** Placa ilustrada do banner. O CSS desfaz o lado esquerdo na cor do fundo, onde fica o texto. */
export const Board = () => (
  <svg className="board" viewBox="0 0 620 200" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="placa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3f7fd0" /><stop offset="0.55" stopColor="#1c4f95" /><stop offset="1" stopColor="#0f2f63" /></linearGradient>
      <linearGradient id="topo-ci" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5b6f94" /><stop offset="0.5" stopColor="#33425f" /><stop offset="1" stopColor="#1e2940" /></linearGradient>
    </defs>
    <rect width="620" height="200" fill="url(#placa)" />
    <g transform="translate(330 -6) matrix(.86 .3 -.62 .5 0 0)">
      <path className="trace" d={TRACES.join('')} />
      {VIAS.map(([x, y]) => <circle key={`${x},${y}`} className="via" cx={x} cy={y} r="5" />)}
    </g>
    <Package x={35} y={245} size={52} height={7} pins={5} />
    <Package x={130} y={-10} size={34} height={5} pins={3} />
    <Package x={345} y={25} size={48} height={7} pins={5} />
    <Package x={185} y={95} size={130} height={13} pins={13} />
    <Package x={375} y={215} size={44} height={6} pins={4} />
  </svg>
);
