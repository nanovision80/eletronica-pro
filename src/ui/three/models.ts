import { Group, Mesh, MeshStandardMaterial, Path, PlaneGeometry, Shape, SphereGeometry } from 'three';
import { BAND } from '../colors';
import { CHIP, type Form } from '../form';
import {
  ALU, box, cyl, glass, GOLD, group, gull, lathe, leg, mesh, paint, PLASTIC, print, printCurved, rect, ring, rod, sheet, slab, sleeve, TIN, UP, wire, type P3,
} from './kit';

type Of<K extends Form['kind']> = Extract<Form, { kind: K }>;
const WHITE = '#eef1f3';
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const centered = (n: number, pitch: number) => range(n).map((i) => (i - (n - 1) / 2) * pitch);

function axial({ bands, watts }: Of<'axial'>): Group {
  const [L, R] = watts >= 2 ? [15, 2.5] : watts >= 1 ? [11, 2.2] : watts >= 0.5 ? [9, 1.6] : watts >= 0.2 ? [6.3, 1.2] : [3.4, 0.9];
  const cap = L * 0.2;
  // Pontas mais grossas, meio mais fino e cantos redondos.
  const radius = (x: number) => {
    const a = Math.abs(x), end = L / 2;
    const smooth = (t: number) => t * t * (3 - 2 * t);
    if (a > end - R * 0.6) return R * Math.sqrt(Math.max(0, 1 - ((a - (end - R * 0.6)) / (R * 0.6)) ** 2));
    const t = Math.min(1, Math.max(0, (a - (end - cap - L * 0.08)) / (L * 0.08)));
    return R * (0.82 + 0.18 * smooth(t));
  };
  const strip = (from: number, to: number, grow: number, steps: number) => range(steps + 1).map((i): [number, number] => {
    const x = from + ((to - from) * i) / steps;
    return [radius(x) + grow, x];
  });
  const side: P3 = [0, 0, -Math.PI / 2];
  const five = bands?.length === 5;
  const g = group(
    lathe(strip(-L / 2, L / 2, 0, 90), paint(five ? '#7fb6d1' : '#e3c795', 0.45), [0, 0, 0], side),
    rod('x', L * 0.045 + 0.02, L * 1.55, TIN()),
  );
  const at = !bands ? [] : bands.length === 1 ? [0] : bands.length === 3 ? [-0.36, -0.17, -0.05] : bands.length === 5 ? [-0.36, -0.2, -0.08, 0.04, 0.35] : [-0.36, -0.17, -0.05, 0.35];
  bands?.forEach((b, i) => {
    const x = at[i]! * L, w = L * 0.038;
    const metal = b === 'ouro' || b === 'prata';
    g.add(lathe(strip(x - w, x + w, R * 0.018, 6), paint(BAND[b], metal ? 0.35 : 0.5, metal ? 0.55 : 0), [0, 0, 0], side));
  });
  return g;
}

function chip(f: Of<'chip'>): Group {
  const [l, w, thin] = CHIP[f.size] ?? CHIP['0805']!;
  if (f.body === 'led') {
    const h = Math.max(thin, w * 0.45);
    const g = group(box(l * 0.86, h * 0.75, w, paint('#e6eaec', 0.5), [0, 0, 0], h * 0.08));
    for (const s of [-1, 1]) g.add(box(l * 0.16, h * 0.5, w * 0.9, GOLD(), [s * l * 0.42, 0, 0]));
    g.add(cyl(w * 0.36, h * 0.12, glass(f.color, 0.95), [0, h * 0.72, 0]), mesh(new SphereGeometry(w * 0.34, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass(f.color, 0.75), [0, h * 0.82, 0]));
    return g;
  }
  if (f.body === 'tantalum') {
    const g = group(box(l * 0.92, thin, w, paint(f.color, 0.5), [0, 0.1, 0], 0.15), box(l * 0.12, thin * 1.01, w * 1.005, paint('#6b4a10', 0.6), [-l * 0.36, 0.1, 0]));
    for (const s of [-1, 1]) g.add(box(l * 0.1, thin * 0.55, w * 0.7, TIN(), [s * l * 0.48, 0, 0]));
    return g.add(print(f.mark, l * 0.55, w * 0.5, '#4b2608', [l * 0.08, thin + 0.12, 0], UP));
  }
  const h = f.body === 'resistor' ? thin : thin * 1.6;
  const end = l * 0.17;
  const g = group(box(l * 0.96, h * 0.94, w * 0.97, paint(f.body === 'resistor' ? WHITE : f.color, 0.6), [0, h * 0.02, 0]));
  if (f.body === 'resistor') g.add(box(l - end * 1.7, h * 0.1, w * 0.94, paint('#1f2428', 0.35), [0, h * 0.93, 0]));
  for (const s of [-1, 1]) g.add(box(end, h, w, TIN(), [s * (l - end) / 2, 0, 0], h * 0.09));
  return g.add(print(f.mark, l - end * 2.3, w * 0.72, WHITE, [0, h * 1.04, 0], UP));
}

function can({ mark, cv, smd }: Of<'can'>): Group {
  const [d, h] = cv < 500 ? [5, 11] : cv < 2500 ? [6.3, 11] : cv < 6000 ? [8, 12] : cv < 25000 ? [10, 20] : cv < 60000 ? [16, 25] : [22, 40];
  const r = d / 2;
  if (smd) {
    const base = new Shape(), s = r * 1.08, c = s * 0.35;
    ([[-s, -s], [s - c, -s], [s, -s + c], [s, s - c], [s - c, s], [-s, s]] as const).forEach(([x, y], i) => (i ? base.lineTo(x, y) : base.moveTo(x, y)));
    const top = h * 0.62;
    // A marca preta no topo indica o negativo; os cantos cortados da base, o positivo.
    const mark3 = new Shape();
    mark3.absarc(0, 0, r * 0.93, Math.PI * 0.72, Math.PI * 1.28, false);
    return group(slab(base, 1, PLASTIC(), 0.2), cyl(r, top, ALU(), [0, 1.2, 0]), ring(r * 0.97, r * 0.05, ALU(), [0, top + 1.18, 0]), slab(mark3, 0.05, paint('#1d2226'), top + 1.2),
      box(r * 0.5, 0.2, r * 0.6, TIN(), [-s, 0, 0]), box(r * 0.5, 0.2, r * 0.6, TIN(), [s, 0, 0]), print(mark.split(' ')[0]!, r * 1.1, r * 0.45, '#1d2226', [r * 0.25, top + 1.24, 0], UP));
  }
  const vent = paint('#7e868c', 0.6, 0.4);
  return group(
    sleeve(r, h, mark, 0), cyl(r * 0.985, h * 0.995, paint('#23407c', 0.4)), cyl(r * 0.88, 0.05, ALU(), [0, h, 0]), ring(r * 0.93, r * 0.07, paint('#23407c', 0.4), [0, h, 0]),
    box(r * 1.2, 0.04, r * 0.07, vent, [0, h + 0.04, 0]), box(r * 0.07, 0.04, r * 1.2, vent, [0, h + 0.04, 0]),
    leg(-r * 0.42, 0, 0, 9, 0.5), leg(r * 0.42, 0, 0, 7, 0.5),
  );
}

function disc(f: Of<'disc' | 'drop'>): Group {
  const body = paint(f.color, 0.42);
  if (f.kind === 'drop') {
    const points = range(31).map((i): [number, number] => {
      const t = i / 30;
      return [2.3 * Math.sin(Math.PI * t) ** 0.62 * (1 - 0.22 * (1 - t) ** 2), t * 6];
    });
    // O + fica do lado da perna longa.
    const plus = printCurved('+', 2.3, 1.3, 2.1, 0.6, f.dark);
    plus.rotation.y = -0.35;
    return group(lathe(points, body, [0, 0, 0]), printCurved(f.mark, 2.36, 1.3, 3.3, 1.15, f.dark), plus, leg(-1.27, 0.6, 0, 9, 0.5), leg(1.27, 0.6, 0, 7.5, 0.5));
  }
  const r = 3.6, half = 1.25;
  const profile = range(25).map((i): [number, number] => {
    const a = -Math.PI / 2 + (Math.PI * i) / 24;
    return [i === 0 || i === 24 ? 0 : r - half + half * Math.cos(a) ** 0.8, half * Math.sin(a)];
  });
  return group(lathe(profile, body, [0, r, 0], [Math.PI / 2, 0, 0]), print(f.mark, r * 1.25, r * 0.7, f.dark, [0, r, half + 0.02]),
    wire([[-1.6, r * 0.6, 0], [-2, 0, 0.1], [-2.54, -1.4, 0], [-2.54, -8, 0]], 0.28), wire([[1.6, r * 0.6, 0], [2, 0, 0.1], [2.54, -1.4, 0], [2.54, -8, 0]], 0.28));
}

const film = (mark: string) => group(box(10, 8, 4.2, paint('#b5342c', 0.35), [0, 0, 0], 0.7), print(mark, 7, 3.2, WHITE, [0, 4.2, 2.12]), leg(-3.75, 0.2, 0, 6, 0.55), leg(3.75, 0.2, 0, 6, 0.55));

function coil({ smd, mark }: Of<'coil'>): Group {
  if (smd) return group(box(7.3, 3.8, 7.3, paint('#4a5157', 0.75), [0, 0.1, 0], 0.7), box(2, 0.6, 3, TIN(), [-3, 0, 0]), box(2, 0.6, 3, TIN(), [3, 0, 0]), print(mark, 4.6, 2.6, WHITE, [0, 3.93, 0], UP));
  const ferrite = paint('#474d53', 0.8), copper = paint('#c8752e', 0.35, 0.65);
  const g = group(cyl(4.5, 1.2, ferrite, [0, 0, 0]), cyl(4.5, 1.2, ferrite, [0, 7.8, 0]), cyl(3, 7, ferrite, [0, 1, 0]), print(mark, 4.4, 2.4, WHITE, [0, 9.03, 0], UP), leg(-2.5, 0, 0, 5, 0.6), leg(2.5, 0, 0, 5, 0.6));
  for (const i of range(12)) g.add(ring(3.45, 0.27, copper, [0, 1.5 + i * 0.545, 0]));
  return g;
}

function diode(f: Of<'diode'>): Group {
  const [L, R] = f.big ? [9.5, 2.65] : f.glass ? [3.9, 0.95] : [5.2, 1.35];
  const side: P3 = [0, 0, -Math.PI / 2];
  const e = R * 0.22;
  const points: [number, number][] = f.glass
    ? range(41).map((i) => { const x = -L / 2 + (L * i) / 40; const d = Math.max(0, Math.abs(x) - (L / 2 - R * 0.8)) / (R * 0.8); return [R * Math.sqrt(Math.max(0, 1 - d * d)), x]; })
    : [[0, -L / 2], [R - e, -L / 2], [R, -L / 2 + e], [R, L / 2 - e], [R - e, L / 2], [0, L / 2]];
  const strip = (x: number, w: number, m: MeshStandardMaterial) => rod('x', R * 1.012, w, m, [x, 0, 0]);
  const g = group(lathe(points, f.glass ? glass('#d9772f', 0.72) : PLASTIC(), [0, 0, 0], side), rod('x', f.glass ? 0.25 : R * 0.3, L * 1.8, TIN()));
  if (f.glass) g.add(rod('x', R * 0.55, L * 0.3, paint('#5a5f63', 0.4, 0.6), [-L * 0.2, 0, 0]), rod('x', R * 0.55, L * 0.3, paint('#5a5f63', 0.4, 0.6), [L * 0.2, 0, 0]));
  g.add(strip(L * 0.3, L * 0.12, f.glass ? paint('#17191b', 0.4) : paint('#d5dadd', 0.5)));
  return g.add(sideLabel(f.mark, R * 1.015, L * 0.6, -L * 0.09, f.glass ? '#2a1204' : WHITE));
}

/** Texto ao longo de um corpo cilíndrico deitado em x. */
function sideLabel(text: string, r: number, len: number, x: number, color: string): Group {
  const flat = print(text, len, r * 1.1, color, [0, 0, 0]);
  const m = flat.children[0] as Mesh | undefined;
  if (m) {
    m.geometry = bend(len, r * 1.1, r);
    m.position.set(x, 0, 0);
  }
  return flat;
}
function bend(w: number, h: number, r: number) {
  const src = new PlaneGeometry(w, h, 1, 12);
  const p = src.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const a = p.getY(i) / r + 0.5;
    p.setXYZ(i, p.getX(i), Math.sin(a) * r, Math.cos(a) * r);
  }
  src.computeVertexNormals();
  return src;
}

function led({ color, rgb, mm, clear }: Of<'led'>): Group {
  const r = mm / 2, foot = r * 1.16, h = mm * 1.7;
  const lens = range(20).map((i): [number, number] => { const a = (Math.PI / 2) * (i / 19); return [r * Math.cos(a), h - r + r * Math.sin(a)]; });
  const flange = new Shape();
  // Lado chanfrado no catodo (+x).
  const cut = Math.acos(0.9);
  flange.absarc(0, 0, foot, cut, Math.PI * 2 - cut, false);
  const skin = glass(color, clear ? 0.5 : rgb ? 0.55 : 0.78);
  const g = group(lathe([[0, mm * 0.2], [r, mm * 0.2], ...lens], skin), slab(flange, mm * 0.2, skin));
  const pin = mm * 0.1;
  if (rgb) {
    [-1.5, -0.5, 0.5, 1.5].forEach((k, i) => g.add(leg(k * mm * 0.22, mm * 0.6, 0, mm * ([2.6, 3.2, 2.8, 2.6][i]!), pin)));
    ['#e23b35', '#2fa84f', '#2f6fe0'].forEach((c, i) => g.add(box(mm * 0.12, mm * 0.1, mm * 0.12, new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6 }), [(i - 1) * mm * 0.2, mm * 0.62, 0])));
    return g;
  }
  // Anodo: perna longa e haste fina. Catodo: suporte largo com o refletor.
  g.add(leg(-mm * 0.25, mm * 0.95, 0, mm * 4.1, pin), leg(mm * 0.25, mm * 0.6, 0, mm * 3.3, pin), box(mm * 0.34, mm * 0.42, mm * 0.12, TIN(), [mm * 0.14, mm * 0.5, 0]));
  return g.add(mesh(new SphereGeometry(mm * 0.12, 20, 12), new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5 }), [mm * 0.02, mm * 0.98, 0]));
}

function to92(mark: string): Group {
  const r = 2.4, flat = 1.35, a = Math.asin(flat / r);
  const s = new Shape();
  s.absarc(0, 0, r, -a, Math.PI + a, false);
  return group(slab(s, 4.7, PLASTIC(), 0, 0.12), print(mark, 3.4, 1.5, WHITE, [0, 2.6, flat + 0.02]), ...[-1.27, 0, 1.27].map((x) => leg(x, 0, 0.1, 9, 0.45)));
}

function power({ mark, body }: Of<'power'>): Group {
  const hole = (s: Shape, x: number, y: number, r: number) => { const p = new Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(p); return s; };
  if (body === 'to220') {
    const g = group(sheet(hole(rect(10.2, 15.4, 0, 7.7), 0, 12.6, 1.85), 1.3, ALU(), -1), box(10.2, 9.2, 3.3, PLASTIC(), [0, 0, 0.55], 0.35), print(mark, 7.6, 2.4, WHITE, [0, 5, 2.22]));
    for (const x of [-2.54, 0, 2.54]) g.add(box(1.3, 3.2, 0.5, TIN(), [x, -3.2, 0.2]), box(0.75, 9.5, 0.5, TIN(), [x, -12.5, 0.2]));
    return g;
  }
  const [w, h, d, pitch, r] = body === 'to126' ? [7.8, 10.8, 2.7, 2.29, 1.6] : [15.7, 20.5, 5, 5.45, 1.8];
  const g = group(sheet(hole(rect(w, h, 0, h / 2), 0, h * 0.72, r), d, PLASTIC(), d / 2), print(mark, w * 0.74, h * 0.16, WHITE, [0, h * 0.34, d / 2 + 0.02]));
  for (const i of [-1, 0, 1]) g.add(box(w * 0.09, h * 0.95, 0.6, TIN(), [i * pitch, -h * 0.95, 0]));
  return g;
}

function sot({ mark, body, pins }: Of<'sot'>): Group {
  const [w, d, h, tab, pitch, lead] = {
    sot23: [2.9, 1.4, 1.05, 0, 0.95, 0.4], sot223: [6.5, 3.5, 1.65, 3, 2.3, 0.7], dpak: [6.6, 6.1, 2.3, 5.3, 2.29, 0.75], d2pak: [10, 9.2, 4.4, 9.4, 2.54, 0.8],
  }[body] as [number, number, number, number, number, number];
  const g = group(box(w, h, d, PLASTIC(), [0, 0.08, 0], h * 0.09), print(mark, w * 0.84, d * 0.46, WHITE, [0, h + 0.09, 0], UP));
  const y = h * 0.42, out = body === 'sot23' ? 0.75 : body === 'sot223' ? 1.8 : 2.6;
  if (tab) {
    if (body === 'sot223') g.add(gull([0, y, -d / 2], tab, out, 90, 0.25));
    else g.add(box(tab, h * 0.22, d * 0.9, TIN(), [0, 0, -d * 0.32]));
    for (const i of body === 'sot223' ? [-1, 0, 1] : [-1, 1]) g.add(gull([i * pitch, y, d / 2], lead, out, -90, 0.25));
    return g;
  }
  const front = pins <= 3 ? [-1, 1] : [-1, 0, 1], back = pins <= 3 ? [0] : pins === 5 ? [-1, 1] : [-1, 0, 1];
  for (const i of front) g.add(gull([i * pitch, y, d / 2], lead, out, -90));
  for (const i of back) g.add(gull([i * pitch, y, -d / 2], lead, out, 90));
  return g;
}

/** Corpo com chanfro semicircular do lado do pino 1. */
function notched(l: number, w: number, h: number, y: number, r: number): Mesh {
  const s = new Shape();
  s.moveTo(-l / 2, -w / 2);
  s.lineTo(l / 2, -w / 2);
  s.lineTo(l / 2, w / 2);
  s.lineTo(-l / 2, w / 2);
  s.lineTo(-l / 2, r);
  s.absarc(-l / 2, 0, r, Math.PI / 2, -Math.PI / 2, true);
  return slab(s, h, PLASTIC(), y, 0.08);
}

function ic({ mark, pins, style, pitch }: Of<'ic'>): Group {
  const dot = paint('#59626a', 0.7);
  if (style === 'sip') {
    const l = pins * pitch;
    return group(box(l, 6, 3, PLASTIC(), [0, 0, 0], 0.3), print(mark, l * 0.75, 2.4, WHITE, [0, 3, 1.52]), cyl(0.4, 0.05, dot, [-l / 2 + 1, 6, 0]), ...centered(pins, pitch).map((x) => leg(x, 0, 0, 4, 0.5)));
  }
  if (style === 'quad' || style === 'flat') {
    const side = Math.min(44, Math.max(1, Math.round(pins / 4)));
    const w = side * pitch + (style === 'flat' ? 1 : 1.4), h = style === 'flat' ? 0.9 : 1.4;
    const g = group(box(w, h, w, PLASTIC(), [0, 0.1, 0], 0.12), print(mark, w * 0.76, w * 0.2, WHITE, [0, h + 0.12, 0], UP), cyl(w * 0.04, 0.02, dot, [-w * 0.38, h + 0.1, w * 0.38]));
    for (const p of centered(side, pitch)) for (const k of range(4)) {
      const a = (k * Math.PI) / 2;
      const [x, z] = [Math.cos(a) * w / 2 + Math.sin(a) * p, -Math.sin(a) * w / 2 + Math.cos(a) * p];
      if (style === 'quad') g.add(gull([x, h * 0.5, z], pitch * 0.45, 1, k * 90));
      else g.add(box(k % 2 ? pitch * 0.5 : 0.5, 0.2, k % 2 ? 0.5 : pitch * 0.5, TIN(), [x * 0.97, 0.02, z * 0.97]));
    }
    return g;
  }
  const side = Math.min(32, Math.max(2, Math.ceil(pins / 2)));
  if (style === 'gull') {
    const w = pitch > 1 ? (pins > 16 ? 7.5 : 3.9) : 4.4, l = side * pitch, h = pitch > 1 ? 1.5 : 1;
    const g = group(box(l, h, w, PLASTIC(), [0, 0.12, 0], 0.12), print(mark, l * 0.72, w * 0.34, WHITE, [0.1, h + 0.14, 0], UP), cyl(w * 0.07, 0.02, dot, [-l / 2 + w * 0.17, h + 0.12, w * 0.33]));
    for (const x of centered(side, pitch)) for (const s of [1, -1]) g.add(gull([x, h * 0.5, (s * w) / 2], pitch * 0.34, 1.1, s * -90));
    return g;
  }
  // DIP: corpo estreito até 28 pinos, largo acima disso.
  const w = pins > 28 ? 13.7 : 6.4, l = side * pitch - 0.4, h = 3.4;
  const g = group(notched(l, w, h, 0, 0.8), print(mark, l * 0.72, w > 10 ? 3.4 : w * 0.34, WHITE, [0.5, h + 0.02, 0], UP), cyl(0.45, 0.03, dot, [-l / 2 + 1.1, h, w / 2 - 1.1]));
  for (const x of centered(side, pitch)) for (const s of [1, -1]) {
    const z = s * (w / 2 + 0.55);
    g.add(box(1.4, 0.28, 0.9, TIN(), [x, h * 0.45, s * (w / 2 + 0.2)]), box(1.4, h * 0.45 + 0.9, 0.28, TIN(), [x, -0.62, z]), box(0.5, 2.8, 0.28, TIN(), [x, -3.4, z]));
  }
  return g;
}

function shaftPart(pins: number, body: string, shaft: string): Group {
  const metal = ALU();
  const g = group(rod('z', 8, 7, paint(body, 0.45, 0.6)), rod('z', 3.5, 6, metal, [0, 0, 6.5]), rod('z', 3, 10, paint(shaft, 0.4, 0.3), [0, 0, 14]), box(1, 4.6, 0.2, paint('#1b1f22'), [0, -2.3, 19.02]));
  for (const i of range(6)) g.add(ring(3.5, 0.16, metal, [0, 0, 4.4 + i * 0.85], [0, 0, 0]));
  g.add(box(13, 3.4, 1.4, paint('#8a5a2b', 0.7), [0, -10.5, -1]));
  for (const x of centered(pins, pins > 3 ? 2.5 : 5)) g.add(box(1.4, 6, 0.4, TIN(), [x, -15.5, -0.4]));
  return g;
}
function trimmer(mark: string): Group {
  return group(box(9.5, 4.8, 9.5, paint('#2f64b8', 0.4), [0, 0, 0], 0.4), cyl(2.9, 0.5, paint(WHITE, 0.5), [0, 4.6, -1]), box(4, 0.1, 0.75, paint('#59636b'), [0, 5.1, -1]), box(0.75, 0.1, 4, paint('#59636b'), [0, 5.1, -1]),
    print(mark, 5, 1.7, WHITE, [0, 4.83, 3.2], UP), leg(-2.54, 0, 2, 4, 0.5), leg(2.54, 0, 2, 4, 0.5), leg(0, 0, -2.5, 4, 0.5));
}
const multiturn = (mark: string) => group(box(9.5, 10, 4.8, paint('#2f64b8', 0.4), [0, 0, 0], 0.35), cyl(1.1, 1.3, GOLD(), [-3.3, 10, 0]), box(1.8, 0.1, 0.35, paint('#6b5415'), [-3.3, 11.28, 0]),
  print(mark, 6, 2.6, WHITE, [0, 5.2, 2.42]), ...[-2.54, 0, 2.54].map((x) => leg(x, 0, 0, 4.5, 0.5)));
const fader = () => group(box(45, 6.5, 9, ALU(), [0, 0, 0], 0.4), box(34, 0.1, 1.6, paint('#15181a'), [0, 6.5, 0]), box(1.2, 8, 1.2, ALU(), [5, 6.5, 0]), box(6, 6, 11, PLASTIC(), [5, 10, 0], 1), box(0.5, 0.1, 11, paint(WHITE), [5, 15.98, 0]),
  leg(-20, 0, 2, 4, 0.9), leg(-20, 0, -2, 4, 0.9), leg(20, 0, 0, 4, 0.9));

const tact = () => group(box(6, 3, 6, PLASTIC(), [0, 0, 0], 0.2), box(5.7, 0.35, 5.7, ALU(), [0, 3, 0]), cyl(1.75, 1.6, paint('#3d454b', 0.5), [0, 3.3, 0]),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => cyl(0.45, 0.2, PLASTIC(), [x * 2.2, 3.3, z * 2.2]))),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => wire([[x * 2.6, 1.2, z * 2.25], [x * 3.4, 0.9, z * 2.25], [x * 3.25, -1.6, z * 2.25], [x * 3.25, -3.5, z * 2.25]], 0.3))));
const push = () => {
  const metal = ALU();
  const g = group(cyl(6, 7, PLASTIC(), [0, -9, 0]), cyl(3.5, 9, metal, [0, -2, 0]), cyl(6, 1.6, metal, [0, 2.4, 0], 6, 6), cyl(5, 1.4, metal, [0, 7, 0]), cyl(3.4, 4, paint('#d23a33', 0.35), [0, 8.2, 0], 3.2), box(1.8, 6, 0.4, TIN(), [-3, -15, 0]), box(1.8, 6, 0.4, TIN(), [3, -15, 0]));
  for (const i of range(9)) g.add(ring(3.5, 0.15, metal, [0, -1.6 + i * 0.9, 0]));
  return g;
};
const toggle = () => {
  const metal = ALU();
  const g = group(box(13, 9, 8, paint('#2f64b8', 0.45), [0, -9, 0], 0.4), box(13.2, 0.7, 8.2, metal, [0, 0, 0]), cyl(3, 8, metal, [0, 0.5, 0]), cyl(4.6, 1.8, metal, [0, 2.4, 0], 4.6, 6));
  for (const i of range(6)) g.add(ring(3, 0.15, metal, [0, 4.2 + i * 0.7, 0]));
  const lever = mesh(lathe([[0, 0], [1.1, 0], [1.6, 9], [1.5, 10], [0, 10.5]], metal).geometry, metal, [0, 7.5, 0], [0, 0, -0.42]);
  return g.add(lever, ...[-4.7, 0, 4.7].map((x) => box(1.9, 5, 0.6, TIN(), [x, -14, 0])));
};
const rocker = () => {
  const cap = new Shape();
  ([[-8.6, 0], [8.6, 0], [8.6, 4.6], [0, 2], [-8.6, 1.4]] as const).forEach(([x, y], i) => (i ? cap.lineTo(x, y) : cap.moveTo(x, y)));
  const g = group(box(21, 2, 15, PLASTIC(), [0, 0, 0], 0.7), box(19, 12, 13, PLASTIC(), [0, -12, 0]), sheet(cap, 10.4, paint('#c8201f', 0.35), 5.2));
  g.children[2]!.position.y = 1.6;
  return g.add(box(4.8, 6, 0.8, TIN(), [-5, -18, 0]), box(4.8, 6, 0.8, TIN(), [5, -18, 0]), print('I', 3, 4.5, WHITE, [-4.4, 3.33, 0], [-Math.PI / 2, -0.07, 0]), print('O', 3, 4.5, WHITE, [4.6, 5.03, 0], [-Math.PI / 2, -0.294, 0]));
};
const dipSwitch = () => {
  const g = group(box(11.6, 5.4, 9.8, paint('#c2302b', 0.45), [0, 0, 0], 0.2), print('ON', 2.4, 1.2, WHITE, [-4.3, 5.43, -3.9], UP));
  centered(4, 2.54).forEach((x, i) => g.add(box(1.5, 0.06, 4.4, paint('#5d1412'), [x, 5.39, -0.2]), box(1.3, 1, 1.6, paint(WHITE), [x, 5.3, i % 2 ? 0.9 : -1.4]), print(String(i + 1), 1.4, 1.3, WHITE, [x, 5.43, 3.6], UP), leg(x, 0, 3.81, 3.4, 0.5), leg(x, 0, -3.81, 3.4, 0.5)));
  return g;
};
const limit = () => {
  const s = rect(20, 10, 0, 5);
  for (const x of [-4.75, 4.75]) { const p = new Path(); p.absarc(x, 2.6, 1.2, 0, Math.PI * 2, true); s.holes.push(p); }
  return group(sheet(s, 6.4, PLASTIC(), 3.2), box(1.6, 1, 2.6, paint('#c2302b'), [-2, 10, 0]), mesh(box(21, 0.35, 4, ALU()).geometry, ALU(), [1.2, 11.9, 0], [0, 0, 0.1]), ...[-8, 0, 8].map((x) => box(0.7, 4.5, 3, TIN(), [x, -4.5, 0])));
};

const relay = (mark: string) => group(box(19, 15.5, 15.5, paint('#2668c4', 0.35), [0, 0, 0], 0.5), print(mark, 15, 4, WHITE, [0, 8.6, 7.78]), print(mark, 15, 4, WHITE, [0, 15.53, 0], UP),
  ...([[-8, 0], [-6, 6], [-6, -6], [7, 6], [7, -6]] as const).map(([x, z]) => leg(x, 0, z, 3.8, 0.9)));

function crystal({ tube, smd, mark }: Of<'crystal'>): Group {
  const metal = paint('#c9ced2', 0.3, 0.85);
  if (tube) return group(cyl(1.05, 6, metal, [0, 0, 0]), ring(1.05, 0.12, metal, [0, 0.2, 0]), leg(-0.35, 0, 0, 6, 0.24), leg(0.35, 0, 0, 6, 0.24));
  if (smd) return group(box(5, 0.7, 3.2, paint('#4c443c', 0.7), [0, 0, 0], 0.15), box(4.5, 0.45, 2.8, metal, [0, 0.65, 0], 0.15), print(mark, 3.8, 1.2, '#3a4147', [0, 1.12, 0], UP));
  const pill = (l: number, w: number) => { const s = new Shape(); const c = (l - w) / 2; s.absarc(c, 0, w / 2, -Math.PI / 2, Math.PI / 2, false); s.absarc(-c, 0, w / 2, Math.PI / 2, Math.PI * 1.5, false); return s; };
  return group(slab(pill(11.2, 4.7), 0.8, metal, 0, 0.1), slab(pill(10, 3.6), 12.6, metal, 0.6, 0.4), print(mark, 6.4, 2.4, '#3a4147', [0, 8, 1.82]), leg(-2.44, 0, 0, 7, 0.45), leg(2.44, 0, 0, 7, 0.45));
}

function header({ female, rows, cols, pitch }: Of<'header'>): Group {
  const g = new Group(), pin = pitch * 0.25, body = pitch * 0.98;
  for (const z of centered(rows, pitch)) for (const x of centered(cols, pitch)) {
    if (female) g.add(box(body, pitch * 3.3, body, PLASTIC(), [x, 0, z], pitch * 0.05), box(pitch * 0.42, 0.06, pitch * 0.42, paint('#0b0d0e', 0.9), [x, pitch * 3.3 - 0.02, z]), box(pin, pitch * 1.3, pin, GOLD(), [x, -pitch * 1.3, z]));
    else g.add(box(body, body, body, PLASTIC(), [x, 0, z], pitch * 0.12), box(pin, pitch * 4.5, pin, GOLD(), [x, -pitch * 1.2, z]));
  }
  return g;
}
function terminal({ ways, pitch }: Of<'terminal'>): Group {
  const g = new Group(), green = paint('#2f9a56', 0.45);
  for (const x of centered(ways, pitch)) {
    g.add(box(pitch * 0.995, 8.6, 8, green, [x, 0, 0]), cyl(pitch * 0.34, 0.5, ALU(), [x, 8.4, -0.4]), box(pitch * 0.56, 0.08, 0.7, paint('#5a646b'), [x, 8.9, -0.4]),
      box(pitch * 0.62, 3.6, 0.1, paint('#0f3d22'), [x, 1.4, 4]), box(pitch * 0.44, 2.4, 0.12, ALU(), [x, 1.5, 4.02]), leg(x, 0, -1, 3.8, 0.9));
  }
  return g;
}
const usb = () => group(box(14.5, 7, 14, ALU(), [0, 0, 0], 0.4), box(12.6, 5.1, 0.1, paint('#22272b'), [0, 0.95, 7]), box(11, 1.9, 0.5, paint(WHITE), [0, 3.6, 7.1]), ...centered(4, 2.4).map((x) => box(1.1, 0.12, 0.6, GOLD(), [x, 3.5, 7.15])),
  ...centered(4, 2.4).map((x) => leg(x, 0, -5, 3, 0.6)), leg(-7, 1, 0, 3.4, 0.5, 2), leg(7, 1, 0, 3.4, 0.5, 2));
const jack = () => group(box(9, 11, 10.5, PLASTIC(), [0, 0, -1.5], 0.3), rod('z', 4.4, 5, PLASTIC(), [0, 6.4, 5]), rod('z', 3.1, 0.2, paint('#0b0d0e'), [0, 6.4, 7.5]), rod('z', 1, 1.2, TIN(), [0, 6.4, 7.6]), box(2.6, 3.5, 0.5, TIN(), [0, -3.5, -6]), box(2.6, 3.5, 0.5, TIN(), [0, -3.5, 0]), box(0.5, 3.5, 2.6, TIN(), [4.2, -3.5, -3]));
const jackP2 = () => group(box(6.2, 5, 11.5, PLASTIC(), [0, 0, -1], 0.3), rod('z', 2.5, 2.4, ALU(), [0, 2.5, 5.6]), rod('z', 1.75, 0.2, paint('#0b0d0e'), [0, 2.5, 6.75]), ...([[-2.6, -3], [2.6, -3], [-2.6, 2], [2.6, 2], [0, -6]] as const).map(([x, z]) => leg(x, 0.4, z, 3, 0.6)));

const glassFuse = () => group(rod('x', 2.45, 13, glass('#cfe3ea', 0.35)), rod('x', 2.6, 5, TIN(), [-8, 0, 0]), rod('x', 2.6, 5, TIN(), [8, 0, 0]), wire([[-6, 0, 0], [-2, 0.5, 0], [2, -0.4, 0], [6, 0, 0]], 0.12, paint('#6c7780', 0.4, 0.7), 0.5));
const bladeFuse = ({ color, mark }: Of<'bladeFuse'>) => {
  const skin = paint(color, 0.3);
  const dark = /e9eef0|f2c200|c9a27a/.test(color);
  return group(box(19, 6, 5, skin, [0, 8, 0], 0.7), box(16, 9, 3.6, skin, [0, 0, 0], 0.5), print(mark, 6, 4.4, dark ? '#22282c' : WHITE, [0, 14.02, 0], UP), print(mark, 6, 4.6, dark ? '#22282c' : WHITE, [0, 10.8, 2.52]), box(5, 11, 0.7, TIN(), [-5, -9, 0]), box(5, 11, 0.7, TIN(), [5, -9, 0]));
};
const bridge = (mark: string) => group(box(19, 10.5, 3.6, PLASTIC(), [0, 0, 0], 0.3), print(mark, 13, 2.6, WHITE, [0, 4.4, 1.82]), print('+', 1.8, 1.8, WHITE, [-7.6, 1.6, 1.82]), print('−', 1.8, 1.8, WHITE, [7.6, 1.6, 1.82]), print('~', 1.8, 1.8, WHITE, [-2.5, 1.6, 1.82]), print('~', 1.8, 1.8, WHITE, [2.5, 1.6, 1.82]), ...centered(4, 5).map((x) => leg(x, 0, 0, 10, 0.9)));
const diodeSmd = (mark: string) => group(box(4.3, 2.2, 2.6, PLASTIC(), [0, 0.1, 0], 0.25), box(0.7, 2.22, 2.62, paint('#d5dadd'), [1.35, 0.1, 0]), print(mark, 2.6, 1.1, WHITE, [-0.35, 2.33, 0], UP), box(0.9, 1.2, 1.5, TIN(), [-2.2, 0, 0], 0.15), box(0.9, 1.2, 1.5, TIN(), [2.2, 0, 0], 0.15));
const cement = (mark: string) => group(box(22, 9, 9.5, paint('#e9ebe6', 0.85), [0, -4.5, 0], 0.5), print(mark, 17, 3.6, '#3a4247', [0, 0, 4.77]), print(mark, 17, 3.6, '#3a4247', [0, 4.52, 0], UP), rod('x', 0.4, 32, TIN()));

/** Direção de onde a peça é vista no início. */
const TOP: P3 = [0.35, 1.05, 1];
const FRONT: P3 = [0.5, 0.42, 1];

export function buildModel(f: Form): { model: Group; view: P3 } | null {
  const show = (model: Group, view: P3 = FRONT) => ({ model, view });
  switch (f.kind) {
    case 'axial': return show(axial(f), [0.18, 0.45, 1]);
    case 'cement': return show(cement(f.mark), [0.4, 0.6, 1]);
    case 'chip': return show(chip(f), TOP);
    case 'can': return show(can(f), f.smd ? [0.5, 0.9, 1] : [0.55, 0.45, 1]);
    case 'disc': case 'drop': return show(disc(f), f.kind === 'drop' ? [0.12, 0.35, 1] : FRONT);
    case 'film': return show(film(f.mark));
    case 'coil': return show(coil(f), f.smd ? TOP : FRONT);
    case 'diode': return show(diode(f), [0.18, 0.45, 1]);
    case 'diodeSmd': return show(diodeSmd(f.mark), TOP);
    case 'bridge': return show(bridge(f.mark));
    case 'led': return show(led(f));
    case 'to92': return show(to92(f.mark));
    case 'power': return show(power(f));
    case 'sot': return show(sot(f), TOP);
    case 'ic': return show(ic(f), f.style === 'sip' ? FRONT : TOP);
    case 'knob': return show(shaftPart(3, '#9aa3aa', '#59636b'), [0.75, 0.4, 1]);
    case 'encoder': return show(shaftPart(5, '#9aa3aa', '#c9ced2'), [0.75, 0.4, 1]);
    case 'trimmer': return show(trimmer(f.mark), TOP);
    case 'multiturn': return show(multiturn(f.mark));
    case 'fader': return show(fader(), TOP);
    case 'tact': return show(tact(), [0.5, 0.8, 1]);
    case 'push': return show(push());
    case 'toggle': return show(toggle());
    case 'rocker': return show(rocker(), [0.45, 0.8, 1]);
    case 'dipSwitch': return show(dipSwitch(), TOP);
    case 'limit': return show(limit());
    case 'relay': return show(relay(f.mark), [0.5, 0.6, 1]);
    case 'crystal': return show(crystal(f), f.smd ? TOP : FRONT);
    case 'header': return show(header(f), [0.5, 0.55, 1]);
    case 'terminal': return show(terminal(f), [0.5, 0.6, 1]);
    case 'usb': return show(usb(), [0.5, 0.5, 1]);
    case 'jack': return show(jack(), [0.75, 0.5, 1]);
    case 'jackP2': return show(jackP2(), [0.75, 0.5, 1]);
    case 'glassFuse': return show(glassFuse(), [0.2, 0.45, 1]);
    case 'bladeFuse': return show(bladeFuse(f));
    default: return null;
  }
}
