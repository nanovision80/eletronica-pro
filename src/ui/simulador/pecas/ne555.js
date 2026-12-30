import { BT } from '../nucleo.js';

/* Bauteil: Timer NE555 */
(() => {
  const UB = 9;                      // Betriebsspannung in der Animation
  BT.register({
    id: 'ne555', name: 'Temporizador NE555',
    suchwoerter: ['555', 'ne555', 'timer', 'blinker', 'multivibrator', 'takt', 'astabil', 'monoflop', 'zeitgeber', 'pwm'],
    symbol(svg) {
      BT.el(svg, 'rect', { x: 36, y: 16, width: 68, height: 68, rx: 6, class: 'symbol' });
      BT.text(svg, 70, 46, '555', 'beschr');
      BT.text(svg, 70, 66, 'IC', 'klein-beschr');
      BT.draht(svg, [[36, 32], [16, 32]]); BT.draht(svg, [[36, 50], [16, 50]]); BT.draht(svg, [[36, 68], [16, 68]]);
      BT.draht(svg, [[104, 50], [124, 50]]);
    },
    sims: [{
      titel: 'NE555 no modo astável: o pisca-pisca',
      beschreibung: 'A tensão do capacitor vai e volta entre ⅓ e ⅔ da alimentação. Mude R₁, R₂ e C e veja a frequência e o ciclo de trabalho acompanharem. A tensão de alimentação não influi.',
      viewBox: '0 0 800 500',
      regler: [
        { id: 'R1', label: 'R_1 (só na carga)', min: 1000, max: 100000, schritt: 1000, wert: 10000, einheit: 'Ω' },
        { id: 'R2', label: 'R_2 (carga e descarga)', min: 1000, max: 220000, schritt: 1000, wert: 47000, einheit: 'Ω' },
        { id: 'C', label: 'Capacitor', typ: 'auswahl', wert: '1e-5',
          optionen: [['1e-7', '100 nF'], ['1e-6', '1 µF'], ['1e-5', '10 µF'], ['4.7e-5', '47 µF']] },
      ],
      setup(c) {
        const s = c.svg; c.uc = 0; c.hoch = true;
        // Versorgung
        BT.zweipol(s, 'bat', 60, 150, 60, 300, { hilfeText: 'Alimentação de 9 V. A frequência não depende dela.' });
        BT.text(s, 26, 230, '9 V', 'beschr');
        BT.draht(s, [[60, 150], [60, 70], [390, 70], [390, 110]]);   // Versorgung an den oberen Rand des ICs
        BT.draht(s, [[60, 300], [60, 380], [300, 380]]);
        // IC
        BT.el(s, 'rect', { x: 300, y: 110, width: 180, height: 230, rx: 10, class: 'symbol' });
        BT.text(s, 390, 150, 'NE555', 'gross-beschr');
        BT.hilfe(BT.treffer(s, 300, 110, 180, 230), 'NE555 por dentro',
          () => `Três resistores iguais dividem os 9 V em terços: ${BT.fmt(UB / 3, 'V')} e ${BT.fmt(2 * UB / 3, 'V')}. Dois comparadores comparam a tensão do capacitor com esses valores e comandam um flip-flop.`);
        // Innenleben andeuten: Teilerkette
        for (let i = 0; i < 3; i++) BT.el(s, 'rect', { x: 318, y: 175 + i * 44, width: 16, height: 34, rx: 3, class: 'symbol' });
        BT.text(s, 326, 170, '⅓', 'klein-beschr');
        BT.hilfe(BT.treffer(s, 310, 168, 34, 140), 'Cadeia de resistores',
          'Três resistores iguais, que costumam ser citados como origem do nome 555. Eles criam os limiares de ⅓ e ⅔ da alimentação.');
        c.komp1 = BT.el(s, 'path', { d: 'M 356 180 L 356 220 L 396 200 Z', class: 'symbol' });
        c.komp2 = BT.el(s, 'path', { d: 'M 356 248 L 356 288 L 396 268 Z', class: 'symbol' });
        BT.text(s, 420, 204, '⅔', 'klein-beschr'); BT.text(s, 420, 272, '⅓', 'klein-beschr');
        BT.hilfe(BT.treffer(s, 350, 174, 60, 52), 'Comparador de cima',
          () => `Compara com ${BT.fmt(2 * UB / 3, 'V')}. Acima disso, a saída desliga e o capacitor se descarrega.`);
        BT.hilfe(BT.treffer(s, 350, 242, 60, 52), 'Comparador de baixo',
          () => `Compara com ${BT.fmt(UB / 3, 'V')}. Abaixo disso, a saída volta a ligar.`);
        // Zeitglied links
        BT.draht(s, [[150, 70], [150, 110]]);
        BT.knoten(s, 150, 70);
        BT.zweipol(s, 'R', 150, 110, 150, 160, { halb: 18, hilfe: ['R_1', ''],
          hilfeText: () => `R_1 = ${BT.fmt(c.p.R1, 'Ω')}. Atua só na carga.` });
        BT.draht(s, [[150, 160], [150, 190]]);
        BT.knoten(s, 150, 190);
        BT.draht(s, [[150, 190], [300, 190]]);              // zum Entladeanschluss
        BT.text(s, 228, 184, 'descarga', 'klein-beschr');
        BT.zweipol(s, 'R', 150, 190, 150, 250, { halb: 18, hilfe: ['R_2', ''],
          hilfeText: () => `R_2 = ${BT.fmt(c.p.R2, 'Ω')}. Atua na carga e na descarga.` });
        BT.draht(s, [[150, 250], [150, 280]]);
        BT.knoten(s, 150, 280);
        BT.draht(s, [[150, 280], [300, 280]]);              // zu Trigger und Schwellwert
        BT.text(s, 232, 274, 'limiar', 'klein-beschr');
        BT.zweipol(s, 'C', 150, 280, 150, 380, { halb: 24, hilfe: ['Capacitor de tempo', ''],
          hilfeText: () => `C = ${BT.fmt(parseFloat(c.p.C), 'F')}. Carregado agora com ${BT.fmt(c.uc, 'V')}.` });
        BT.knoten(s, 150, 380);
        // Ausgang mit LED
        BT.draht(s, [[480, 200], [560, 200]]);
        BT.text(s, 520, 192, 'saída', 'klein-beschr');
        BT.zweipol(s, 'R', 560, 200, 620, 200, { halb: 16, hilfe: ['Resistor em série de 470 Ω', ''],
          hilfeText: 'Limita a corrente do LED a cerca de 15 mA.' });
        const led = BT.zweipol(s, 'LED', 620, 200, 620, 300, { halb: 22, hilfe: ['LED na saída', ''],
          hilfeText: () => `Acende enquanto a saída está em nível alto. Agora: ${c.hoch ? 'aceso' : 'apagado'}.` });
        c.ledSym = led.sym.querySelector('path');
        BT.draht(s, [[620, 300], [620, 380], [300, 380]]);
        BT.draht(s, [[390, 340], [390, 380]]);
        BT.knoten(s, 390, 380);
        c.ausText = BT.text(s, 640, 60, '', 'beschr');
        c.graph = new BT.Zeitgraph(s, { x: 80, y: 414, b: 680, h: 64, spanne: 0.5, ymin: 0, ymax: 10, ymaxText: '9 V', yminText: '0',
          titel: 'Capacitor e saída',
          kurven: [{ klasse: 'kurve1', name: 'Capacitor' }, { klasse: 'kurve2', name: 'saída' }] });
      },
      aenderung(c) {
        const C = parseFloat(c.p.C);
        c.tHigh = 0.693 * (c.p.R1 + c.p.R2) * C;
        c.tLow = 0.693 * c.p.R2 * C;
        c.f = 1 / (c.tHigh + c.tLow);
        c.tast = c.tHigh / (c.tHigh + c.tLow);
        c.graph.spanne = Math.max(0.5, 3 / c.f);   // a janela mostra ao menos três períodos
      },
      update(c, dt) {
        const C = parseFloat(c.p.C);
        const n = 12, h = dt / n;
        for (let k = 0; k < n; k++) {
          if (c.hoch) {
            const ziel = UB;
            c.uc += (ziel - c.uc) * h / ((c.p.R1 + c.p.R2) * C);
            if (c.uc >= 2 * UB / 3) c.hoch = false;
          } else {
            c.uc += (0 - c.uc) * h / (c.p.R2 * C);
            if (c.uc <= UB / 3) c.hoch = true;
          }
          const tk = c.t - dt + (k + 1) * h;
          if (k < n - 1 && tk - (c.graph.daten.at(-1)?.[0] ?? -1) > c.graph.spanne / 400) c.graph.daten.push([tk, [c.uc, c.hoch ? UB : 0]]);
        }
        c.graph.add(c.t, [c.uc, c.hoch ? UB : 0]);
        BT.leuchte(c.ledSym, [239, 68, 68], c.f > 8 ? c.tast : c.hoch ? 1 : 0.05)   /* acima de 8 Hz o olho vê o brilho médio */;
        c.komp1.style.fill = !c.hoch ? '#22c55e' : '';
        c.komp2.style.fill = c.hoch ? '#22c55e' : '';
        BT.setText(c.ausText, c.hoch ? 'Saída em nível alto: LED aceso'
          : 'Saída em nível baixo: capacitor descarregando');
        c.anzeige('Tensão no capacitor', BT.fmt(c.uc, 'V'));
        c.anzeige('Limiares', BT.fmt(UB / 3, 'V') + ' / ' + BT.fmt(2 * UB / 3, 'V'));
        c.anzeige('Estado', c.hoch ? 'carregando (alto)' : 'descarregando (baixo)', c.hoch);
        c.anzeige('Frequência', BT.fmt(c.f, 'Hz'));
        c.anzeige('Período', BT.fmt(1 / c.f, 's'));
        c.anzeige('Tempo em nível alto', BT.fmt(c.tHigh, 's'));
        c.anzeige('Tempo em nível baixo', BT.fmt(c.tLow, 's'));
        c.anzeige('Ciclo de trabalho', Math.round(c.tast * 100) + '%', c.tast > 0.9);
      },
    }],
  });
})();
