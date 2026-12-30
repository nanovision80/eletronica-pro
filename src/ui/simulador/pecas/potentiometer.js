import { BT } from '../nucleo.js';

/* Bauteil: Potentiometer */
(() => {
  const RPOT = 10000, UE = 10;

  BT.register({
    id: 'potentiometer',
    name: 'Potenciômetro',
    symbol(svg) {
      BT.zweipol(svg, 'R', 15, 60, 145, 60, { halb: 32 });
      BT.draht(svg, [[80, 18], [80, 46]]);
      BT.el(svg, 'path', { d: 'M 73 40 L 80 52 L 87 40 Z', class: 'pfeilspitze' });
      BT.text(svg, 100, 24, 'S', 'beschr');
    },
    sims: [
      {
        titel: 'Divisor de tensão: sem carga e com carga',
        beschreibung: 'Gire o botão (posição do cursor). A cor da trilha mostra a tensão: vermelho = 10 V, azul = 0 V. Ligue uma carga e compare a tensão de saída com o valor ideal.',
        viewBox: '0 0 800 520',
        regler: [
          { id: 'a', label: 'Posição do cursor', min: 0, max: 1, schritt: 0.005, wert: 0.6, format: v => Math.round(v * 100) + '%' },
          { id: 'RL', label: 'Carga na saída', typ: 'auswahl', wert: 'nenhuma', optionen: [['nenhuma', 'sem carga'], ['100000', 'R_L = 100 kΩ'], ['10000', 'R_L = 10 kΩ'], ['1000', 'R_L = 1 kΩ']] },
        ],
        setup(c) {
          const s = c.svg;
          BT.zweipol(s, 'bat', 80, 120, 80, 320, { hilfeText: 'Fornece 10 V às duas pontas da trilha resistiva.' }); BT.text(s, 40, 225, '10 V', 'beschr');
          BT.draht(s, [[80, 120], [80, 80], [180, 80], [180, 200], [200, 200]]);
          BT.draht(s, [[560, 200], [580, 200], [580, 380], [80, 380], [80, 320]]);
          c.bahn = [];
          for (let i = 0; i < 36; i++) c.bahn.push(BT.el(s, 'rect', { x: 200 + i * 10, y: 188, width: 10.5, height: 24 }));
          // Anschlüsse A und E der Bahn melden, damit die Zuleitungen dort sauber enden
          const bahnRahmen = BT.el(s, 'rect', { x: 200, y: 188, width: 360, height: 24, fill: 'none', class: 'draht' });
          BT.anschluss(bahnRahmen, 200, 200); BT.anschluss(bahnRahmen, 560, 200);
          BT.hilfe(BT.treffer(s, 200, 186, 360, 28), 'Trilha resistiva (10 kΩ)', () => `A tensão cai por igual ao longo da trilha, de 10 V (vermelho, à esquerda) a 0 V (azul, à direita). O cursor divide a trilha em R₁ = ${BT.fmt((1 - c.p.a) * RPOT, 'Ω')} e R₂ = ${BT.fmt(c.p.a * RPOT, 'Ω')}.`);
          BT.text(s, 200, 235, '1 (10 V)', 'klein-beschr', 'start'); BT.text(s, 560, 235, '3 (0 V)', 'klein-beschr', 'end');
          BT.text(s, 380, 258, 'Trilha resistiva de 10 kΩ', 'klein-beschr');
          c.lastG = BT.el(s, 'g');
          c.dyn = BT.el(s, 'g');
          // Messgerät (unter der Bahn – rechts daneben liegt bei Last der Lastwiderstand R_L)
          BT.hilfe(BT.el(s, 'rect', { x: 400, y: 280, width: 150, height: 62, rx: 8, class: 'graph-flaeche' }), 'Voltímetro', 'Mede a tensão de saída V_saída entre o cursor e o terra.');
          BT.text(s, 475, 300, 'Saída V_saída', 'klein-beschr');
          c.uaText = BT.text(s, 475, 331, '', 'gross-beschr');
          // Drehknopf
          BT.hilfe(BT.el(s, 'circle', { cx: 110, cy: 450, r: 40, class: 'symbol' }), 'Botão giratório', () => `Em um potenciômetro real, o eixo gira cerca de 270°. Posição agora: ${Math.round(c.p.a * 100)}%. Ajuste pelo controle “Posição do cursor”.`);
          c.zeiger = BT.el(s, 'line', { x1: 110, y1: 450, x2: 110, y2: 416, class: 'draht dick' });
          BT.text(s, 110, 508, 'Botão giratório', 'klein-beschr');
          c.kl = new BT.Kennlinie(s, { x: 240, y: 405, b: 330, h: 95, xmin: 0, xmax: 1, ymin: 0, ymax: 10, xname: 'Posição', yname: 'V_saída', titel: '', fn: x => 10 * x });
          c.ideal = BT.el(c.kl.g, 'line', { x1: c.kl.xp(0), y1: c.kl.yp(0), x2: c.kl.xp(1), y2: c.kl.yp(10), class: 'kurve kurve2', 'stroke-dasharray': '6 5' });
          BT.text(s, 590, 430, 'ideal (sem carga)', 'legende kurve2', 'start');
          BT.text(s, 590, 450, 'com carga', 'legende kurve1', 'start');
          c.f = [];
        },
        aenderung(c) {
          const a = c.p.a, RL = c.p.RL === 'nenhuma' ? Infinity : parseFloat(c.p.RL);
          const teiler = (x) => {
            const R2 = x * RPOT, R1 = RPOT - R2;
            const R2p = isFinite(RL) ? (R2 * RL) / (R2 + RL || 1) : R2;
            return R1 + R2p > 0 ? UE * R2p / (R1 + R2p) : 0;
          };
          const Ua = teiler(a), R2 = a * RPOT, R1 = RPOT - R2;
          c.ua = Ua;
          const IL = isFinite(RL) ? Ua / RL : 0;
          const Ib = R2 > 1e-6 ? Ua / R2 : UE / RPOT; // Strom durch R₂ (S–E)
          const It = R2 > 1e-6 ? Ib + IL : UE / RPOT;  // Gesamtstrom durch R₁
          c.kl.setFn(teiler); c.kl.setPunkt(a, Ua);
          // Potential entlang der Bahn
          c.bahn.forEach((r, i) => {
            const pos = (i + 0.5) / 36; // 0 = A, 1 = E
            const u = pos <= 1 - a ? UE - (UE - Ua) * (pos / Math.max(1 - a, 1e-6)) : Ua * (1 - (pos - (1 - a)) / Math.max(a, 1e-6));
            const t = BT.clamp(u / UE, 0, 1);
            r.setAttribute('fill', `rgb(${Math.round(59 + 180 * t)},${Math.round(130 - 62 * t)},${Math.round(246 - 178 * t)})`);
          });
          const xw = 200 + (1 - a) * 360;
          c.dyn.remove(); c.dyn = BT.el(c.svg, 'g');
          const d = c.dyn;
          const pfeil = BT.hilfe(BT.el(d, 'path', { d: `M ${xw - 8} 170 L ${xw} 186 L ${xw + 8} 170 Z`, class: 'pfeilspitze' }), 'Cursor', () => `Desliza sobre a trilha e capta a tensão daquele ponto: V_saída = ${BT.fmt(c.ua, 'V')}.`);
          BT.anschluss(pfeil, xw, 172);   // hier setzt die Schleiferleitung an
          BT.draht(d, [[xw, 172], [xw, 140], [680, 140], [680, 160]]);
          // Beschriftung an fester Stelle über der waagerechten Schleiferleitung:
          // wandert sie mit dem Schleifer, läuft bei kleinen Stellungen eine Leitung hindurch.
          BT.knoten(d, 680, 140); BT.text(d, 620, 132, 'Cursor (2)', 'klein-beschr');
          BT.knoten(d, 680, 380);
          if (isFinite(RL)) {
            BT.zweipol(d, 'R', 680, 160, 680, 380, { halb: 40, hilfe: ['Resistor de carga R_L', ''], hilfeText: () => `R_L = ${BT.fmt(RL, 'Ω')}. Fica em paralelo com R₂ e puxa a tensão de saída para baixo do valor ideal. Regra prática: R_L pelo menos 10× maior que o potenciômetro.` });
            BT.text(d, 700, 330, 'R_L', 'beschr', 'start');
          } else {
            BT.el(d, 'circle', { cx: 680, cy: 160, r: 4, class: 'knoten' });
            BT.el(d, 'circle', { cx: 680, cy: 360, r: 4, class: 'knoten' });
            BT.draht(d, [[680, 360], [680, 380]]);
          }
          BT.draht(d, [[580, 380], [680, 380]]);
          c.f = [
            new BT.Fluss(d, 'M80,320 L80,380 L580,380', 14),
            new BT.Fluss(d, `M580,380 L580,200 L${xw},200`, 10),
            new BT.Fluss(d, `M${xw},200 L200,200 L180,200 L180,80 L80,80 L80,120`, 18),
          ];
          c.f[0].setV(BT.vAusStrom(It, 1e-3)); c.f[1].setV(BT.vAusStrom(Ib, 1e-3)); c.f[2].setV(BT.vAusStrom(It, 1e-3));
          if (isFinite(RL)) { const fl = new BT.Fluss(d, `M580,380 L680,380 L680,140 L${xw},140 L${xw},186`, 14); fl.setV(BT.vAusStrom(IL, 1e-3)); c.f.push(fl); }
          const w = (-135 + (1 - a) * 270) * Math.PI / 180;
          c.zeiger.setAttribute('x2', 110 + 34 * Math.sin(w)); c.zeiger.setAttribute('y2', 450 - 34 * Math.cos(w));
          BT.setText(c.uaText, BT.fmt(Ua, 'V', 3));
          c.anzeige('Saída V_saída', BT.fmt(Ua, 'V', 3));
          c.anzeige('Ideal (sem carga)', BT.fmt(UE * a, 'V', 3));
          c.anzeige('R₁ (1–2)', BT.fmt(R1, 'Ω')); c.anzeige('R₂ (2–3)', BT.fmt(R2, 'Ω'));
          c.anzeige('Corrente em R₁', BT.fmt(It, 'A'));
          c.anzeige('Corrente na carga', BT.fmt(IL, 'A'));
          const fehler = a > 0.001 ? (1 - Ua / (UE * a)) * 100 : 0;
          c.anzeige('Desvio causado pela carga', fehler.toFixed(1).replace('.', ',') + '%', fehler > 10);
        },
        update(c, dt) { c.f.forEach(f => f.step(dt)); },
      },
    ],
  });
})();
