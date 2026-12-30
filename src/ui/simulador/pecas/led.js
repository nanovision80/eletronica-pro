import { BT } from '../nucleo.js';
import './diode.js';

/* Bauteil: LED (Leuchtdiode) */
(() => {
  const FARBEN = {
    ir: { name: 'Infravermelho (940 nm)', uf: 1.25, rgb: [190, 60, 90], hex: '#be3c5a', material: 'GaAs' },
    rot: { name: 'Vermelho (630 nm)', uf: 1.9, rgb: [239, 68, 68], hex: '#ef4444', material: 'AlGaInP' },
    gelb: { name: 'Amarelo (590 nm)', uf: 2.0, rgb: [250, 204, 21], hex: '#eab308', material: 'AlGaInP' },
    gruen: { name: 'Verde (525 nm)', uf: 2.9, rgb: [34, 197, 94], hex: '#22c55e', material: 'InGaN' },
    blau: { name: 'Azul (470 nm)', uf: 3.1, rgb: [59, 130, 246], hex: '#3b82f6', material: 'InGaN' },
  };
  const IN = 0.02; // Nennstrom 20 mA

  /** LED-Kennlinie: Shockley so skaliert, dass bei U_F genau 20 mA fließen. */
  function ledStrom(U, uf) { return BT.shockley(U - uf, IN, 2) + IN; }
  function ledI(U, uf) { return U <= 0 ? 0 : Math.max(0, ledStrom(U, uf)); }
  /** Arbeitspunkt Ub = I·R + U_D per Bisektion lösen. */
  BT.ledArbeitspunkt = function (Ub, R, uf) {
    let a = 0, b = Math.max(0, Ub);
    for (let k = 0; k < 60; k++) {
      const m = (a + b) / 2;
      if (ledI(m, uf) * R + m > Ub) b = m; else a = m;
    }
    return { U: a, I: ledI(a, uf) };
  };
  BT.LEDFARBEN = FARBEN;

  BT.register({
    id: 'led',
    name: 'LED (diodo emissor de luz)',
    symbol(svg) {
      BT.zweipol(svg, 'LED', 15, 60, 145, 60, { halb: 28 });
      BT.text(svg, 50, 88, 'A', 'beschr'); BT.text(svg, 110, 88, 'K', 'beschr');
    },
    sims: [
      {
        titel: 'LED com resistor em série: corrente, cor e luz',
        beschreibung: 'Escolha a cor, a tensão da bateria e o resistor em série. Abaixo aparece a junção PN: cada recombinação emite um fóton. No gráfico, o ponto de operação fica onde a curva do LED cruza a reta do resistor.',
        viewBox: '0 0 800 480',
        regler: [
          { id: 'farbe', label: 'Cor do LED', typ: 'auswahl', wert: 'rot', optionen: Object.entries(FARBEN).map(([k, v]) => [k, v.name]) },
          { id: 'Ub', label: 'Tensão da bateria V_B', min: 0, max: 12, schritt: 0.1, wert: 5, einheit: 'V' },
          { id: 'R', label: 'Resistor em série R_S', min: 22, max: 1000, schritt: 1, wert: 150, einheit: 'Ω' },
        ],
        setup(c) {
          const s = c.svg;
          BT.zweipol(s, 'bat', 70, 60, 70, 250, { hilfeText: () => `Fornece V_B = ${BT.fmt(c.p.Ub, 'V')}. O LED “gasta” só a sua tensão direta; o resto fica no resistor em série.` });
          c.ubText = BT.text(s, 35, 160, '', 'beschr');
          BT.draht(s, [[70, 60], [70, 40], [150, 40]]);
          BT.zweipol(s, 'R', 150, 40, 300, 40, { halb: 36, hilfe: ['Resistor em série R_S', ''], hilfeText: () => `R_S = ${BT.fmt(c.p.R, 'Ω')}. Sem ele, a corrente no LED cresceria sem limite e o destruiria. Para 20 mA: R_S = (V_B − V_F) / 20 mA.` }); BT.text(s, 225, 28, 'R_S', 'beschr');
          BT.draht(s, [[300, 40], [420, 40], [420, 80]]);
          c.glow = BT.el(s, 'circle', { cx: 420, cy: 150, r: 36, class: 'deko' });
          c.ledG = BT.zweipol(s, 'LED', 420, 80, 420, 220, { halb: 26, hilfeText: () => `${BT.LEDFARBEN[c.p.farbe].name}, material ${BT.LEDFARBEN[c.p.farbe].material}. Corrente agora: ${BT.fmt(c.ap.I, 'A')} com ${BT.fmt(c.ap.U, 'V')}. O brilho cresce com a corrente; corrente nominal de 20 mA.` });
          BT.text(s, 470, 154, 'LED', 'beschr', 'start');
          BT.draht(s, [[420, 220], [420, 250], [70, 250]]);
          c.f = new BT.Fluss(s, 'M70,250 L420,250 L420,220 L420,80 L420,40 L300,40 L150,40 L70,40 L70,60', 30);
          c.urText = BT.text(s, 225, 70, '', 'klein-beschr');
          c.udText = BT.text(s, 470, 175, '', 'klein-beschr', 'start');
          c.pn = new BT.PN(s, { x: 70, y: 330, b: 470, h: 100, photonen: true, n: 26 });
          c.kl = new BT.Kennlinie(s, { x: 600, y: 60, b: 180, h: 200, xmin: -0.4, xmax: 4.2, ymin: -0.003, ymax: 0.05, xname: 'Tensão (V)', yname: 'Corrente (A)', titel: 'Ponto de operação', fn: u => 0 });
          c.gerade = BT.el(c.kl.g, 'line', { class: 'kurve kurve2' });
          c.kl.g.appendChild(c.kl.punkt);
          BT.text(s, 690, 295, 'curva do LED', 'legende kurve1');
          BT.text(s, 690, 312, 'reta do resistor', 'legende kurve2');
        },
        aenderung(c) {
          const F = FARBEN[c.p.farbe], { Ub, R } = c.p;
          const ap = BT.ledArbeitspunkt(Ub, R, F.uf);
          c.ap = ap;
          c.pn.farbe = F.hex;
          c.ledG.sym.querySelector('path').style.fill = F.hex;
          BT.leuchte(c.glow, F.rgb, ap.I / IN);
          c.glow.style.opacity = ap.I > 1e-4 ? 1 : 0;
          BT.setText(c.ubText, BT.fmt(Ub, 'V'));
          BT.setText(c.urText, 'V_R = ' + BT.fmt(ap.I * R, 'V'));
          BT.setText(c.udText, 'V_LED = ' + BT.fmt(ap.U, 'V'));
          c.kl.setFn(u => ledI(u, F.uf));
          c.kl.setPunkt(ap.U, ap.I);
          const xp = v => c.kl.xp(v), yp = v => c.kl.yp(v);
          // Widerstandsgerade von (0, U_B/R) bis (U_B, 0) – nur der Teil innerhalb des Rahmens,
          // sonst läge sie bei kleinem R als waagerechter Strich auf der Oberkante.
          let u1 = 0, i1 = Ub / R;
          if (i1 > c.kl.ymax) { i1 = c.kl.ymax; u1 = Ub - c.kl.ymax * R; }
          const u2 = Math.min(c.kl.xmax, Ub), i2 = (Ub - u2) / R;
          c.gerade.setAttribute('x1', xp(u1)); c.gerade.setAttribute('y1', yp(i1));
          c.gerade.setAttribute('x2', xp(u2)); c.gerade.setAttribute('y2', yp(i2));
          c.pn.setZustand(ap.U - F.uf + 0.7, ap.I);
          c.f.setV(BT.vAusStrom(ap.I, 1e-3));
          const Rideal = (Ub - F.uf) / IN;
          c.anzeige('Corrente no LED I', BT.fmt(ap.I, 'A'), ap.I > 0.03);
          c.anzeige('Brilho', Math.round(100 * BT.clamp(ap.I / IN, 0, 9.99)) + '% de 20 mA');
          c.anzeige('Tensão no LED', BT.fmt(ap.U, 'V'));
          c.anzeige('Potência em R_S', BT.fmt(ap.I * ap.I * R, 'W'));
          c.anzeige('R_S para 20 mA', Rideal > 0 ? BT.fmt(Rideal, 'Ω') : 'V_B baixa demais');
          c.anzeige('Material', F.material);
          if (ap.I > 0.03) c.anzeige('Aviso', 'Sobrecarga: o LED envelhece ou queima!', true);
          else c.anzeige('Aviso', ap.I < 1e-4 ? 'tensão insuficiente: LED apagado' : 'nenhum');
        },
        update(c, dt) { c.pn.step(dt); c.f.step(dt); },
      },
    ],
  });
})();
