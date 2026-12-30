import { BT } from '../nucleo.js';

/* Bauteil: Kondensator */
(() => {
  BT.register({
    id: 'kondensator',
    name: 'Capacitor',
    symbol(svg) {
      BT.zweipol(svg, 'C', 15, 50, 145, 50, { halb: 30 });
      BT.text(svg, 80, 24, 'C', 'beschr');
    },
    sims: [
      {
        titel: 'Carga e descarga por um resistor (circuito RC)',
        beschreibung: 'Alterne entre carregar e descarregar. Observe as placas se carregando, o campo elétrico crescendo e a tensão e a corrente variando de forma exponencial.',
        viewBox: '0 0 800 520',
        regler: [
          { id: 'laden', label: 'Chave', typ: 'schalter', wert: true, an: 'Carregar', aus: 'Descarregar' },
          { id: 'U0', label: 'Tensão da bateria V₀', min: 1, max: 12, schritt: 0.5, wert: 9, einheit: 'V' },
          { id: 'R', label: 'Resistor R', min: 1000, max: 10000, schritt: 100, wert: 4700, einheit: 'Ω' },
          { id: 'C', label: 'Capacitância C', min: 100e-6, max: 1000e-6, schritt: 10e-6, wert: 470e-6, einheit: 'F' },
        ],
        setup(c) {
          const s = c.svg;
          c.uc = 0;
          BT.zweipol(s, 'bat', 80, 110, 80, 330, { hilfeText: () => `Fornece V₀ = ${BT.fmt(c.p.U0, 'V')}. Na carga, ela empurra elétrons para a placa de baixo e retira da placa de cima.` });
          c.uText = BT.text(s, 40, 225, '', 'beschr');
          BT.draht(s, [[80, 110], [80, 70], [200, 70]]);
          BT.draht(s, [[200, 130], [200, 330]]);
          BT.draht(s, [[80, 330], [600, 330], [600, 232]]);
          BT.knoten(s, 200, 330);
          BT.el(s, 'circle', { cx: 200, cy: 70, r: 4, class: 'knoten' });
          BT.el(s, 'circle', { cx: 200, cy: 130, r: 4, class: 'knoten' });
          BT.el(s, 'circle', { cx: 260, cy: 100, r: 4, class: 'knoten' });
          c.hebel = BT.el(s, 'line', { x1: 260, y1: 100, x2: 202, y2: 72, class: 'draht dick' });
          BT.hilfe(BT.treffer(s, 185, 55, 85, 85), 'Chave', () => `Agora em “${c.p.laden ? 'Carregar' : 'Descarregar'}”. Carregar: a bateria está ligada. Descarregar: o capacitor entrega sua carga pelo resistor R. Alterne pelo botão dos controles.`);
          BT.text(s, 190, 62, 'Carregar', 'klein-beschr', 'end'); BT.text(s, 190, 150, 'Descarregar', 'klein-beschr', 'end');
          BT.draht(s, [[260, 100], [330, 100]]);
          BT.zweipol(s, 'R', 330, 100, 470, 100, { halb: 36, hilfeText: () => `R = ${BT.fmt(c.p.R, 'Ω')}. Limita a corrente de carga e descarga. Junto com C, define a constante de tempo τ = R · C = ${BT.fmt(c.p.R * c.p.C, 's')}.` });
          BT.text(s, 400, 85, 'R', 'beschr');
          BT.draht(s, [[470, 100], [600, 100], [600, 188]]);
          // Platten
          BT.el(s, 'rect', { x: 520, y: 182, width: 160, height: 8, class: 'metall' });
          BT.el(s, 'rect', { x: 520, y: 230, width: 160, height: 8, class: 'metall' });
          BT.el(s, 'rect', { x: 520, y: 192, width: 160, height: 36, class: 'oxid', opacity: 0.35 });
          BT.text(s, 700, 214, 'dielétrico', 'klein-beschr', 'start');
          BT.hilfe(BT.treffer(s, 515, 192, 170, 36), 'Dielétrico (isolante)', 'Separa as duas placas. Não passa corrente por ele, mas é aqui que fica o campo elétrico (setas roxas), onde a energia é armazenada.');
          BT.hilfe(BT.treffer(s, 515, 150, 170, 40), 'Placa de cima (eletrodo)', () => `Na carga, os elétrons saem daqui e a placa fica positiva (+). Carga agora: Q = ${BT.fmt(c.p.C * c.uc, 'C')}.`);
          BT.hilfe(BT.treffer(s, 515, 230, 170, 36), 'Placa de baixo (eletrodo)', 'Na carga, os elétrons se acumulam aqui e a placa fica negativa (−).');
          c.feld = BT.el(s, 'g', { opacity: 0 });
          for (let i = 0; i < 7; i++) {
            const x = 535 + i * 22;
            BT.el(c.feld, 'line', { x1: x, y1: 193, x2: x, y2: 226, class: 'feldlinie' });
            BT.el(c.feld, 'path', { d: `M ${x - 4} 220 L ${x} 227 L ${x + 4} 220`, class: 'feldlinie' });
          }
          BT.text(s, 700, 240, 'campo E', 'klein-beschr', 'start');
          c.plus = []; c.minus = [];
          for (let i = 0; i < 8; i++) {
            c.plus.push(BT.text(s, 528 + i * 20, 176, '+', 'gross-beschr'));
            c.minus.push(BT.text(s, 528 + i * 20, 258, '−', 'gross-beschr'));
            c.plus[i].style.fill = 'var(--loch)'; c.minus[i].style.fill = 'var(--elektron)';
          }
          c.fLaden = new BT.Fluss(s, 'M80,330 L600,330 L600,234 M600,186 L600,100 L260,100 L200,70 L80,70 L80,110', 36);
          c.fEntladen = new BT.Fluss(s, 'M600,234 L600,330 L200,330 L200,130 L260,100 L600,100 L600,186', 36);
          c.graph = new BT.Zeitgraph(s, { x: 80, y: 380, b: 680, h: 120, spanne: 20, ymin: 0, ymax: 12, ymaxText: '12 V', yminText: '0',
            kurven: [{ klasse: 'kurve1', name: 'Tensão v_C' }, { klasse: 'kurve2', name: 'Corrente i (em escala)' }] });
        },
        aenderung(c) {
          c.hebel.setAttribute('x2', 202); c.hebel.setAttribute('y2', c.p.laden ? 72 : 128);
          BT.setText(c.uText, BT.fmt(c.p.U0, 'V'));
        },
        update(c, dt) {
          const { U0, R, C } = c.p, tau = R * C, Uq = c.p.laden ? U0 : 0;
          const n = 10; // feinere Integration
          for (let k = 0; k < n; k++) c.uc += (Uq - c.uc) / tau * dt / n;
          const I = (Uq - c.uc) / R;
          const anteil = BT.clamp(c.uc / 12, 0, 1);
          c.plus.forEach((t, i) => t.style.opacity = i < Math.round(anteil * 8 + 0.3) && c.uc > 0.05 ? 1 : 0);
          c.minus.forEach((t, i) => t.style.opacity = i < Math.round(anteil * 8 + 0.3) && c.uc > 0.05 ? 1 : 0);
          c.feld.setAttribute('opacity', anteil.toFixed(2));
          c.fLaden.sichtbar(c.p.laden); c.fEntladen.sichtbar(!c.p.laden);
          const v = BT.vAusStrom(Math.abs(I), 1e-3);
          c.fLaden.setV(c.p.laden ? v : 0); c.fEntladen.setV(c.p.laden ? 0 : v);
          c.fLaden.step(dt); c.fEntladen.step(dt);
          c.graph.add(c.t, [c.uc, Math.abs(I) * R * 0.999]);
          c.anzeige('Tensão v_C', BT.fmt(c.uc, 'V'));
          c.anzeige('Corrente i', BT.fmt(Math.abs(I), 'A'));
          c.anzeige('Constante de tempo τ = R·C', BT.fmt(tau, 's'));
          c.anzeige('Carga Q = C·v', BT.fmt(C * c.uc, 'C'));
          c.anzeige('Energia E = ½·C·v²', BT.fmt(0.5 * C * c.uc * c.uc, 'J'));
          c.anzeige('Nível de carga', U0 > 0 ? Math.round(100 * BT.clamp(c.uc / U0, 0, 1)) + '% de V₀' : '–');
        },
      },
    ],
  });
})();
