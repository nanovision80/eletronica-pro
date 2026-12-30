import { BT } from '../nucleo.js';

/* Bauteil: Spannungsregler (Linearregler) */
(() => {
  const UAUS = 5, DROPOUT = 2;      // 7805: 5 V Ausgang, etwa 2 V Mindestdifferenz
  BT.register({
    id: 'spannungsregler', name: 'Regulador de tensão',
    suchwoerter: ['spannungsregler', '7805', 'ldo', 'linearregler', 'festspannungsregler', 'netzteil', 'dropout', 'verlustleistung', 'dissipador'],
    symbol(svg) {
      BT.el(svg, 'rect', { x: 34, y: 24, width: 72, height: 52, rx: 6, class: 'symbol' });
      BT.text(svg, 70, 46, '7805', 'klein-beschr');
      BT.text(svg, 70, 64, 'IN  GND  OUT', 'klein-beschr');
      BT.draht(svg, [[14, 40], [34, 40]]);
      BT.draht(svg, [[106, 40], [126, 40]]);
      BT.draht(svg, [[70, 76], [70, 94]]);
    },
    sims: [{
      titel: 'Tensão fixa, paga com calor',
      beschreibung: 'Mude a tensão de entrada e a corrente da carga. A saída se mantém em 5 V até a entrada cair abaixo do limite mínimo (dropout). O termômetro mostra o calor gerado no regulador.',
      viewBox: '0 0 800 450',
      regler: [
        { id: 'uein', label: 'Tensão de entrada', min: 4, max: 20, schritt: 0.1, wert: 12, einheit: 'V' },
        { id: 'I', label: 'Corrente na carga', min: 0.01, max: 1.2, schritt: 0.01, wert: 0.1, einheit: 'A' },
        { id: 'kuehl', label: 'Dissipador', typ: 'schalter', wert: false, an: 'montado', aus: 'sem' },
      ],
      setup(c) {
        const s = c.svg;
        BT.zweipol(s, 'quelle', 70, 150, 70, 300, { hilfe: ['Tensão de entrada', ''],
          hilfeText: () => `Agora ${BT.fmt(c.p.uein, 'V')}, por exemplo de um transformador com retificador.` });
        c.einText = BT.text(s, 32, 232, '', 'beschr');
        BT.draht(s, [[70, 150], [70, 100], [200, 100]]);
        BT.knoten(s, 200, 100);
        BT.zweipol(s, 'C', 200, 100, 200, 330, { halb: 26, hilfe: ['Capacitor de entrada 330 nF', ''],
          hilfeText: 'Segura a tensão de entrada nas variações rápidas de carga e evita oscilação.' });
        BT.draht(s, [[200, 330], [200, 350]]);
        BT.knoten(s, 200, 350);
        BT.draht(s, [[200, 100], [300, 100], [300, 150]]);
        // Regler als Block
        c.block = BT.el(s, 'rect', { x: 300, y: 150, width: 180, height: 120, rx: 10, class: 'symbol' });
        BT.text(s, 390, 186, '7805', 'gross-beschr');
        c.zustand = BT.text(s, 390, 214, '', 'klein-beschr');
        BT.text(s, 390, 244, 'IN   GND   OUT', 'klein-beschr');
        BT.hilfe(BT.treffer(s, 300, 150, 180, 120), 'Regulador de tensão 7805',
          () => `Mantém a saída em 5 V enquanto a entrada tiver pelo menos 7 V. Agora há ${BT.fmt(c.p.uein - c.uaus, 'V')} sobre o regulador, o que dá ${BT.fmt(c.pv, 'W')} de calor.`);
        BT.draht(s, [[390, 270], [390, 350]]);
        BT.draht(s, [[70, 300], [70, 350], [390, 350]]);
        BT.knoten(s, 390, 350);
        // Ausgang
        BT.draht(s, [[480, 210], [560, 210]]);
        BT.knoten(s, 560, 210);
        BT.zweipol(s, 'C', 560, 210, 560, 290, { halb: 22, hilfe: ['Capacitor de saída 100 µF', ''],
          hilfeText: 'Absorve variações rápidas de corrente até a regulação reagir.' });
        BT.draht(s, [[560, 290], [560, 350]]);
        BT.draht(s, [[560, 210], [660, 210], [660, 250]]);
        BT.zweipol(s, 'R', 660, 250, 660, 320, { halb: 26, hilfe: ['Carga', ''],
          hilfeText: () => `Consome ${BT.fmt(c.p.I, 'A')} e recebe ${BT.fmt(c.pLast, 'W')}.` });
        BT.draht(s, [[660, 320], [660, 350], [390, 350]]);
        BT.el(s, 'rect', { x: 600, y: 60, width: 130, height: 60, rx: 8, class: 'graph-flaeche' });
        BT.text(s, 665, 82, 'saída', 'klein-beschr');
        c.ausText = BT.text(s, 665, 110, '', 'gross-beschr');
        // Wärme
        c.therm = BT.thermometer(s, 740, 150, 140);
        BT.hilfe(BT.treffer(s, 715, 140, 60, 190), 'Temperatura do chip',
          () => `${c.zuHeiss ? 'Sem a proteção, chegaria a ' : ''}${Math.round(c.temp)} °C. A partir de cerca de 150 °C, o regulador desliga até esfriar.`);
        c.tempText = BT.text(s, 740, 330, '', 'beschr');
        c.kuehlG = BT.el(s, 'g');
        c.warnung = BT.text(s, 360, 410, '', 'beschr');
      },
      aenderung(c) {
        c.uaus = c.p.uein >= UAUS + DROPOUT ? UAUS : Math.max(0, c.p.uein - DROPOUT);
        c.dropout = c.p.uein < UAUS + DROPOUT;
        c.pv = (c.p.uein - c.uaus) * c.p.I;
        c.pLast = c.uaus * c.p.I;
        const rth = c.p.kuehl ? 6 : 65;                      // K/W mit und ohne Kühlkörper
        c.temp = 25 + c.pv * rth;
        c.zuHeiss = c.temp > 150;
        c.kuehlG.remove(); c.kuehlG = BT.el(c.svg, 'g');
        if (c.p.kuehl) {
          for (let i = 0; i < 7; i++) BT.el(c.kuehlG, 'rect', { x: 306 + i * 25, y: 112, width: 10, height: 36, rx: 2, class: 'symbol gefuellt' });
          BT.el(c.kuehlG, 'rect', { x: 300, y: 142, width: 180, height: 10, rx: 3, class: 'symbol gefuellt' });
          BT.hilfe(BT.treffer(c.kuehlG, 300, 108, 180, 46), 'Dissipador',
            'Reduz a resistência térmica de cerca de 65 K/W para 6 K/W. Só assim dá para dissipar mais que um ou dois watts.');
        }
      },
      update(c) {
        BT.setText(c.einText, BT.fmt(c.p.uein, 'V'));
        BT.setText(c.ausText, c.zuHeiss ? 'instável' : BT.fmt(c.uaus, 'V'));
        BT.setText(c.tempText, c.zuHeiss ? '≈ 150 °C' : Math.round(c.temp) + ' °C');
        c.therm.setz(BT.clamp((c.temp - 20) / 160, 0, 1));
        // halbdurchsichtig, damit die Beschriftung in Hell und Dunkel lesbar bleibt
        c.block.style.fill = c.zuHeiss ? 'rgba(239,68,68,.32)' : c.dropout ? 'rgba(234,179,8,.3)' : '';
        BT.setText(c.zustand, c.zuHeiss ? 'quente demais' : c.dropout ? 'dropout' : 'regulando');
        BT.setText(c.warnung, c.zuHeiss
          ? 'A proteção térmica atuou: use um dissipador ou reduza a corrente'
          : c.dropout ? 'Entrada baixa demais: com menos de 7 V, o regulador não consegue regular'
            : 'A saída se mantém em 5 V');
        c.anzeige('Tensão de entrada', BT.fmt(c.p.uein, 'V'));
        c.anzeige('Tensão de saída', c.zuHeiss ? 'instável' : BT.fmt(c.uaus, 'V'), c.dropout || c.zuHeiss);
        c.anzeige('Tensão sobre o regulador', BT.fmt(c.p.uein - c.uaus, 'V'));
        c.anzeige('Potência na carga', BT.fmt(c.pLast, 'W'));
        c.anzeige('Potência perdida (calor)', BT.fmt(c.pv, 'W'), c.pv > 2);
        c.anzeige('Rendimento', Math.round(c.uaus / c.p.uein * 100) + '%', c.uaus / c.p.uein < 0.4);
        c.anzeige('Temperatura do chip', c.zuHeiss ? `≈ 150 °C; sem proteção, ${Math.round(c.temp)} °C` : Math.round(c.temp) + ' °C', c.zuHeiss);
        c.anzeige('Um regulador chaveado teria', '≈ 90%');
      },
    }],
  });
})();
