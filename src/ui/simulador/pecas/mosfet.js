import { BT } from '../nucleo.js';

/* Bauteil: MOSFET (N-Kanal, Anreicherungstyp) */
(() => {
  const UTH = 2.0, K = 0.05; // Schwellspannung (V), Steilheitsparameter (A/V²)

  function idBerechnen(ugs, uds) {
    const uov = ugs - UTH;
    if (uov <= 0) return { id: 0, bereich: 'em corte' };
    if (uds < uov) return { id: K * (uov * uds - uds * uds / 2), bereich: 'região ôhmica (chave ligada)' };
    return { id: K / 2 * uov * uov, bereich: 'saturação (canal estrangulado)' };
  }

  BT.register({
    id: 'mosfet',
    name: 'MOSFET (canal N)',
    symbol(svg) {
      BT.draht(svg, [[25, 60], [62, 60]]);                 // Gate-Zuleitung
      BT.el(svg, 'line', { x1: 62, y1: 28, x2: 62, y2: 72, class: 'draht dick' });   // isolierte Gate-Platte
      for (const y of [26, 50, 74]) BT.el(svg, 'line', { x1: 72, y1: y - 9, x2: 72, y2: y + 9, class: 'draht dick' });
      BT.draht(svg, [[72, 26], [110, 26], [110, 6]]);
      BT.draht(svg, [[72, 74], [110, 74], [110, 94]]);
      BT.draht(svg, [[110, 74], [110, 50], [72, 50]]);     // Substrat an Source
      BT.knoten(svg, 110, 74);
      BT.el(svg, 'path', { d: 'M 74 50 l 12 -6 l 0 12 z', class: 'pfeilspitze' });
      BT.text(svg, 20, 52, 'G', 'beschr'); BT.text(svg, 128, 18, 'D', 'beschr'); BT.text(svg, 128, 92, 'S', 'beschr');
    },
    sims: [
      {
        titel: 'MOSFET por dentro: a tensão de gate cria o canal',
        beschreibung: 'Aumente V_GS: as lacunas (vermelho) são afastadas e os elétrons (azul) se juntam sob o gate. A partir de V_th = 2 V surge o canal condutor e os elétrons vão do source ao drain. Com V_DS alta, o canal se estrangula no lado do drain.',
        viewBox: '0 0 800 460',
        regler: [
          { id: 'Ugs', label: 'Tensão gate-source V_GS', min: 0, max: 8, schritt: 0.05, wert: 4, einheit: 'V' },
          { id: 'Uds', label: 'Tensão drain-source V_DS', min: 0, max: 10, schritt: 0.05, wert: 1, einheit: 'V' },
        ],
        setup(c) {
          const s = c.svg;
          BT.hilfe(BT.el(s, 'rect', { x: 80, y: 220, width: 640, height: 200, class: 'p-zone' }), 'Substrato P (corpo)', 'Silício com dopagem P fraca e lacunas (vermelho). Sob o gate, a tensão positiva empurra as lacunas para longe.');
          BT.text(s, 400, 410, 'Substrato P (corpo)', 'klein-beschr');
          c.loecher = [];
          for (let i = 0; i < 60; i++) {
            const x = 95 + Math.random() * 610, y = 232 + Math.random() * 170;
            c.loecher.push({ x, y, el: BT.el(s, 'circle', { cx: x, cy: y, r: 4, class: 'h deko' }) });
          }
          BT.hilfe(BT.el(s, 'path', { d: 'M 110 220 L 270 220 L 270 270 Q 270 290 250 290 L 130 290 Q 110 290 110 270 Z', class: 'n-zone', style: 'stroke:var(--elektron);stroke-width:1' }), 'Source, ou fonte (N⁺)', 'Ilha com dopagem N forte, cheia de elétrons. Daqui os elétrons entram no canal.');
          BT.hilfe(BT.el(s, 'path', { d: 'M 530 220 L 690 220 L 690 270 Q 690 290 670 290 L 550 290 Q 530 290 530 270 Z', class: 'n-zone', style: 'stroke:var(--elektron);stroke-width:1' }), 'Drain, ou dreno (N⁺)', 'Ilha com dopagem N forte. Aqui os elétrons saem do canal, atraídos pela tensão positiva do drain.');
          BT.text(s, 190, 278, 'N⁺ source', 'klein-beschr'); BT.text(s, 610, 278, 'N⁺ drain', 'klein-beschr');
          for (let i = 0; i < 14; i++) {
            BT.el(s, 'circle', { cx: 125 + (i % 7) * 20, cy: 236 + Math.floor(i / 7) * 16, r: 3.5, class: 'e deko', opacity: 0.6 });
            BT.el(s, 'circle', { cx: 545 + (i % 7) * 20, cy: 236 + Math.floor(i / 7) * 16, r: 3.5, class: 'e deko', opacity: 0.6 });
          }
          BT.hilfe(BT.el(s, 'rect', { x: 250, y: 204, width: 300, height: 16, class: 'oxid' }), 'Óxido do gate (SiO₂)', 'Camada isolante finíssima de dióxido de silício. Não passa corrente por ela: o gate age só pelo campo elétrico. Por isso o MOSFET quase não precisa de corrente de controle.');
          BT.text(s, 735, 216, 'SiO₂', 'klein-beschr', 'start');
          BT.draht(s, [[560, 212], [730, 212]], 'draht duenn');
          BT.hilfe(BT.el(s, 'rect', { x: 250, y: 176, width: 300, height: 28, class: 'metall' }), 'Eletrodo do gate', () => `Terminal de controle. V_GS = ${BT.fmt(c.p.Ugs, 'V')}: a carga positiva (+) atrai elétrons para a superfície logo abaixo. A partir de V_th = 2 V surge o canal condutor.`);
          BT.hilfe(BT.el(s, 'rect', { x: 140, y: 204, width: 100, height: 16, class: 'metall' }), 'Contato do source', 'Ligação metálica do source, em geral conectada ao terra (0 V).', { fokus: false });
          BT.hilfe(BT.el(s, 'rect', { x: 560, y: 204, width: 100, height: 16, class: 'metall' }), 'Contato do drain', () => `Ligação metálica do drain. V_DS = ${BT.fmt(c.p.Uds, 'V')}.`, { fokus: false });
          c.gPlus = [];
          for (let i = 0; i < 10; i++) { const t = BT.text(s, 268 + i * 29, 197, '+', 'beschr'); t.style.fill = 'var(--loch)'; c.gPlus.push(t); }
          c.kanal = BT.el(s, 'polygon', { style: 'fill:var(--elektron);opacity:.35', class: 'deko' });
          BT.hilfe(BT.treffer(s, 262, 220, 276, 26), 'Canal (camada de inversão)', () => c.p.Ugs > 2 ? `Camada fina de elétrons logo abaixo do gate: a “ponte” entre source e drain. Corrente de drain agora: ${BT.fmt(c.r.id, 'A')}. Com V_DS alta, ela se estrangula no lado do drain.` : 'Ainda não há canal: V_GS está abaixo da tensão de limiar V_th = 2 V. O MOSFET bloqueia.');
          c.kanalE = [];
          for (let i = 0; i < 24; i++) c.kanalE.push(BT.el(s, 'circle', { r: 3.5, class: 'e deko' }));
          // Anschlüsse
          // Zuleitungen enden an ihrer Anschlussbeschriftung – kein loses Ende
          BT.draht(s, [[400, 176], [400, 106]]); BT.text(s, 400, 100, 'Gate (G)', 'beschr');
          BT.draht(s, [[190, 204], [190, 140], [96, 140]]); BT.text(s, 90, 145, 'Source (S)', 'beschr', 'end');
          BT.draht(s, [[610, 204], [610, 140], [704, 140]]); BT.text(s, 710, 145, 'Drain (D)', 'beschr', 'start');
          c.ugsText = BT.text(s, 400, 75, '', 'klein-beschr'); c.udsText = BT.text(s, 710, 165, '', 'klein-beschr', 'start');
          c.fluss = [];
          for (let i = 0; i < 18; i++) c.fluss.push({ x: 270 + i * 15.5, y: 0, el: BT.el(s, 'circle', { r: 4.5, class: 'e deko' }) });
          c.kl = new BT.Kennlinie(s, { x: 70, y: 20, b: 200, h: 95, xmin: 0, xmax: 8, ymin: 0, ymax: 1, xname: 'V_GS (V)', yname: '', titel: 'I_D(V_GS)', fn: u => 0 });
          c.bereich = BT.text(s, 400, 445, '', 'beschr');
        },
        aenderung(c) {
          const { Ugs, Uds } = c.p;
          c.kl.setFn(u => idBerechnen(u, Uds).id);
          c.kl.ymax = Math.max(0.05, idBerechnen(8, Uds).id * 1.05);
          c.kl.setFn(u => idBerechnen(u, Uds).id);
          const r = idBerechnen(Ugs, Uds);
          c.r = r;
          c.kl.setPunkt(Ugs, r.id);
          const uov = Math.max(0, Ugs - UTH);
          const t0 = BT.clamp(uov * 4, 0, 22);
          const td = uov > 0 ? t0 * BT.clamp((uov - Uds) / uov, 0.04, 1) : 0;
          c.t0 = t0; c.td = td;
          c.kanal.setAttribute('points', `270,220 530,220 530,${220 + td} 270,${220 + t0}`);
          const nE = Math.round(BT.clamp(Ugs / UTH, 0, 1) * 8 + BT.clamp(uov / 6, 0, 1) * 16);
          c.kanalE.forEach((e, i) => {
            e.setAttribute('cx', 280 + (i * 37) % 245); e.setAttribute('cy', 222 + ((i * 7) % 5) * Math.max(1, t0 / 5));
            e.style.opacity = i < nE ? 0.9 : 0;
          });
          const nPlus = Math.round(BT.clamp(Ugs / 8, 0, 1) * 10);
          c.gPlus.forEach((t, i) => t.style.opacity = i < nPlus ? 1 : 0);
          const tiefe = Ugs * 9; // Verarmungszone unter dem Gate
          c.loecher.forEach(l => {
            const y = l.x > 255 && l.x < 545 ? Math.max(l.y, 226 + tiefe) : l.y;
            l.el.setAttribute('cy', Math.min(y, 408).toFixed(1));
          });
          BT.setText(c.ugsText, 'V_GS = ' + BT.fmt(Ugs, 'V'));
          BT.setText(c.udsText, 'V_DS = ' + BT.fmt(Uds, 'V'));
          BT.setText(c.bereich, r.bereich[0].toUpperCase() + r.bereich.slice(1));
          c.anzeige('Corrente de drain I_D', BT.fmt(r.id, 'A'));
          c.anzeige('Corrente de gate I_G', '≈ 0 A (isolado)');
          c.anzeige('Resistência do canal V_DS/I_D', r.id > 1e-9 && Uds > 0 ? BT.fmt(Uds / r.id, 'Ω') : '∞');
          c.anzeige('Potência dissipada', BT.fmt(r.id * Uds, 'W'));
          c.anzeige('Região', r.bereich, r.id > 0);
        },
        update(c, dt) {
          const v = c.r.id > 1e-6 && c.p.Uds > 0 ? BT.vAusStrom(c.r.id, 0.01) : 0;
          for (const p of c.fluss) {
            p.x += v * dt;
            if (p.x > 530) p.x = 270 + (p.x - 530);
            const f = (p.x - 270) / 260, dicke = c.t0 + (c.td - c.t0) * f;
            p.y = 221 + Math.max(1, dicke) * 0.5;
            p.el.setAttribute('cx', p.x.toFixed(1)); p.el.setAttribute('cy', p.y.toFixed(1));
            p.el.style.opacity = v > 0 ? 1 : 0;
          }
        },
      },
    ],
  });
})();
