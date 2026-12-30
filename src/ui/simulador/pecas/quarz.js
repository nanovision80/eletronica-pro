import { BT } from '../nucleo.js';

/* Bauteil: Schwingquarz */
(() => {
  BT.register({
    id: 'quarz', name: 'Cristal de quartzo',
    suchwoerter: ['quartz', 'oszillator', 'takt', 'piezo', '32768', 'uhrenquarz'],
    symbol(svg) {
      BT.draht(svg, [[15, 50], [58, 50]]); BT.draht(svg, [[102, 50], [145, 50]]);
      BT.el(svg, 'line', { x1: 58, y1: 24, x2: 58, y2: 76, class: 'draht dick' });
      BT.el(svg, 'line', { x1: 102, y1: 24, x2: 102, y2: 76, class: 'draht dick' });
      BT.el(svg, 'rect', { x: 68, y: 22, width: 24, height: 56, class: 'symbol' });
    },
    sims: [{
      titel: 'Ressonância e pulso de um segundo',
      beschreibung: 'Ajuste a excitação para a frequência própria do cristal: só muito perto dela ele vibra com força, e esse é o efeito do seu alto fator Q. À direita, a cadeia de flip-flops divide o sinal até chegar a um pulso por segundo.',
      viewBox: '0 0 800 470',
      regler: [
        { id: 'abw', label: 'Desvio da excitação', min: -200, max: 200, schritt: 1, wert: 0, format: v => (v > 0 ? '+' : '') + v + ' ppm' },
        { id: 'Q', label: 'Fator Q', min: 1000, max: 100000, schritt: 1000, wert: 50000, format: v => BT.fmt(v, '') },
      ],
      setup(c) {
        const s = c.svg; c.phase = 0; c.sek = 0;
        // Quarz als Plättchen zwischen Elektroden
        BT.el(s, 'rect', { x: 120, y: 110, width: 170, height: 120, rx: 10, class: 'glas' });
        c.plaettchen = BT.el(s, 'rect', { x: 178, y: 128, width: 54, height: 84, class: 'symbol' });
        BT.el(s, 'rect', { x: 150, y: 160, width: 28, height: 20, class: 'metall' });
        BT.el(s, 'rect', { x: 232, y: 160, width: 28, height: 20, class: 'metall' });
        BT.hilfe(BT.treffer(s, 115, 105, 180, 130), 'Lâmina de quartzo',
          () => `Cristal de quartzo fino entre dois eletrodos. É piezoelétrico: a tensão o deforma, e a deformação gera tensão. Fator Q = ${BT.fmt(c.p.Q, '')}.`);
        BT.text(s, 205, 258, '32 768 Hz', 'beschr');
        BT.draht(s, [[120, 170], [60, 170], [60, 300], [205, 300]]);
        BT.draht(s, [[290, 170], [350, 170]]);
        // Anregung
        BT.zweipol(s, 'quelle', 205, 300, 205, 360, { wechsel: true, halb: 20, hilfe: ['Excitação', ''],
          hilfeText: () => `Tensão alternada, agora em ${(32768 * (1 + c.p.abw / 1e6)).toFixed(3).replace('.', ',')} Hz. O cristal só vibra com força bem perto da frequência própria.` });
        BT.draht(s, [[205, 360], [350, 360], [350, 170]]);
        // Amplitudenbalken
        BT.el(s, 'rect', { x: 380, y: 90, width: 30, height: 200, class: 'graph-flaeche' });
        c.balken = BT.el(s, 'rect', { x: 380, y: 290, width: 30, height: 0, style: 'fill:var(--akzent)' });
        BT.text(s, 395, 310, 'Amplitude', 'klein-beschr');
        BT.hilfe(BT.treffer(s, 375, 85, 40, 210), 'Força da vibração',
          () => `Mostra a força com que o cristal acompanha a excitação. Com desvio de ${c.p.abw} ppm, são ${Math.round(c.a * 100)}%.`);
        // Teilerkette
        c.led = [];
        for (let i = 0; i < 5; i++) {
          const x = 460 + i * 66;
          BT.el(s, 'rect', { x, y: 120, width: 52, height: 60, rx: 8, class: 'symbol' });
          BT.text(s, x + 26, 157, ':2', 'beschr');
          c.led.push(BT.el(s, 'circle', { cx: x + 26, cy: 200, r: 9, class: 'deko' }));
          BT.hilfe(BT.treffer(s, x, 115, 52, 70), 'Divisor (flip-flop)',
            'Cada estágio reduz a frequência à metade. Quinze estágios transformam 32 768 Hz em exatamente 1 Hz.');
        }
        BT.text(s, 620, 100, '… 15 estágios …', 'klein-beschr');
        BT.draht(s, [[410, 150], [460, 150]]);
        // Die Stufen hängen hintereinander – die Verbindungen dazwischen gehören ins Bild
        for (let i = 0; i < 4; i++) BT.draht(s, [[512 + i * 66, 150], [526 + i * 66, 150]]);
        // Sekundenanzeige
        BT.el(s, 'rect', { x: 600, y: 230, width: 150, height: 70, rx: 10, class: 'graph-flaeche' });
        BT.draht(s, [[770, 180], [770, 216], [725, 216], [725, 230]]);   // Ausgang der letzten Stufe zur Sekundenanzeige
        BT.text(s, 675, 252, '1 pulso/s', 'klein-beschr');
        c.sekText = BT.text(s, 675, 285, '', 'gross-beschr');
        c.graph = new BT.Zeitgraph(s, { x: 80, y: 385, b: 440, h: 60, spanne: 4, ymin: -1.2, ymax: 1.2, ymaxText: '+', yminText: '−',
          kurven: [{ klasse: 'kurve1', name: 'vibração (desacelerada)' }] });
      },
      aenderung(c) {
        // Resonanzkurve: Amplitude hängt von Verstimmung und Güte ab
        const delta = c.p.abw / 1e6;
        c.a = 1 / Math.sqrt(1 + Math.pow(2 * c.p.Q * delta, 2));
      },
      update(c, dt) {
        c.phase += dt * 2.5;
        c.balken.setAttribute('height', (200 * c.a).toFixed(1));
        c.balken.setAttribute('y', (290 - 200 * c.a).toFixed(1));
        const auslenkung = 6 * c.a * Math.sin(c.phase * 6);
        c.plaettchen.setAttribute('width', (54 + auslenkung).toFixed(1));
        c.plaettchen.setAttribute('x', (178 - auslenkung / 2).toFixed(1));
        c.led.forEach((l, i) => {
          const an = Math.sin(c.phase * 6 / Math.pow(2, i + 1)) > 0;
          BT.leuchte(l, [34, 211, 238], an && c.a > 0.1 ? 1 : 0.05);
        });
        c.sek += dt * c.a * (1 + c.p.abw / 1e6);
        BT.setText(c.sekText, Math.floor(c.sek) + ' s');
        c.graph.add(c.t, [c.a * Math.sin(c.phase * 6)]);
        const fehler = c.p.abw * 2.628;  // Sekunden pro Monat je ppm
        c.anzeige('Frequência própria', '32 768 Hz');
        c.anzeige('Excitação', (32768 * (1 + c.p.abw / 1e6)).toFixed(3).replace('.', ',') + ' Hz');
        c.anzeige('Força da vibração', Math.round(c.a * 100) + '%', c.a < 0.3);
        c.anzeige('Fator Q', BT.fmt(c.p.Q, ''));
        c.anzeige('Largura de banda f/Q', BT.fmt(32768 / c.p.Q, 'Hz'));
        const gang = ((fehler >= 0 ? '+' : '') + fehler.toFixed(1).replace('.', ',') + ' s/mês');
        c.anzeige('Erro do relógio', gang);
      },
    }],
  });
})();
