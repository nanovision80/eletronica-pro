import { BT } from '../nucleo.js';

/* Bauteil: Spule (Induktivität) */
(() => {
  /** Spulenwicklung um einen Kern zeichnen; liefert Gruppe. */
  function wicklung(s, x1, x2, y, r, n) {
    const g = BT.el(s, 'g');
    BT.el(g, 'rect', { x: x1 - 10, y: y - r + 6, width: x2 - x1 + 20, height: 2 * r - 12, class: 'metall', rx: 4 });
    const schritt = (x2 - x1) / n;
    for (let i = 0; i < n; i++) {
      const x = x1 + i * schritt;
      BT.el(g, 'path', { d: `M ${x} ${y + r} C ${x + schritt * 0.2} ${y + r}, ${x + schritt * 0.5} ${y - r}, ${x + schritt} ${y - r}`, class: 'draht', style: 'stroke:#b45309;stroke-width:3.2' });
    }
    return g;
  }
  /** Magnetfeldlinien (geschlossene Ellipsen um die Spule). */
  function feldlinien(s, cx, cy, rx0, ry0, n) {
    const g = BT.el(s, 'g', { opacity: 0 });
    for (let i = 0; i < n; i++) {
      BT.el(g, 'ellipse', { cx, cy, rx: rx0 + i * 34, ry: ry0 + i * 26, class: 'magnetlinie', 'stroke-dasharray': '10 8' });
    }
    return g;
  }

  BT.register({
    id: 'spule',
    name: 'Indutor',
    symbol(svg) {
      BT.zweipol(svg, 'L', 15, 50, 145, 50, { halb: 32 });
      BT.text(svg, 80, 30, 'L', 'beschr');
    },
    sims: [
      {
        titel: 'Ligar e desligar um indutor (circuito RL)',
        beschreibung: 'Ao ligar, o campo magnético cresce aos poucos e a tensão induzida freia a corrente. Em “Desligado”, o indutor ainda mantém a corrente por um tempo através do resistor. <i>Câmera lenta: 10×.</i>',
        viewBox: '0 0 800 520',
        regler: [
          { id: 'ein', label: 'Chave', typ: 'schalter', wert: true, an: 'Ligado', aus: 'Desligado (em curto por R)' },
          { id: 'U0', label: 'Tensão V₀', min: 1, max: 12, schritt: 0.5, wert: 9, einheit: 'V' },
          { id: 'R', label: 'Resistor R', min: 10, max: 100, schritt: 1, wert: 22, einheit: 'Ω' },
          { id: 'L', label: 'Indutância L', min: 0.5, max: 5, schritt: 0.1, wert: 2, einheit: 'H' },
        ],
        setup(c) {
          const s = c.svg; c.i = 0; c.uL = 0;
          BT.zweipol(s, 'bat', 80, 110, 80, 330, { hilfeText: () => `Fornece V₀ = ${BT.fmt(c.p.U0, 'V')}. Traço longo = polo positivo, traço curto e grosso = polo negativo.` });
          c.uText = BT.text(s, 40, 225, '', 'beschr');
          BT.draht(s, [[80, 110], [80, 70], [200, 70]]);
          BT.draht(s, [[200, 130], [200, 330]]); BT.knoten(s, 200, 330);
          BT.hilfe(BT.treffer(s, 185, 55, 85, 85), 'Chave', () => `Agora em “${c.p.ein ? 'Ligado' : 'Desligado'}”. Em “Desligado”, a bateria é desconectada e o indutor fica em curto por R: ele ainda mantém a corrente por um tempo, com a energia do campo magnético.`);
          for (const [x, y] of [[200, 70], [200, 130], [260, 100]]) BT.el(s, 'circle', { cx: x, cy: y, r: 4, class: 'knoten' });
          c.hebel = BT.el(s, 'line', { x1: 260, y1: 100, x2: 202, y2: 72, class: 'draht dick' });
          BT.text(s, 190, 62, 'Ligado', 'klein-beschr', 'end'); BT.text(s, 190, 150, 'Desligado', 'klein-beschr', 'end');
          BT.draht(s, [[260, 100], [300, 100]]);
          BT.zweipol(s, 'R', 300, 100, 400, 100, { halb: 30, hilfeText: () => `R = ${BT.fmt(c.p.R, 'Ω')} limita a corrente final a V₀/R = ${BT.fmt(c.p.U0 / c.p.R, 'A')} e, com L, define a constante de tempo τ = L/R.` }); BT.text(s, 350, 85, 'R', 'beschr');
          BT.draht(s, [[400, 100], [420, 100], [420, 220], [440, 220]]);
          BT.draht(s, [[680, 220], [720, 220], [720, 330], [80, 330]]);
          c.feld = feldlinien(s, 560, 220, 150, 50, 3);
          c.feld.classList.add('deko');
          BT.hilfe(wicklung(s, 440, 680, 220, 26, 12), 'Bobina com núcleo de ferro', () => `Espiras de fio de cobre (marrom) em volta de um núcleo de ferro (cinza), que reforça o campo magnético. L = ${BT.fmt(c.p.L, 'H')}, corrente agora ${BT.fmt(c.i, 'A')}, tensão induzida ${BT.fmt(c.uL, 'V')}.`);
          // Der Strom fließt durch die Spule von links nach rechts; die vorderen (gezeichneten)
          // Windungen laufen dabei nach oben. Rechte-Hand-Regel ⇒ Nordpol links, Südpol rechts.
          c.nord = BT.text(s, 405, 205, '', 'beschr'); c.sued = BT.text(s, 705, 205, '', 'beschr');
          // unter den Feldlinien, sonst läuft eine Feldlinie durch die Beschriftung
          BT.text(s, 560, 352, 'Bobina com núcleo de ferro', 'klein-beschr');
          c.f = new BT.Fluss(s, 'M80,330 L720,330 L720,220 L680,220 L440,220 L420,220 L420,100 L260,100 L200,70 L80,70 L80,110', 40);
          c.f2 = new BT.Fluss(s, 'M200,330 L720,330 L720,220 L680,220 L440,220 L420,220 L420,100 L260,100 L200,130 L200,330', 36);
          c.ind = BT.text(s, 580, 105, '', 'beschr');   // über den Feldlinien (bei y = 160 lief eine Feldlinie hindurch)
          c.graph = new BT.Zeitgraph(s, { x: 80, y: 380, b: 680, h: 120, spanne: 12, ymin: -12, ymax: 12, ymaxText: '+12', yminText: '−12',
            kurven: [{ klasse: 'kurve1', name: 'Corrente i (·R, em V)' }, { klasse: 'kurve2', name: 'Tensão induzida v_L' }] });
        },
        aenderung(c) {
          c.hebel.setAttribute('y2', c.p.ein ? 72 : 128);
          BT.setText(c.uText, BT.fmt(c.p.U0, 'V'));
        },
        update(c, dt) {
          const { U0, R, L } = c.p, Uq = c.p.ein ? U0 : 0, dtr = dt / 10, n = 10;
          for (let k = 0; k < n; k++) { c.uL = Uq - c.i * R; c.i += c.uL / L * dtr / n; }
          const Imax = 12 / 10;
          const anteil = BT.clamp(Math.abs(c.i) / Imax * 2.5, 0, 1);
          c.feld.setAttribute('opacity', anteil.toFixed(2));
          c.feld.querySelectorAll('ellipse').forEach((e, k) => e.setAttribute('stroke-dashoffset', (-(c.t * 40 * anteil) - k * 6).toFixed(1)));
          BT.setText(c.nord, Math.abs(c.i) > 0.005 ? 'N' : ''); BT.setText(c.sued, Math.abs(c.i) > 0.005 ? 'S' : '');
          c.f.sichtbar(c.p.ein); c.f2.sichtbar(!c.p.ein);
          const v = BT.vAusStrom(c.i, 0.05);
          c.f.setV(c.p.ein ? v : 0); c.f2.setV(c.p.ein ? 0 : v);
          c.f.step(dt); c.f2.step(dt);
          BT.setText(c.ind, Math.abs(c.uL) > 0.3 ? (c.p.ein ? 'A indução freia a subida' : 'A indução mantém a corrente') : '');
          c.graph.add(c.t, [c.i * R, c.uL]);
          c.anzeige('Corrente i', BT.fmt(c.i, 'A'));
          c.anzeige('Tensão induzida v_L', BT.fmt(c.uL, 'V'));
          c.anzeige('Constante de tempo τ = L/R', BT.fmt(L / R, 's'));
          c.anzeige('Corrente final V₀/R', BT.fmt(U0 / R, 'A'));
          c.anzeige('Energia E = ½·L·i²', BT.fmt(0.5 * L * c.i * c.i, 'J'));
        },
      },
      {
        titel: 'Circuito LC: a energia oscila entre o capacitor e o indutor',
        beschreibung: 'O capacitor é carregado e depois ligado ao indutor. A carga vai e volta, e os campos elétrico e magnético se alternam. O resistor amortece a oscilação. <i>Câmera lenta: 500×.</i>',
        viewBox: '0 0 800 520',
        regler: [
          { id: 'L', label: 'Indutância L', min: 0.01, max: 0.1, schritt: 0.001, wert: 0.05, einheit: 'H' },
          { id: 'C', label: 'Capacitância C', min: 10e-6, max: 100e-6, schritt: 1e-6, wert: 47e-6, einheit: 'F' },
          { id: 'R', label: 'Resistor de amortecimento R', min: 0, max: 20, schritt: 0.5, wert: 2, einheit: 'Ω' },
          { id: 'start', label: 'Reiniciar oscilação', typ: 'knopf', text: 'Carregar o capacitor' },
        ],
        setup(c) {
          const s = c.svg; c.u = 10; c.i = 0;
          // Schleife: Kondensator links, Spule rechts
          BT.draht(s, [[200, 200], [200, 80], [600, 80], [600, 150]]);
          BT.draht(s, [[200, 240], [200, 330], [600, 330], [600, 290]]);
          BT.zweipol(s, 'R', 340, 330, 460, 330, { halb: 30, hilfe: ['Resistência de perdas R', ''], hilfeText: () => `R = ${BT.fmt(c.p.R, 'Ω')}. Representa as perdas no fio. A cada oscilação, transforma um pouco de energia em calor, e a oscilação vai morrendo. Com R = 0, o circuito oscilaria para sempre.` }); BT.text(s, 400, 360, 'R (perdas)', 'klein-beschr');
          BT.el(s, 'rect', { x: 130, y: 194, width: 140, height: 8, class: 'metall' });
          BT.el(s, 'rect', { x: 130, y: 238, width: 140, height: 8, class: 'metall' });
          BT.hilfe(BT.treffer(s, 125, 160, 150, 115), 'Capacitor C', () => `C = ${BT.fmt(c.p.C, 'F')}. Armazena a energia no campo elétrico entre as placas. Tensão agora: ${BT.fmt(c.u, 'V')}.`);
          c.efeld = BT.el(s, 'g', { class: 'deko' });
          for (let k = 0; k < 6; k++) BT.el(c.efeld, 'line', { x1: 145 + k * 22, y1: 205, x2: 145 + k * 22, y2: 235, class: 'feldlinie' });
          c.plus = []; c.minus = [];
          for (let k = 0; k < 6; k++) {
            c.plus.push(BT.text(s, 145 + k * 22, 188, '', 'gross-beschr'));
            c.minus.push(BT.text(s, 145 + k * 22, 268, '', 'gross-beschr'));
          }
          BT.text(s, 280, 226, 'Capacitor C', 'klein-beschr', 'start');
          c.bfeld = BT.el(s, 'g', { opacity: 0 });
          for (let k = 0; k < 3; k++) BT.el(c.bfeld, 'ellipse', { cx: 600, cy: 220, rx: 50 + k * 30, ry: 110 + k * 22, class: 'magnetlinie', 'stroke-dasharray': '10 8' });
          const g = BT.el(s, 'g', { transform: 'rotate(90 600 220)' });
          BT.hilfe(g, 'Indutor L', () => `L = ${BT.fmt(c.p.L, 'H')}. Armazena a energia no campo magnético (linhas verdes). Corrente agora: ${BT.fmt(c.i, 'A')}.`);
          wicklung(g, 530, 670, 220, 24, 8);
          BT.text(s, 470, 226, 'Indutor L', 'klein-beschr', 'end');   // links neben den Feldlinien
          c.f = new BT.Fluss(s, 'M200,240 L200,330 L600,330 L600,290 L600,150 L600,80 L200,80 L200,200', 34);
          // Energiebalken
          BT.text(s, 735, 70, 'Energia', 'klein-beschr');
          BT.el(s, 'rect', { x: 715, y: 80, width: 18, height: 200, class: 'graph-flaeche' });
          BT.el(s, 'rect', { x: 740, y: 80, width: 18, height: 200, class: 'graph-flaeche' });
          c.wc = BT.el(s, 'rect', { x: 715, y: 80, width: 18, height: 0, style: 'fill:var(--feld)' });
          c.wl = BT.el(s, 'rect', { x: 740, y: 80, width: 18, height: 0, style: 'fill:var(--magnet)' });
          BT.hilfe(BT.treffer(s, 710, 60, 55, 245), 'Barras de energia', 'À esquerda (roxo): energia no campo elétrico do capacitor. À direita (verde): energia no campo magnético do indutor. A soma se mantém; só o resistor retira energia.');
          BT.text(s, 724, 298, 'E_C', 'klein-beschr'); BT.text(s, 749, 298, 'E_L', 'klein-beschr');
          c.graph = new BT.Zeitgraph(s, { x: 80, y: 385, b: 680, h: 115, spanne: 8, ymin: -11, ymax: 11, ymaxText: '+', yminText: '−',
            kurven: [{ klasse: 'kurve1', name: 'Tensão v_C' }, { klasse: 'kurve3', name: 'Corrente i (em escala)' }] });
        },
        aenderung(c, was) {
          if (was === 'start') { c.u = 10; c.i = 0; c.graph.leeren(); }
        },
        update(c, dt) {
          const { L, C, R } = c.p, n = 40, h = dt / 500 / n;
          for (let k = 0; k < n; k++) { c.i += (c.u - R * c.i) / L * h; c.u -= c.i / C * h; }
          const Z = Math.sqrt(L / C), f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
          const W0 = 0.5 * C * 100, Wc = 0.5 * C * c.u * c.u, Wl = 0.5 * L * c.i * c.i;
          c.wc.setAttribute('y', 280 - 200 * Wc / W0); c.wc.setAttribute('height', 200 * Wc / W0);
          c.wl.setAttribute('y', 280 - 200 * Wl / W0); c.wl.setAttribute('height', 200 * Wl / W0);
          const a = BT.clamp(Math.abs(c.u) / 10, 0, 1);
          c.efeld.setAttribute('opacity', a.toFixed(2));
          const n6 = Math.round(a * 6);
          c.plus.forEach((t, k) => { t.textContent = k < n6 ? (c.u > 0 ? '+' : '−') : ''; t.style.fill = c.u > 0 ? 'var(--loch)' : 'var(--elektron)'; });
          c.minus.forEach((t, k) => { t.textContent = k < n6 ? (c.u > 0 ? '−' : '+') : ''; t.style.fill = c.u > 0 ? 'var(--elektron)' : 'var(--loch)'; });
          c.bfeld.setAttribute('opacity', BT.clamp(Math.abs(c.i) * Z / 10, 0, 1).toFixed(2));
          // Elektronen fließen entgegen der technischen Stromrichtung (i > 0: technisch im Uhrzeigersinn oben nach rechts)
          c.f.setV(-160 * c.i * Z / 10); c.f.step(dt);
          c.graph.add(c.t, [c.u, c.i * Z]);
          c.anzeige('Frequência de ressonância f₀', BT.fmt(f0, 'Hz'));
          c.anzeige('Período T (real)', BT.fmt(1 / f0, 's'));
          c.anzeige('Tensão v_C', BT.fmt(c.u, 'V'));
          c.anzeige('Corrente i', BT.fmt(c.i, 'A'));
          c.anzeige('Energia no campo elétrico', Math.round(100 * Wc / W0) + '%');
          c.anzeige('Energia no campo magnético', Math.round(100 * Wl / W0) + '%');
        },
      },
    ],
  });
})();
