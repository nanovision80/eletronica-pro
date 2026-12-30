import { BT } from '../nucleo.js';
import './led.js';

/* Bauteil: Bipolartransistor (NPN) */
(() => {
  const VT = 0.02585;

  BT.register({
    id: 'transistor',
    name: 'Transistor bipolar (NPN)',
    symbol(svg) {
      const t = BT.npn(svg, 70, 50, 28);
      BT.draht(svg, [[30, 50], [70, 50]]);
      BT.draht(svg, [t.c, [104, 8]]); BT.draht(svg, [t.e, [104, 92]]);
      BT.text(svg, 40, 42, 'B', 'beschr'); BT.text(svg, 120, 20, 'C', 'beschr'); BT.text(svg, 120, 92, 'E', 'beschr');
    },
    sims: [
      {
        titel: 'Transistor como chave: uma corrente pequena liga um LED',
        beschreibung: 'À esquerda, o circuito de controle (corrente de base); à direita, o circuito da carga, com o LED. Aumente a tensão de entrada: abaixo de 0,7 V o transistor bloqueia; acima, I_C = β · I_B cresce até o LED acender por completo (saturação).',
        viewBox: '0 0 800 460',
        regler: [
          { id: 'Ue', label: 'Tensão de entrada V_E', min: 0, max: 5, schritt: 0.01, wert: 0.9, einheit: 'V' },
          { id: 'Rb', label: 'Resistor de base R_B', min: 1000, max: 100000, schritt: 500, wert: 22000, einheit: 'Ω' },
          { id: 'B', label: 'Ganho de corrente β', min: 50, max: 400, schritt: 5, wert: 200, format: v => String(v) },
        ],
        setup(c) {
          const s = c.svg, F = BT.LEDFARBEN.rot;
          BT.zweipol(s, 'quelle', 100, 230, 100, 370, { hilfe: ['Tensão de controle V_E', ''], hilfeText: () => `V_E = ${BT.fmt(c.p.Ue, 'V')}, por exemplo a saída de um microcontrolador. Só há corrente de base a partir de cerca de 0,7 V.` }); c.ueText = BT.text(s, 55, 305, '', 'beschr');
          BT.text(s, 132, 250, '+', 'beschr');
          BT.draht(s, [[100, 230], [100, 200], [200, 200]]);
          BT.zweipol(s, 'R', 200, 200, 340, 200, { halb: 34, hilfe: ['Resistor de base R_B', ''], hilfeText: () => `R_B = ${BT.fmt(c.p.Rb, 'Ω')}. Limita a pequena corrente de controle I_B = (V_E − 0,7 V) / R_B. Sem ele, a junção base-emissor seria sobrecarregada.` }); BT.text(s, 270, 232, 'R_B', 'beschr');
          BT.draht(s, [[340, 200], [420, 200], [420, 310], [500, 310]]);
          const t = BT.npn(s, 500, 310, 32);
          BT.treffer(t.g, 490, 270, 62, 80);
          BT.hilfe(t.g, 'Transistor NPN', () => `B = base (entrada de controle), C = coletor, E = emissor (a seta aponta para fora). Uma corrente de base pequena (${BT.fmt(c.ib, 'A')}) controla uma corrente de coletor grande (${BT.fmt(c.ic, 'A')}). Estado: ${c.zst}.`);
          BT.text(s, 455, 300, 'B', 'beschr'); BT.text(s, 552, 268, 'C', 'beschr', 'start'); BT.text(s, 552, 365, 'E', 'beschr', 'start');
          BT.draht(s, [t.c, [534, 260]]); BT.draht(s, [t.e, [534, 400]]);
          BT.draht(s, [[100, 370], [100, 400], [700, 400], [700, 300]]);
          BT.knoten(s, 534, 400);
          // Lastkreis
          BT.zweipol(s, 'bat', 700, 150, 700, 300, { hilfeText: 'Alimenta o circuito da carga com 9 V. Traço longo = polo positivo.' }); BT.text(s, 740, 230, '9 V', 'beschr', 'start');
          BT.draht(s, [[700, 150], [700, 50], [534, 50], [534, 70]]);
          BT.zweipol(s, 'R', 534, 70, 534, 150, { halb: 26, hilfe: ['Resistor de coletor R_C', ''], hilfeText: 'R_C = 330 Ω. Limita a corrente do LED quando o transistor conduz por completo.' }); BT.text(s, 566, 115, 'R_C = 330 Ω', 'klein-beschr', 'start');
          c.glow = BT.el(s, 'circle', { cx: 534, cy: 200, r: 30, class: 'deko' });
          const led = BT.zweipol(s, 'LED', 534, 160, 534, 240, { halb: 24, hilfeText: () => `LED vermelho no circuito da carga. Acende quando o transistor conduz. Corrente agora: ${BT.fmt(c.ic, 'A')}.` });
          led.sym.querySelector('path').style.fill = F.hex;
          BT.draht(s, [[534, 150], [534, 160]]); BT.draht(s, [[534, 240], [534, 260]]);
          BT.text(s, 566, 205, 'LED', 'beschr', 'start');
          c.fB = new BT.Fluss(s, 'M100,370 L100,400 L534,400 L534,340 L502,318 L500,310 L420,310 L420,200 L340,200 L200,200 L100,200 L100,230', 30);
          c.fC = new BT.Fluss(s, 'M700,300 L700,400 L534,400 L534,340 L506,320 L506,300 L534,280 L534,260 L534,50 L700,50 L700,150', 36);
          c.zustand = BT.text(s, 300, 440, '', 'beschr');
          c.kl = new BT.Kennlinie(s, { x: 70, y: 40, b: 230, h: 110, xmin: 0, xmax: 5, ymin: 0, ymax: 0.025, xname: 'V_E (V)', yname: 'I_C', titel: 'Curva de controle', fn: u => 0 });
        },
        aenderung(c) {
          const { Ue, Rb, B } = c.p, Ub = 9, Rc = 330, uf = BT.LEDFARBEN.rot.uf;
          const rechne = (u) => {
            // weicher Übergang der Basis-Emitter-Diode
            const ib = Math.max(0, (u - 0.62) / Rb) * BT.clamp((u - 0.5) / 0.2, 0, 1);
            const icMax = BT.ledArbeitspunkt(Ub - 0.15, Rc, uf).I;
            return { ib, ic: Math.min(B * ib, icMax), icMax };
          };
          c.kl.setFn(u => rechne(u).ic);
          const { ib, ic, icMax } = rechne(Ue);
          c.kl.setPunkt(Ue, ic);
          const uLed = ic > 1e-7 ? uf + 2 * VT * Math.log(ic / 0.02) : 0;
          const uce = Math.max(0.1, Ub - ic * Rc - Math.max(0, uLed));
          const zustand = ib < 1e-7 ? 'em corte' : ic < icMax * 0.98 ? 'região ativa' : 'saturação (todo ligado)';
          c.ib = ib; c.ic = ic; c.zst = zustand;
          BT.leuchte(c.glow, BT.LEDFARBEN.rot.rgb, ic / 0.02);
          c.glow.style.opacity = ic > 1e-5 ? 1 : 0;
          BT.setText(c.ueText, BT.fmt(Ue, 'V'));
          BT.setText(c.zustand, ('Estado: ' + zustand));
          c.fB.setV(ib > 1e-8 ? BT.vAusStrom(ib, 1e-3) : 0);
          c.fC.setV(ic > 1e-8 ? BT.vAusStrom(ic, 1e-3) : 0);
          c.anzeige('Corrente de base I_B', BT.fmt(ib, 'A'));
          c.anzeige('Corrente de coletor I_C', BT.fmt(ic, 'A'));
          c.anzeige('β · I_B (possível)', BT.fmt(B * ib, 'A'));
          c.anzeige('V_CE', BT.fmt(ib < 1e-7 ? Ub - 1e-9 : uce, 'V'));
          c.anzeige('Razão I_C / I_B', ib > 1e-9 ? Math.round(ic / ib) + '×' : '–');
          c.anzeige('Estado', zustand, zustand.startsWith('satura'));
        },
        update(c, dt) { c.fB.step(dt); c.fC.step(dt); },
      },
      {
        titel: 'Por dentro: os elétrons atravessam a base fina',
        beschreibung: 'O emissor (N) lança elétrons na base (P), que é muito fina. Poucos se recombinam ali com lacunas e saem pelo terminal da base (marcados em vermelho); a maioria chega ao coletor. Para facilitar a visualização, 1 em cada 10 elétrons vai para a base (β = 10); em um transistor real, β ≈ 100 a 500.',
        viewBox: '0 0 800 380',
        regler: [
          { id: 'Ube', label: 'Tensão base-emissor V_BE', min: 0.4, max: 0.78, schritt: 0.002, wert: 0.68, einheit: 'V' },
        ],
        setup(c) {
          const s = c.svg; c.e = []; c.akku = 0;
          BT.hilfe(BT.el(s, 'rect', { x: 100, y: 120, width: 190, height: 160, class: 'n-zone' }), 'Emissor (N⁺)', 'Dopagem N muito forte, com muitos elétrons livres. Com a tensão base-emissor acima de ≈ 0,6 V, ele “lança” elétrons na base.');
          BT.hilfe(BT.el(s, 'rect', { x: 290, y: 120, width: 60, height: 160, class: 'p-zone' }), 'Base (P)', 'Muito fina e pouco dopada. Poucos elétrons encontram uma lacuna aqui (contorno vermelho) e saem pelo terminal da base; a maioria passa direto.');
          BT.hilfe(BT.el(s, 'rect', { x: 350, y: 120, width: 340, height: 160, class: 'n-zone', opacity: 0.7 }), 'Coletor (N)', 'Região N grande. Seu campo elétrico atrai e recolhe os elétrons que vêm da base: essa é a grande corrente de coletor.');
          BT.el(s, 'rect', { x: 86, y: 114, width: 14, height: 172, class: 'metall' });
          BT.el(s, 'rect', { x: 690, y: 114, width: 14, height: 172, class: 'metall' });
          BT.hilfe(BT.el(s, 'rect', { x: 296, y: 106, width: 48, height: 14, class: 'metall' }), 'Terminal da base', () => `Por ele sai a pequena corrente de base. V_BE = ${BT.fmt(c.p.Ube, 'V')}.`);
          BT.text(s, 195, 305, 'Emissor (N⁺)', 'beschr'); BT.text(s, 320, 305, 'Base (P)', 'beschr'); BT.text(s, 520, 305, 'Coletor (N)', 'beschr');
          BT.text(s, 93, 100, 'E', 'gross-beschr'); BT.text(s, 697, 100, 'C', 'gross-beschr');
          // Basiszuleitung endet an der Beschriftung „B“ – die Beschriftung steht daneben, nicht auf der Leitung
          BT.text(s, 346, 68, 'B', 'gross-beschr', 'start');
          BT.draht(s, [[320, 106], [320, 62], [340, 62]]);
          c.lage = BT.el(s, 'g', { class: 'deko' });
          c.istText = BT.text(s, 400, 350, '', 'klein-beschr');
        },
        update(c, dt) {
          const Is = 1e-14, Ic = Is * Math.exp(c.p.Ube / VT), Ib = Ic / 10;
          const rate = Ic < 1e-6 ? 0 : BT.clamp(4 + 9 * Math.log10(Ic / 1e-6), 0, 45);
          c.akku += rate * dt;
          while (c.akku >= 1) {
            c.akku -= 1;
            c.zaehler = (c.zaehler || 0) + 1;
            const basis = c.zaehler % 10 === 0;
            const el = BT.el(c.lage, 'circle', { r: 4.5, class: 'e' });
            if (basis) el.setAttribute('stroke', 'var(--loch)'), el.setAttribute('stroke-width', 2.5);
            c.e.push({ el, x: 104, y: 130 + Math.random() * 140, basis, vy: (Math.random() - 0.5) * 30 });
          }
          c.e = c.e.filter(p => {
            if (p.basis && p.x > 300) { p.y -= 160 * dt; p.x += (320 - p.x) * 4 * dt; if (p.y < 60) { p.el.remove(); return false; } }
            else { p.x += (p.x < 290 ? 140 : p.x < 350 ? 120 : 230) * dt; p.y = BT.clamp(p.y + p.vy * dt, 126, 274); }
            if (p.x > 690) { p.el.remove(); return false; }
            p.el.setAttribute('cx', p.x.toFixed(1)); p.el.setAttribute('cy', p.y.toFixed(1));
            return true;
          });
          BT.setText(c.istText, `Elétrons por segundo na animação: ${rate.toFixed(0)} (escala logarítmica)`);
          c.anzeige('Corrente de coletor I_C', BT.fmt(Ic, 'A'));
          c.anzeige('Corrente de base I_B (β = 10)', BT.fmt(Ib, 'A'));
          c.anzeige('Corrente de emissor I_E', BT.fmt(Ic + Ib, 'A'));
          c.anzeige('Regra prática', '+60 mV em V_BE ≈ 10× I_C');
        },
      },
    ],
  });
})();
