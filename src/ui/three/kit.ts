import {
  BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, Shape, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Peças básicas dos modelos. Medidas em milímetros, y para cima, frente em +z. */
export type P3 = [number, number, number];

const cache = new Map<string, MeshStandardMaterial>();
export function paint(color: string, roughness = 0.55, metalness = 0): MeshStandardMaterial {
  const key = `${color}|${roughness}|${metalness}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = new MeshStandardMaterial({ color, roughness, metalness })));
  return m;
}
export const PLASTIC = () => paint('#2b3035', 0.5);
export const TIN = () => paint('#cfd4d8', 0.32, 0.9);
export const GOLD = () => paint('#d9b04a', 0.32, 0.9);
export const ALU = () => paint('#d5d9dc', 0.4, 0.75);
export const glass = (color: string, opacity: number) =>
  new MeshPhysicalMaterial({ color, transparent: true, opacity, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.1, depthWrite: false, side: DoubleSide });

export function mesh(geometry: BufferGeometry, material: Material, [x, y, z]: P3 = [0, 0, 0], [rx, ry, rz]: P3 = [0, 0, 0]): Mesh {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
/** Caixa centrada em x e z, apoiada em y. */
export const box = (w: number, h: number, d: number, m: Material, [x, y, z]: P3 = [0, 0, 0], round = 0) =>
  mesh(round ? new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2.01, h / 2.01, d / 2.01)) : new BoxGeometry(w, h, d), m, [x, y + h / 2, z]);
/** Cilindro em pé, apoiado em y. */
export const cyl = (r: number, h: number, m: Material, [x, y, z]: P3 = [0, 0, 0], top = r, sides = 48) =>
  mesh(new CylinderGeometry(top, r, h, sides), m, [x, y + h / 2, z]);
/** Cilindro deitado, com o eixo em x ou em z, centrado no ponto. */
export const rod = (axis: 'x' | 'z', r: number, len: number, m: Material, at: P3 = [0, 0, 0], sides = 40) =>
  mesh(new CylinderGeometry(r, r, len, sides), m, at, axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]);
/** Fio que passa pelos pontos. */
export const wire = (points: P3[], r: number, m: Material = TIN(), bend = 0.15) =>
  mesh(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', bend), points.length * 12, r, 12), m);
/** Perna reta para baixo, da altura y até y - len. */
export const leg = (x: number, y: number, z: number, len: number, w = 0.5, d = w) => box(w, len, d, TIN(), [x, y - len, z]);
/** Sólido de revolução em torno de y: pontos (raio, altura). */
export const lathe = (points: [number, number][], m: Material, at: P3 = [0, 0, 0], turn: P3 = [0, 0, 0]) =>
  mesh(new LatheGeometry(points.map(([r, y]) => new Vector2(Math.max(r, 0), y)), 56), m, at, turn);
export const ring = (r: number, tube: number, m: Material, at: P3, turn: P3 = [Math.PI / 2, 0, 0]) => mesh(new TorusGeometry(r, tube, 14, 48), m, at, turn);

/** Placa com contorno livre no plano XZ (y do contorno vai para -z), com altura h e apoiada em y. */
export function slab(shape: Shape, h: number, m: Material, y = 0, bevel = 0): Mesh {
  const g = new ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);
  return mesh(g, m, [0, y + bevel, 0]);
}
/** Chapa com contorno no plano XY e espessura em z, com a face da frente em z. */
export const sheet = (shape: Shape, t: number, m: Material, z: number) => mesh(new ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 24 }), m, [0, 0, z - t]);

export function rect(w: number, h: number, x = 0, y = 0): Shape {
  return new Shape([new Vector2(x - w / 2, y - h / 2), new Vector2(x + w / 2, y - h / 2), new Vector2(x + w / 2, y + h / 2), new Vector2(x - w / 2, y + h / 2)]);
}

function texture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  const k = 512 / Math.max(w, h);
  canvas.width = Math.max(8, Math.round(w * k));
  canvas.height = Math.max(8, Math.round(h * k));
  draw(canvas.getContext('2d')!, canvas.width, canvas.height);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const FONT = '"IBM Plex Mono", monospace';
/** Reduz o texto até caber em w × h e o escreve no centro. */
function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, color: string) {
  let size = h;
  c.font = `500 ${size}px ${FONT}`;
  size = Math.min(size, (size * w) / Math.max(1, c.measureText(text).width));
  c.font = `500 ${size}px ${FONT}`;
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y + size * 0.05);
}

/** Texto impresso em uma face plana. Vazio não desenha nada. */
export function print(text: string, w: number, h: number, color: string, at: P3, turn: P3 = [0, 0, 0]): Group {
  const g = new Group();
  if (!text) return g;
  const map = texture(w, h, (c, cw, ch) => write(c, text.length > 14 ? `${text.slice(0, 13)}…` : text, cw / 2, ch / 2, cw * 0.96, ch * 0.92, color));
  const m = mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), at, turn);
  m.castShadow = false;
  g.add(m);
  return g;
}
export const UP: P3 = [-Math.PI / 2, 0, 0];

/** Texto em uma superfície curva, em pé, voltado para a frente. */
export function printCurved(text: string, r: number, h: number, y: number, arc: number, color: string): Group {
  const g = new Group();
  if (!text) return g;
  const map = texture(r * arc, h, (c, cw, ch) => write(c, text, cw / 2, ch / 2, cw * 0.94, ch * 0.9, color));
  const m = mesh(new CylinderGeometry(r, r, h, 32, 1, true, -arc / 2, arc), new MeshStandardMaterial({ map, transparent: true, roughness: 0.6 }), [0, y, 0]);
  m.castShadow = false;
  g.add(m);
  return g;
}

/** Capa do eletrolítico: texto voltado para a frente e faixa do negativo à direita (+x). */
export function sleeve(r: number, h: number, text: string, y: number): Mesh {
  const round = 2 * Math.PI * r;
  const map = texture(round, h, (c, w, ch) => {
    c.fillStyle = '#23407c';
    c.fillRect(0, 0, w, ch);
    c.fillStyle = '#cfd8e8';
    c.fillRect(w * 0.69, 0, w * 0.12, ch);
    c.fillStyle = '#23407c';
    for (let i = 0; i < 5; i++) c.fillRect(w * 0.72, ch * (0.12 + i * 0.18), w * 0.06, ch * 0.025);
    c.save();
    c.translate(w * 0.5, ch / 2);
    c.rotate(-Math.PI / 2);
    write(c, text, 0, 0, ch * 0.86, w * 0.13, '#ffffff');
    c.restore();
  });
  const side = new MeshStandardMaterial({ map, roughness: 0.38 });
  return mesh(new CylinderGeometry(r, r, h, 64, 1, true, Math.PI), side, [0, y + h / 2, 0]);
}

/** Terminal SMD dobrado: sai do corpo em `from`, desce até a placa e apoia o pé. Direção em graus: 0 = +x, 90 = -z. */
export function gull(at: P3, w: number, out: number, angle: number, t = 0.15): Group {
  const y = at[1];
  const s = new Shape();
  const a = out * 0.3, b = out * 0.55;
  ([[-0.3, y + t / 2], [a, y + t / 2], [b, t], [out, t], [out, 0], [b - t * 0.7, 0], [a - t * 0.6, y - t / 2], [-0.3, y - t / 2]] as const)
    .forEach(([px, py], i) => (i ? s.lineTo(px, py) : s.moveTo(px, py)));
  const g = new Group();
  g.add(mesh(new ExtrudeGeometry(s, { depth: w, bevelEnabled: false }), TIN(), [0, 0, -w / 2]));
  g.position.set(at[0], 0, at[2]);
  g.rotation.y = (angle * Math.PI) / 180;
  return g;
}

export function group(...parts: (Mesh | Group)[]): Group {
  const g = new Group();
  g.add(...parts);
  return g;
}
