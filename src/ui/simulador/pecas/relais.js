import { BT } from '../nucleo.js';

/* Bauteil: Relais */
(() => {
  const L = 0.1, RSP = 120, U = 12, ZEITLUPE = 300, R_FUNKE = 10000;
  const I_AN = 0.07, I_AB = 0.035; // Anzugs- und Abfallstrom
  const DREH = { x: 450, y: 110 };  // Drehpunkt des Ankers

  BT.register({
    id: 'relais',
    name: 'Relé',
    symbol(svg) {
      BT.el(svg, 'rect', { x: 20, y: 32, width: 44, height: 36, class: 'symbol' });
      BT.el(svg, 'line', { x1: 28, y1: 68, x2: 56, y2: 32, class: 'draht' });
      BT.draht(svg, [[42, 10], [42, 32]]); BT.draht(svg, [[42, 68], [42, 90]]);
      BT.el(svg, 'line', { x1: 64, y1: 50, x2: 100, y2: 50, class: 'draht duenn', 'stroke-dasharray': '4 4' });
      BT.draht(svg, [[120, 90], [120, 70], [104, 38]]);
      BT.draht(svg, [[132, 10], [132, 34], [124, 34]]);
    },
    sims: [
      {
        titel: 'O relé liga uma lâmpada, com e sem diodo de roda livre',
        beschreibung: 'À esquerda, o circuito de controle, com botão e bobina; à direita, o circuito da carga, separado, com a lâmpada. Observe o campo magnético, a armadura e o contato. Retire o diodo de roda livre e desligue o botão: surge um pico de tensão perigoso (faísca). <i>Câmera lenta: 300×.</i>',
        viewBox: '0 0 800 520',
        regler: [
          { id: 'ein', label: 'Botão (controle)', typ: 'schalter', wert: false, an: 'Ligado', aus: 'Desligado' },
          { id: 'diode', label: 'Diodo de roda livre', typ: 'schalter', wert: true, an: 'presente', aus: 'ausente' },
        ],
        setup(c) {
          const s = c.svg; c.i = 0; c.u = 0; c.winkel = -12; c.zu = false; c.spitze = 0;
          // Steuerkreis
          BT.zweipol(s, 'bat', 60, 130, 60, 300, { hilfeText: 'Alimenta o circuito de controle com 12 V.' }); BT.text(s, 30, 220, '12 V', 'beschr', 'end');
          BT.draht(s, [[60, 130], [60, 60], [110, 60]]);
          c.schalter = BT.zweipol(s, 'schalter', 110, 60, 190, 60, { halb: 22, hilfe: ['Botão', ''], hilfeText: () => `Agora ${c.p.ein ? 'fechado' : 'aberto'}. Liga a pequena corrente de controle na bobina. Ao abrir sem o diodo de roda livre, surge uma faísca aqui.` }).g;
          BT.text(s, 150, 40, 'Botão', 'klein-beschr');
          c.funke = BT.el(s, 'path', { d: 'M 165 40 l 8 12 l -6 2 l 10 14 l -14 -10 l 6 -2 z', class: 'funke deko', opacity: 0 });
          BT.draht(s, [[190, 60], [320, 60], [320, 120]]);
          BT.draht(s, [[320, 290], [320, 340], [60, 340], [60, 300]]);
          BT.knoten(s, 320, 60 + 40); BT.knoten(s, 320, 315);
          c.diodeG = BT.el(s, 'g');
          // Spule mit Kern
          c.feld = BT.el(s, 'g', { opacity: 0 });
          for (let k = 0; k < 3; k++) BT.el(c.feld, 'ellipse', { cx: 320, cy: 200, rx: 45 + k * 28, ry: 95 + k * 18, class: 'magnetlinie', 'stroke-dasharray': '8 7' });
          c.feld.classList.add('deko');
          BT.hilfe(BT.el(s, 'rect', { x: 305, y: 120, width: 30, height: 170, class: 'metall' }), 'Bobina com núcleo de ferro', () => `Eletroímã: quando há corrente (agora ${BT.fmt(c.i, 'A')}), o núcleo de ferro se magnetiza e atrai a armadura. Atrai a partir de 70 mA e só solta abaixo de 35 mA.`);
          for (let k = 0; k < 9; k++) BT.el(s, 'path', { d: `M 296 ${136 + k * 17} C 300 ${142 + k * 17}, 340 ${136 + k * 17}, 344 ${128 + k * 17}`, class: 'draht', style: 'stroke:#b45309;stroke-width:3.2' });
          BT.text(s, 352, 282, 'Bobina', 'klein-beschr', 'start');
          // Joch
          BT.hilfe(BT.el(s, 'path', { d: 'M 305 290 L 305 300 L 460 300 L 460 118 L 445 118 L 445 290 L 335 290 Z', class: 'metall', opacity: 0.8 }), 'Culatra', 'Peça de ferro que fecha o circuito magnético entre o núcleo e a armadura. Também sustenta o eixo da armadura.');
          BT.text(s, 395, 316, 'Culatra', 'klein-beschr');
          // Anker (Hebel um Drehpunkt)
          c.anker = BT.hilfe(BT.el(s, 'g'), 'Armadura', () => `Alavanca de ferro que gira em torno do eixo. Agora ${c.zu ? 'atraída: o braço direito aperta o contato' : 'solta: a mola a mantém no alto'}.`);
          BT.el(c.anker, 'rect', { x: 296, y: 104, width: 154, height: 10, class: 'metall' });
          BT.el(c.anker, 'line', { x1: 450, y1: 109, x2: 572, y2: 109, class: 'draht dick' });
          BT.el(c.anker, 'circle', { cx: 572, cy: 109, r: 5, class: 'knoten' });
          BT.el(s, 'circle', { cx: DREH.x, cy: DREH.y, r: 5, class: 'knoten' });
          BT.text(s, 402, 72, 'Armadura', 'klein-beschr');
          c.feder = BT.hilfe(BT.el(s, 'path', { class: 'draht duenn' }), 'Mola de retorno', 'Puxa a armadura de volta quando o campo magnético enfraquece.', { fokus: false });
          BT.text(s, 326, 34, 'mola', 'klein-beschr', 'start');
          // fester Kontakt und Lastkreis
          BT.hilfe(BT.el(s, 'rect', { x: 560, y: 96, width: 24, height: 8, class: 'metall' }), 'Contato (NA)', () => `Contato fixo. Quando o braço da armadura encosta nele, o circuito da carga se fecha. Agora: ${c.winkel > -1.5 ? 'fechado' : 'aberto'}.`);
          BT.text(s, 500, 170, 'Contato (NA)', 'klein-beschr', 'start');   // unterhalb: daneben ist kein Platz, der englische Text ist länger
          BT.draht(s, [[572, 96], [572, 40], [720, 40], [720, 90]]);
          c.glow = BT.el(s, 'circle', { cx: 720, cy: 130, r: 30, class: 'deko' });
          BT.zweipol(s, 'lampe', 720, 90, 720, 170, { halb: 26, hilfeText: 'Carga em um circuito separado (24 V). Acende quando o contato do relé está fechado.' });
          BT.text(s, 676, 135, 'Lâmpada', 'klein-beschr', 'end');   // links neben der Lampe: rechts ist der Rand der Zeichenfläche
          BT.zweipol(s, 'bat', 720, 210, 720, 330, { hilfeText: 'Alimenta o circuito da carga com 24 V. Controle e carga não têm ligação elétrica entre si (isolação galvânica).' }); BT.text(s, 755, 275, '24 V', 'beschr', 'start');
          BT.draht(s, [[720, 170], [720, 210]]);
          BT.draht(s, [[720, 330], [720, 370], [480, 370], [480, 140], [DREH.x, DREH.y]]);   // endet genau am Drehpunkt (Lager = Anschluss des Ankers)
          BT.text(s, 600, 395, 'Circuito da carga (isolado)', 'klein-beschr');
          BT.text(s, 190, 365, 'Circuito de controle', 'klein-beschr');
          c.fS = new BT.Fluss(s, 'M60,300 L60,340 L320,340 L320,290 L320,120 L320,60 L190,60 L110,60 L60,60 L60,130', 34);
          c.fD = new BT.Fluss(s, 'M320,100 L230,100 L230,315 L320,315 L320,290 L320,120 L320,100', 18);
          c.fL = new BT.Fluss(s, 'M720,330 L720,370 L480,370 L480,140 L450,110 L572,109 L572,40 L720,40 L720,90 L720,170 L720,210', 30);
          c.zustand = BT.text(s, 630, 470, '', 'beschr');
          c.graph = new BT.Zeitgraph(s, { x: 60, y: 406, b: 380, h: 92, spanne: 4, ymin: -40, ymax: 15, ymaxText: '+15 V', yminText: '−40 V',
            kurven: [{ klasse: 'kurve1', name: 'i (·120 Ω)' }, { klasse: 'kurve2', name: 'v_bobina' }] });
        },
        aenderung(c, was) {
          c.schalter.setzen(c.p.ein);
          c.diodeG.remove(); c.diodeG = BT.el(c.svg, 'g');
          if (c.p.diode) {
            BT.draht(c.diodeG, [[320, 100], [230, 100], [230, 140]]);
            BT.zweipol(c.diodeG, 'D', 230, 280, 230, 140, { halb: 18, hilfe: ['Diodo de roda livre', ''], hilfeText: 'Fica em polarização reversa, em paralelo com a bobina. Com o relé ligado, não conduz. Ao desligar, assume a corrente da bobina e evita o pico de tensão.' });
            BT.draht(c.diodeG, [[230, 280], [230, 315], [320, 315]]);
            BT.text(c.diodeG, 205, 215, 'diodo de', 'klein-beschr', 'end');
            BT.text(c.diodeG, 205, 231, 'roda livre', 'klein-beschr', 'end');
          }
          if (was === 'ein' && !c.p.ein) c.spitze = 0;
        },
        update(c, dt) {
          const n = 20, h = dt / ZEITLUPE / n;
          for (let k = 0; k < n; k++) {
            if (c.p.ein) c.u = U - 0, c.i += (U - RSP * c.i) / L * h;
            else if (c.i > 1e-6) {
              const uSp = c.p.diode ? -(0.7 + 0 * c.i) : -R_FUNKE * c.i;
              c.u = uSp; c.i += (uSp - RSP * c.i) / L * h;
              if (c.i < 0) c.i = 0;
            } else { c.i = 0; c.u = 0; }
          }
          if (!c.p.ein && c.i <= 1e-6) c.u = 0;
          c.spitze = Math.min(c.spitze, c.u);
          if (c.i > I_AN) c.zu = true;
          if (c.i < I_AB) c.zu = false;
          const ziel = c.zu ? 0 : -12;
          c.winkel += BT.clamp(ziel - c.winkel, -60 * dt, 60 * dt); // mechanische Trägheit
          c.anker.setAttribute('transform', `rotate(${-c.winkel} ${DREH.x} ${DREH.y})`);
          const rad = -c.winkel * Math.PI / 180, ax = DREH.x - 140 * Math.cos(rad), ay = DREH.y - 140 * Math.sin(rad);
          c.feder.setAttribute('d', `M ${ax.toFixed(1)} ${(ay - 4).toFixed(1)} l 6 -8 l -12 -8 l 12 -8 l -12 -8 l 6 -8 L ${ax.toFixed(1)} 30`);
          const kontakt = c.winkel > -1.5;
          c.feld.setAttribute('opacity', BT.clamp(c.i / 0.1, 0, 1).toFixed(2));
          c.feld.querySelectorAll('ellipse').forEach((e, k) => e.setAttribute('stroke-dashoffset', (-c.t * 50 * c.i / 0.1 - k * 5).toFixed(1)));
          c.funke.setAttribute('opacity', !c.p.ein && c.u < -50 ? (0.6 + 0.4 * Math.random()).toFixed(2) : 0);
          BT.leuchte(c.glow, [250, 204, 21], kontakt ? 1 : 0);
          c.glow.style.opacity = kontakt ? 1 : 0;
          const vS = BT.vAusStrom(c.i, 0.01);
          c.fS.setV(c.p.ein ? vS : 0); c.fS.sichtbar(c.p.ein);
          c.fD.setV(!c.p.ein && c.p.diode ? vS : 0); c.fD.sichtbar(!c.p.ein && c.p.diode && c.i > 1e-4);
          c.fL.setV(kontakt ? 120 : 0); c.fL.sichtbar(kontakt);
          [c.fS, c.fD, c.fL].forEach(f => f.step(dt));
          c.graph.add(c.t, [c.i * RSP, c.u]);
          BT.setText(c.zustand, kontakt ? 'Contato fechado: lâmpada acesa' : 'Contato aberto: lâmpada apagada');
          c.anzeige('Corrente da bobina i', BT.fmt(c.i, 'A'));
          c.anzeige('Tensão na bobina', BT.fmt(c.u, 'V'), c.u < -50);
          c.anzeige('Armadura', c.zu ? 'atraída' : 'solta');
          c.anzeige('Contato da carga', kontakt ? 'fechado' : 'aberto', kontakt);
          c.anzeige('Último pico ao desligar', c.spitze < -0.01 ? BT.fmt(c.spitze, 'V') : '–', c.spitze < -50);
          c.anzeige('Atrai / solta em', '70 mA / 35 mA');
        },
      },
    ],
  });
})();
