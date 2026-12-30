import { BT } from '../nucleo.js';

/* Bauteil: Widerstand */
(() => {
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
  const WERTE = [];
  for (const dek of [10, 100, 1000]) for (const e of E12) WERTE.push(Math.round(e * dek * 10) / 10);
  WERTE.push(10000);
  const FARBEN = [['preto', '#111', 'black'], ['marrom', '#7c4a1e', 'brown'], ['vermelho', '#dc2626', 'red'], ['laranja', '#f97316', 'laranja'], ['amarelo', '#facc15', 'yellow'],
    ['verde', '#16a34a', 'green'], ['azul', '#2563eb', 'blue'], ['violeta', '#7c3aed', 'violet'], ['cinza', '#9ca3af', 'grey'], ['branco', '#f9fafb', 'white']];

  /** 4-Ring-Farbcode: zwei Ziffern, Multiplikator, Toleranz (Gold = ±5 %). */
  function farbcode(R) {
    const exp = Math.floor(Math.log10(R)) - 1;
    const zz = Math.round(R / Math.pow(10, exp));
    const d1 = Math.floor(zz / 10), d2 = zz % 10;
    return [d1, d2, exp];
  }

  BT.register({
    id: 'widerstand',
    name: 'Resistor',
    symbol(svg) {
      BT.zweipol(svg, 'R', 15, 50, 145, 50, { halb: 32 });
      BT.text(svg, 80, 28, 'R', 'beschr');
    },
    sims: [
      {
        titel: 'Lei de Ohm: corrente, tensão e calor',
        beschreibung: 'Uma bateria empurra elétrons pelo resistor. Mude a tensão e a resistência e observe a corrente, o aquecimento e o código de cores.',
        regler: [
          { id: 'U', label: 'Tensão V', min: 0, max: 12, schritt: 0.1, wert: 6, einheit: 'V' },
          { id: 'i', label: 'Resistência R (série E12)', min: 0, max: WERTE.length - 1, schritt: 1, wert: 12, format: i => BT.fmt(WERTE[i], 'Ω') },
        ],
        setup(c) {
          const s = c.svg;
          BT.draht(s, [[80, 90], [560, 90], [560, 330], [80, 330]]);
          BT.el(s, 'line', { x1: 80, y1: 90, x2: 80, y2: 330, class: 'draht' });
          BT.el(s, 'rect', { x: 64, y: 180, width: 32, height: 60, fill: 'var(--flaeche)' });
          BT.zweipol(s, 'bat', 80, 150, 80, 270, { hilfeText: () => `Fornece ${BT.fmt(c.p.U, 'V')} agora. Traço longo e fino = polo positivo, traço curto e grosso = polo negativo. A bateria “bombeia” os elétrons pelo circuito.` });
          BT.text(s, 112, 196, '+', 'gross-beschr'); BT.text(s, 112, 238, '−', 'gross-beschr');
          c.uText = BT.text(s, 40, 215, '', 'beschr');
          // großer Widerstandskörper
          BT.el(s, 'rect', { x: 230, y: 64, width: 180, height: 52, rx: 22, fill: 'var(--flaeche)' });
          c.koerper = BT.el(s, 'rect', { x: 230, y: 64, width: 180, height: 52, rx: 22, class: 'symbol' });
          c.waerme = BT.el(s, 'g', { opacity: 0 });
          for (let i = 0; i < 4; i++) BT.el(c.waerme, 'path', { d: `M ${262 + i * 38} 54 q -8 -10 0 -20 q 8 -10 0 -20`, stroke: '#ef4444', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' });
          c.ringe = [];
          [258, 288, 318, 378].forEach(x => c.ringe.push(BT.el(s, 'rect', { x, y: 64, width: 14, height: 52 })));
          c.ringe[3].setAttribute('fill', '#c9a227');
          c.ringe.forEach((r, i) => BT.hilfe(r, ['1ª faixa: primeiro algarismo', '2ª faixa: segundo algarismo', '3ª faixa: multiplicador', '4ª faixa: tolerância'][i],
            i < 2 ? 'Cores dos algarismos: preto 0, marrom 1, vermelho 2, laranja 3, amarelo 4, verde 5, azul 6, violeta 7, cinza 8, branco 9.'
              : i === 2 ? 'Indica quantos zeros acrescentar aos dois algarismos (ouro = ×0,1).' : 'Ouro significa ±5%: o valor real pode se afastar até isso do valor marcado.'));
          BT.hilfe(c.koerper, 'Corpo do resistor', () => `Corpo de cerâmica com uma camada resistiva. Aqui os elétrons batem nos átomos (pontos cinza) e perdem energia em forma de calor. Agora: R = ${BT.fmt(c.R, 'Ω')}, I = ${BT.fmt(c.I, 'A')}, P = ${BT.fmt(c.I * c.I * c.R, 'W')}.`);
          BT.hilfe(c.waerme, 'Calor', 'As linhas onduladas mostram o aquecimento. Quanto maior a potência P = V · I, mais quente fica o resistor. Um resistor pequeno suporta cerca de 0,25 W.', { fokus: false });
          // Gitteratome im Widerstand
          for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++)
            BT.el(s, 'circle', { cx: 246 + i * 21, cy: 80 + j * 20, r: 4.5, fill: 'var(--metall)', opacity: 0.55, class: 'deko' });
          c.fluss = new BT.Fluss(s, 'M80,210 L80,330 L560,330 L560,90 L80,90 Z', 46);
          BT.text(s, 320, 150, 'Resistor R', 'beschr');
          c.cText = BT.text(s, 320, 172, '', 'klein-beschr');
          BT.text(s, 320, 362, 'Os elétrons vão do polo negativo (−), pelo resistor, até o positivo (+)', 'klein-beschr');
          BT.el(s, 'path', { d: 'M 470 300 l 40 0 m -10 -6 l 10 6 l -10 6', class: 'draht duenn' });
          BT.text(s, 490, 290, 'elétrons', 'klein-beschr');
          c.kl = new BT.Kennlinie(s, { x: 610, y: 110, b: 170, h: 200, xmin: 0, xmax: 12, ymin: 0, ymax: 0.15, xname: 'Tensão (V)', yname: 'Corrente (A)', titel: 'Curva I(V)', fn: u => u / 100 });
          BT.text(s, 695, 345, 'Inclinação = 1/R', 'klein-beschr');
        },
        aenderung(c) {
          const R = WERTE[c.p.i], U = c.p.U, I = U / R, P = U * I;
          c.R = R; c.I = I;
          c.kl.setFn(u => u / R); c.kl.setPunkt(U, I);
          BT.setText(c.uText, BT.fmt(U, 'V', 3));
          const [d1, d2, m] = farbcode(R);
          c.ringe[0].setAttribute('fill', FARBEN[d1][1]); c.ringe[1].setAttribute('fill', FARBEN[d2][1]);
          c.ringe[2].setAttribute('fill', m < 0 ? '#c9a227' : FARBEN[m][1]);
          const mName = m < 0 ? 'ouro (×0,1)' : FARBEN[m][0];
          const mNameEn = m < 0 ? 'ouro (×0,1)' : FARBEN[m][2];
          BT.setText(c.cText, `Cores: ${FARBEN[d1][0]} – ${FARBEN[d2][0]} – ${mName} – ouro`);
          const heiss = BT.clamp(P / 3, 0, 1);
          c.koerper.style.fill = `rgba(239,68,68,${(heiss * 0.6).toFixed(2)})`;
          c.waerme.setAttribute('opacity', heiss.toFixed(2));
          c.fluss.setV(BT.vAusStrom(I, 0.01));
          c.anzeige('Corrente I = V/R', BT.fmt(I, 'A'));
          c.anzeige('Potência P = V·I', BT.fmt(P, 'W'), P > 0.25);
          c.anzeige('Resistor R', BT.fmt(R, 'Ω'));
          c.anzeige('Condutância G = 1/R', BT.fmt(1 / R, 'S'));
          if (P > 0.25) c.anzeige('Aviso', 'acima de 0,25 W: quente demais!', true);
          else c.anzeige('Aviso', 'dentro do limite (≤ 0,25 W)');
        },
        update(c, dt) { c.fluss.step(dt); },
      },
      {
        titel: 'Ligação em série e em paralelo',
        beschreibung: 'Dois resistores em 9 V: em série eles dividem a tensão; em paralelo, dividem a corrente.',
        regler: [
          { id: 'art', label: 'Tipo de ligação', typ: 'auswahl', wert: 'reihe', optionen: [['reihe', 'Em série'], ['parallel', 'Em paralelo']] },
          { id: 'R1', label: 'R₁', min: 100, max: 1000, schritt: 10, wert: 220, einheit: 'Ω' },
          { id: 'R2', label: 'R₂', min: 100, max: 1000, schritt: 10, wert: 470, einheit: 'Ω' },
        ],
        setup(c) { c.ebene = BT.el(c.svg, 'g'); c.gebaut = false; },
        aenderung(c, was) {
          const U = 9, { R1, R2 } = c.p, reihe = c.p.art === 'reihe';
          if (!c.gebaut || was === 'art') {
            c.ebene.remove(); c.ebene = BT.el(c.svg, 'g'); const s = c.ebene; c.gebaut = true;
            BT.zweipol(s, 'bat', 100, 120, 100, 320, { hilfeText: 'Fornece 9 V. Traço longo e fino = polo positivo, traço curto e grosso = polo negativo.' });
            BT.text(s, 60, 225, '9 V', 'beschr');
            if (reihe) {
              BT.draht(s, [[100, 120], [100, 80], [680, 80], [680, 360], [100, 360], [100, 320]]);
              BT.el(s, 'rect', { x: 250, y: 60, width: 120, height: 40, fill: 'var(--flaeche)' });
              BT.el(s, 'rect', { x: 470, y: 60, width: 120, height: 40, fill: 'var(--flaeche)' });
              BT.zweipol(s, 'R', 250, 80, 370, 80, { halb: 40, hilfe: ['Resistor R₁', ''], hilfeText: () => `R₁ = ${BT.fmt(c.p.R1, 'Ω')}. Em série, a mesma corrente passa por R₁ e R₂; a tensão se divide na proporção das resistências.` });
              BT.zweipol(s, 'R', 470, 80, 590, 80, { halb: 40, hilfe: ['Resistor R₂', ''], hilfeText: () => `R₂ = ${BT.fmt(c.p.R2, 'Ω')}. O resistor maior fica com a maior parte da tensão.` });
              BT.text(s, 310, 55, 'R₁', 'beschr'); BT.text(s, 530, 55, 'R₂', 'beschr');
              c.t1 = BT.text(s, 310, 130, '', 'beschr'); c.t2 = BT.text(s, 530, 130, '', 'beschr');
              c.f = [new BT.Fluss(s, 'M100,320 L100,360 L680,360 L680,80 L100,80 L100,120', 44)];
            } else {
              // Die Sammelschienen enden am zweiten Zweig – ein weiterführender Bogen nach rechts
              // sähe wie eine stromlose zusätzliche Masche aus.
              BT.draht(s, [[100, 120], [100, 80], [450, 80]]);
              BT.draht(s, [[450, 360], [100, 360], [100, 320]]);
              BT.draht(s, [[300, 80], [300, 360]]); BT.draht(s, [[450, 80], [450, 360]]);
              for (const x of [300, 450]) BT.el(s, 'rect', { x: x - 20, y: 160, width: 40, height: 120, fill: 'var(--flaeche)' });
              BT.knoten(s, 300, 80); BT.knoten(s, 300, 360);   // nur hier verzweigt sich der Strom wirklich; bei 450 endet die Schiene nur
              BT.zweipol(s, 'R', 300, 160, 300, 280, { halb: 40, hilfe: ['Resistor R₁', ''], hilfeText: () => `R₁ = ${BT.fmt(c.p.R1, 'Ω')}. Em paralelo, R₁ e R₂ recebem a mesma tensão; passa mais corrente pelo resistor menor.` });
              BT.zweipol(s, 'R', 450, 160, 450, 280, { halb: 40, hilfe: ['Resistor R₂', ''], hilfeText: () => `R₂ = ${BT.fmt(c.p.R2, 'Ω')}. Em paralelo, a resistência total é sempre menor que a menor das resistências.` });
              BT.text(s, 270, 225, 'R₁', 'beschr', 'end'); BT.text(s, 480, 225, 'R₂', 'beschr', 'start');
              c.t1 = BT.text(s, 300, 400, '', 'beschr'); c.t2 = BT.text(s, 450, 400, '', 'beschr');
              c.f = [new BT.Fluss(s, 'M100,320 L100,360 L300,360', 8), new BT.Fluss(s, 'M300,360 L300,80', 14),
                new BT.Fluss(s, 'M300,360 L450,360 L450,80 L300,80', 22), new BT.Fluss(s, 'M300,80 L100,80 L100,120', 10)];
            }
            c.tg = BT.text(s, 390, 425, '', 'klein-beschr');
          }
          let Rg, I, I1, I2, U1, U2;
          if (reihe) { Rg = R1 + R2; I = U / Rg; I1 = I2 = I; U1 = I * R1; U2 = I * R2; }
          else { Rg = 1 / (1 / R1 + 1 / R2); I = U / Rg; U1 = U2 = U; I1 = U / R1; I2 = U / R2; }
          BT.setText(c.t1, reihe ? `V₁ = ${BT.fmt(U1, 'V')}` : `I₁ = ${BT.fmt(I1, 'A')}`);
          BT.setText(c.t2, reihe ? `V₂ = ${BT.fmt(U2, 'V')}` : `I₂ = ${BT.fmt(I2, 'A')}`);
          BT.setText(c.tg, reihe ? 'Série: a mesma corrente em todo o circuito, V₁ + V₂ = 9 V' : 'Paralelo: a mesma tensão, I = I₁ + I₂ (lei dos nós)');
          if (reihe) c.f[0].setV(BT.vAusStrom(I));
          else { c.f[0].setV(BT.vAusStrom(I)); c.f[1].setV(BT.vAusStrom(I1)); c.f[2].setV(BT.vAusStrom(I2)); c.f[3].setV(BT.vAusStrom(I)); }
          c.anzeige('Resistência total', BT.fmt(Rg, 'Ω'));
          c.anzeige('Corrente total I', BT.fmt(I, 'A'));
          c.anzeige('Parte 1', reihe ? `V₁ = ${BT.fmt(U1, 'V')}` : `I₁ = ${BT.fmt(I1, 'A')}`);
          c.anzeige('Parte 2', reihe ? `V₂ = ${BT.fmt(U2, 'V')}` : `I₂ = ${BT.fmt(I2, 'A')}`);
        },
        update(c, dt) { c.f.forEach(f => f.step(dt)); },
      },
    ],
  });
})();
