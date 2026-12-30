import { BT } from '../nucleo.js';

/* Bauteil: Elektrolytkondensator */
(() => {
  // Rede de 60 Hz. O circuito é de meia onda: o capacitor recebe um pulso por ciclo (o original usava 50 Hz e, no cálculo, 100 Hz).
  const REDE = 60;
  BT.register({
    id: 'elko', name: 'Capacitor eletrolítico',
    suchwoerter: ['elko', 'elektrolyt', 'filtragem', 'polung', 'esr', 'siebelko'],
    symbol(svg) {
      BT.draht(svg, [[15, 50], [66, 50]]); BT.draht(svg, [[80, 50], [145, 50]]);
      BT.el(svg, 'line', { x1: 66, y1: 26, x2: 66, y2: 74, class: 'draht dick' });
      BT.el(svg, 'rect', { x: 76, y: 26, width: 10, height: 48, class: 'symbol gefuellt' });
      BT.text(svg, 50, 22, '+', 'gross-beschr');
    },
    sims: [{
      titel: 'Capacitor de filtro na fonte: de ondas a tensão contínua',
      beschreibung: 'O retificador entrega uma tensão pulsante. O capacitor preenche os intervalos: quanto maior a capacitância e menor a corrente da carga, mais lisa fica a tensão. Sem o capacitor, a ondulação fica inteira. <i>Câmera lenta: 8×.</i>',
      viewBox: '0 0 800 430',
      regler: [
        { id: 'C', label: 'Capacitância', min: 10e-6, max: 4700e-6, schritt: 10e-6, wert: 470e-6, einheit: 'F' },
        { id: 'IL', label: 'Corrente na carga', min: 0.01, max: 1, schritt: 0.01, wert: 0.2, einheit: 'A' },
        { id: 'ein', label: 'Capacitor no circuito', typ: 'schalter', wert: true, an: 'sim', aus: 'não' },
      ],
      setup(c) {
        const s = c.svg; c.u = 0;
        BT.zweipol(s, 'quelle', 70, 110, 70, 270, { wechsel: true, hilfe: ['Secundário do transformador', ''],
          hilfeText: 'Fornece 17 V alternados (pico ≈ 24 V) em 60 Hz, a frequência da rede no Brasil.' });
        BT.text(s, 32, 195, '17 V~', 'beschr');
        BT.draht(s, [[70, 110], [70, 70], [200, 70]]);
        BT.zweipol(s, 'D', 200, 70, 300, 70, { halb: 24,
          hilfeText: 'Retificador: deixa passar só os semiciclos positivos e impede que o capacitor se descarregue de volta no transformador.' });
        BT.draht(s, [[300, 70], [460, 70]]);
        c.elkoG = BT.el(s, 'g'); // Knoten entstehen erst mit dem Elko (siehe aenderung)
        BT.draht(s, [[460, 70], [640, 70], [640, 120]]);
        BT.zweipol(s, 'R', 640, 120, 640, 260, { halb: 36, hilfe: ['Carga', ''],
          hilfeText: () => `O aparelho alimentado, representado por um consumo de ${BT.fmt(c.p.IL, 'A')}.` });
        BT.text(s, 662, 195, 'carga', 'klein-beschr', 'start');
        BT.draht(s, [[640, 260], [640, 310], [70, 310], [70, 270]]);
        // Zeitlupe 8×: eine Netzperiode dauert hier 0,16 s – das Fenster zeigt gut drei Perioden.
        c.graph = new BT.Zeitgraph(s, { x: 80, y: 336, b: 680, h: 72, spanne: 0.5, ymin: 0, ymax: 26, ymaxText: '26 V', yminText: '0',
          kurven: [{ klasse: 'kurve2', name: 'retificador' }, { klasse: 'kurve1', name: 'no capacitor' }] });
      },
      aenderung(c) {
        c.min = c.max = undefined; c.desde = c.t;   // a medição recomeça a cada ajuste
        c.elkoG.remove(); c.elkoG = BT.el(c.svg, 'g');
        if (c.p.ein) {
          const g = c.elkoG;
          // Schaltzeichen: gerade Platte (Anode, +) und gefüllte Platte (Katode) mit kleinem Spalt
          BT.el(g, 'line', { x1: 430, y1: 178, x2: 490, y2: 178, class: 'draht dick' });
          BT.el(g, 'rect', { x: 430, y: 188, width: 60, height: 14, class: 'symbol gefuellt' });
          BT.draht(g, [[460, 70], [460, 178]]); BT.draht(g, [[460, 202], [460, 310]]);
          BT.knoten(g, 460, 70); BT.knoten(g, 460, 310);
          BT.text(g, 412, 172, '+', 'gross-beschr');
          // Ladungsanzeige neben dem Symbol – keine Leitung läuft hindurch
          c.fuell = BT.el(g, 'rect', { x: 522, y: 234, width: 40, height: 0, style: 'fill:var(--akzent);opacity:.5' });
          BT.el(g, 'rect', { x: 522, y: 150, width: 40, height: 84, class: 'symbol', style: 'fill:none' });
          BT.text(g, 542, 144, 'tensão', 'klein-beschr');
          BT.hilfe(BT.treffer(g, 420, 160, 80, 60), 'Capacitor eletrolítico',
            () => `C = ${BT.fmt(c.p.C, 'F')}, carregado agora com ${BT.fmt(c.u, 'V')}. A placa fina com o sinal de mais é o positivo: ligado ao contrário, o capacitor eletrolítico é destruído.`);
        } else {
          BT.text(c.elkoG, 460, 190, 'sem capacitor', 'klein-beschr');
        }
      },
      update(c, dt) {
        const n = 20, h = dt / 8 / n;
        let gleich = 0;
        for (let k = 0; k < n; k++) {
          const t = c.t + k * dt / n;
          gleich = Math.max(0, 24 * Math.sin(2 * Math.PI * REDE * t / 8) - 0.7);
          if (!c.p.ein) c.u = gleich;
          else if (gleich > c.u) c.u = gleich;                       // Diode lädt nach
          else c.u = Math.max(0, c.u - c.p.IL / c.p.C * h);     // Last entlädt
          if (k % 4 === 3 && k < n - 1) c.graph.daten.push([t - dt, [gleich, c.u]]);   // curva lisa mesmo com poucos quadros
        }
        if (c.fuell) { const a = BT.clamp(c.u / 26, 0, 1); c.fuell.setAttribute('y', 234 - 84 * a); c.fuell.setAttribute('height', 84 * a); }
        c.graph.add(c.t, [gleich, c.u]);
        c.min = c.min === undefined || c.t < c.desde + 0.3 ? c.u : Math.min(c.min, c.u);
        c.max = c.max === undefined || c.t < c.desde + 0.3 ? c.u : Math.max(c.max, c.u);
        if (c.t > c.desde + 0.5) {
          c.anzeige('Ondulação (pico a pico)', BT.fmt(c.max - c.min, 'V'), (c.max - c.min) > 3);
          c.anzeige('Menor tensão', BT.fmt(c.min, 'V'));
        }
        c.anzeige('Tensão no capacitor', BT.fmt(c.u, 'V'));
        c.anzeige('Cálculo V_pp ≈ I/(f·C)', c.p.ein ? BT.fmt(c.p.IL / (REDE * c.p.C), 'V') : '–');
        c.anzeige('Energia armazenada', BT.fmt(0.5 * c.p.C * c.u * c.u, 'J'));
      },
    }],
  });
})();
