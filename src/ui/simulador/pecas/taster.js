import { BT } from '../nucleo.js';

/* Bauteil: Schalter und Taster */
(() => {
  /* ---------- Lokales Schaltzeichen: Kontakt nach DIN EN 60617-7, senkrecht gezeichnet ----------
   * art: 'NO' Schließer, 'NC' Öffner, 'CO' Wechsler (Umschalter).
   * Bezug: x und Mitte m; Anschlüsse bei m − L (oben) und m + L (unten).
   * Unten liegt immer die Wurzel des Schaltglieds (gemeinsamer Anschluss), oben die festen Kontakte.
   * betaetigung: 'druck' (Taster: Druckknopf-Zeichen, kehrt selbsttätig zurück) oder 'hand' (Schalter, rastend).
   * Liefert { g, unten, no, nc, setzen(anteil 0…1) } – setzen bewegt Schaltglied und Betätigung. */
  const H = 30;   // halbe Länge des Schaltglieds
  function kontakt(s, x, m, art, opt = {}) {
    const L = opt.L || 80;
    const g = BT.el(s, 'g', { class: 'sym-kontakt' });
    const aus = { g, unten: [x, m + L] };
    const linie = (x1, y1, x2, y2, k = 'draht') => BT.el(g, 'line', { x1, y1, x2, y2, class: k });
    linie(x, m + L, x, m + H);                                   // Zuleitung zur Wurzel
    let ruhe, betaetigt;                                          // Spitze des Schaltglieds
    if (art === 'NA') {
      aus.no = [x, m - L];
      linie(x, m - L, x, m - H);
      ruhe = [x - 18, m - H - 2]; betaetigt = [x, m - H];
    } else if (art === 'NF') {
      aus.nc = [x, m - L];
      linie(x, m - L, x, m - H); linie(x, m - H, x + 18, m - H);   // Haken des Öffners
      ruhe = [x + 18, m - H - 4]; betaetigt = [x - 14, m - H - 2];
    } else {
      aus.no = [x - 20, m - L]; aus.nc = [x + 20, m - L];
      linie(x - 20, m - L, x - 20, m - H);
      linie(x + 20, m - L, x + 20, m - H); linie(x + 20, m - H, x + 8, m - H);
      ruhe = [x + 16, m - H - 4]; betaetigt = [x - 22, m - H - 4];
    }
    const glied = linie(x, m + H, ruhe[0], ruhe[1], 'draht dick');   // Schaltglied etwas kräftiger, damit es auch geschlossen erkennbar bleibt
    // Betätigung: gestrichelte Wirkverbindung nach links, am Ende das Betätigungszeichen
    const xa = x - (opt.weg || 80);
    const wirk = BT.el(g, 'line', { x1: x, y1: m, x2: xa, y2: m, class: 'draht duenn', 'stroke-dasharray': '5 4' });
    const knopf = BT.el(g, 'g');
    if ((opt.betaetigung || 'druck') === 'druck') {
      // Druckknopf (DIN EN 60617-2, 02-13-05): eckige Klammer
      BT.el(knopf, 'path', { d: `M ${xa - 7} ${m - 9} L ${xa} ${m - 9} L ${xa} ${m + 9} L ${xa - 7} ${m + 9}`, class: 'draht', fill: 'none' });
    } else {
      // Handbetätigung allgemein (02-13-01): kurzer Querstrich
      BT.el(knopf, 'line', { x1: xa, y1: m - 9, x2: xa, y2: m + 9, class: 'draht' });
    }
    const punkte = [aus.unten, aus.no, aus.nc].filter(Boolean);
    for (const p of punkte) BT.anschluss(g, p[0], p[1]);
    BT.treffer(g, xa - 10, m - L + 10, x - xa + 46, 2 * L - 20);
    if (opt.titel) BT.hilfe(g, opt.titel, opt.hilfeText || '');
    const xBei = (sp) => x + (sp[0] - x) * H / (m + H - sp[1]);   // Schaltglied auf Höhe m
    aus.setzen = (a) => {
      const sx = BT.lerp(ruhe[0], betaetigt[0], a), sy = BT.lerp(ruhe[1], betaetigt[1], a);
      glied.setAttribute('x2', sx.toFixed(1)); glied.setAttribute('y2', sy.toFixed(1));
      const xm = xBei([sx, sy]);
      wirk.setAttribute('x1', xm.toFixed(1));
      const schub = xm - xBei(ruhe);
      wirk.setAttribute('x2', (xa + schub).toFixed(1));
      knopf.setAttribute('transform', `translate(${schub.toFixed(1)},0)`);
    };
    aus.setzen(0);
    return aus;
  }

  const ARTNAME = {
    NA: 'Normalmente aberto (NA)',
    NF: 'Normalmente fechado (NF)',
    COM: 'Reversível (SPDT)',
  };

  // Prell-Animation
  const PER = 0.12, T_DRUECK = 0.01, T_LOS = 0.07, ZEITLUPE = 25, U = 5;
  const RP = 10000, RRC = 10000, VT_PLUS = 3.0, VT_MINUS = 1.8, DT = 2e-5;

  /** Zeitpunkte, an denen ein prellender Kontakt umschaltet: Liste [Zeit, geschlossen]. */
  function prellFolge(t0, dauer, endZu) {
    const ev = [[t0, endZu]];
    if (dauer <= 0) return ev;
    const n = 3 + Math.floor(Math.random() * 4), slot = dauer / n;
    for (let k = 0; k < n; k++) {
      const f = 0.25 + 0.45 * k / n, w = (1 - f) * (0.35 + 0.45 * Math.random());
      ev.push([t0 + k * slot + slot * f, !endZu]);
      ev.push([t0 + k * slot + slot * (f + w), endZu]);
    }
    return ev;
  }

  BT.register({
    id: 'taster',
    name: 'Chaves e botões',
    suchwoerter: ['schalter', 'taster', 'drucktaster', 'kippschalter', 'na', 'nf', 'wechsler', 'umschalter', 'prellen', 'entprellen', 'pull-up', 'pull-down', 'schmitt-trigger', 'button', 'switch'],
    symbol(svg) {
      // Schließer mit Druckknopf (Taster) nach DIN EN 60617
      BT.draht(svg, [[100, 92], [100, 66]]);
      BT.el(svg, 'line', { x1: 100, y1: 66, x2: 84, y2: 30, class: 'draht' });
      BT.draht(svg, [[100, 8], [100, 32]]);
      BT.el(svg, 'line', { x1: 92, y1: 48, x2: 48, y2: 48, class: 'draht duenn', 'stroke-dasharray': '5 4' });
      BT.el(svg, 'path', { d: 'M 41 39 L 48 39 L 48 57 L 41 57', class: 'draht', fill: 'none' });
    },
    sims: [
      {
        titel: 'Contato NA, NF e reversível, em botão e em chave',
        beschreibung: 'Escolha o contato e o mecanismo e acione. O botão de pulso volta sozinho ao ser solto; a chave fica na posição. Os símbolos sempre mostram o repouso; na animação, a parte móvel se mexe.',
        viewBox: '0 0 800 420',
        regler: [
          { id: 'art', label: 'Contato', typ: 'auswahl', wert: 'NA', optionen: [['NA', 'Normalmente aberto (NA)'], ['NF', 'Normalmente fechado (NF)'], ['COM', 'Reversível (SPDT)']] },
          { id: 'bauart', label: 'Mecanismo', typ: 'auswahl', wert: 'taster', optionen: [['taster', 'Botão de pulso (volta sozinho)'], ['schalter', 'Chave (fica na posição)']] },
          { id: 'druck', label: 'Acionar', typ: 'knopf', text: 'apertar' },
        ],
        setup(c) {
          c.betaetigt = false; c.los = 0; c.pos = 0; c.netz = null;
          BT.text(c.svg, 600, 380, 'Símbolo em repouso; a parte móvel se mexe', 'klein-beschr');
          c.zustand = BT.text(c.svg, 600, 170, '', 'beschr');
          c.zustand2 = BT.text(c.svg, 600, 196, '', 'klein-beschr');
          c.zustand3 = BT.text(c.svg, 600, 222, '', 'klein-beschr');
        },
        aenderung(c, was) {
          if (was === 'druck') {
            if (c.p.bauart === 'taster') { c.betaetigt = true; c.los = c.t + 1.2; }
            else c.betaetigt = !c.betaetigt;
            return;
          }
          c.betaetigt = false; c.pos = 0;                 // neue Kontakt- oder Bauart: in Ruhelage neu zeichnen
          if (c.netz) c.netz.remove();
          const s = c.netz = BT.el(c.svg, 'g');
          const art = c.p.art, x = 380, m = 250;
          BT.zweipol(s, 'bat', 100, 300, 100, 140, { hilfeText: 'Bateria de 4,5 V. Polo positivo (traço longo) embaixo, negativo em cima.' });
          BT.text(s, 76, 226, '4,5 V', 'beschr', 'end');
          BT.draht(s, [[100, 300], [100, 370], [x, 370], [x, 330]]);
          const taster = c.p.bauart === 'taster';
          c.k = kontakt(s, x, m, art, { betaetigung: taster ? 'druck' : 'hand', weg: 90,
            titel: ARTNAME[art], hilfeText: () => {
              const zu = c.pos > 0.5;
              const lage = zu ? 'acionado' : 'em repouso';
              const was = art === 'NA' ? (zu ? 'O contato está fechado.' : 'O contato está aberto.')
                : art === 'NF' ? (zu ? 'O contato está aberto.' : 'O contato está fechado.')
                  : (zu ? 'O terminal comum está ligado ao contato NA (à esquerda).'
                    : 'O terminal comum está ligado ao contato NF (à direita).');
              const bet = taster ? 'Botão de pulso (colchete no símbolo): volta sozinho.'
                : 'Acionamento manual (barra no símbolo): fica na posição.';
              return `Agora ${lage}. ${was} ${bet}`;
            } });
          BT.text(s, x + 40, m + 5, ARTNAME[art], 'beschr', 'start');
          BT.text(s, x - 90, m + 34, taster ? 'Botão de pulso' : 'Acionamento manual', 'klein-beschr');
          const lampe = (y, titel, text) => {
            const glow = BT.el(s, 'circle', { cx: 240, cy: y, r: 15, class: 'deko' });
            BT.zweipol(s, 'lampe', 280, y, 200, y, { halb: 22, hilfe: [titel, ''], hilfeText: text });
            return glow;
          };
          c.glows = [];
          if (art === 'COM') {
            BT.draht(s, [[100, 140], [100, 100]]);
            BT.knoten(s, 100, 100);
            BT.draht(s, [c.k.no, [x - 20, 100], [280, 100]]);
            BT.draht(s, [[200, 100], [100, 100]]);
            BT.draht(s, [c.k.nc, [x + 20, 40], [280, 40]]);
            BT.draht(s, [[200, 40], [100, 40], [100, 100]]);
            c.glows.push(lampe(100, 'Lâmpada no contato NA', () => `Acende só enquanto o contato está acionado. Agora: ${c.pos > 0.5 ? 'acesa' : 'apagada'}.`));
            c.glows.push(lampe(40, 'Lâmpada no contato NF', () => `Acende em repouso. Agora: ${c.pos > 0.5 ? 'apagada' : 'acesa'}.`));
            BT.text(s, 240, 132, 'Lâmpada 1 (NA)', 'klein-beschr');
            BT.text(s, 240, 72, 'Lâmpada 2 (NF)', 'klein-beschr');
            c.fluss = [new BT.Fluss(s, `M100,140 L100,100 L200,100 L280,100 L${x - 20},100 L${x - 20},170 L${x},330 L${x},370 L100,370 L100,300`, 26),
              new BT.Fluss(s, `M100,140 L100,100 L100,40 L200,40 L280,40 L${x + 20},40 L${x + 20},170 L${x},330 L${x},370 L100,370 L100,300`, 30)];
          } else {
            const oben = art === 'NA' ? c.k.no : c.k.nc;
            BT.draht(s, [oben, [x, 100], [280, 100]]);
            BT.draht(s, [[200, 100], [100, 100], [100, 140]]);
            c.glows.push(lampe(100, 'Lâmpada', () => `Agora ${c.leuchtet ? 'acesa' : 'apagada'}. ${art === 'NA' ? 'No contato NA, ela acende enquanto está acionado.' : 'No contato NF, ela acende em repouso e apaga ao acionar.'}`));
            BT.text(s, 240, 132, 'Lâmpada', 'klein-beschr');
            c.fluss = [new BT.Fluss(s, `M100,140 L100,100 L200,100 L280,100 L${x},100 L${x},330 L${x},370 L100,370 L100,300`, 28)];
          }
        },
        update(c, dt) {
          if (c.p.bauart === 'taster' && c.betaetigt && c.t > c.los) c.betaetigt = false;
          const ziel = c.betaetigt ? 1 : 0;
          c.pos += BT.clamp(ziel - c.pos, -8 * dt, 8 * dt);
          c.k.setzen(c.pos);
          const zu = c.pos > 0.98, offen = c.pos < 0.02;
          const art = c.p.art;
          let an = [];
          if (art === 'NA') an = [zu];
          else if (art === 'NF') an = [offen];
          else an = [zu, offen];
          c.leuchtet = an[0];
          an.forEach((a, i) => {
            BT.leuchte(c.glows[i], [250, 204, 21], a ? 1 : 0);
            c.glows[i].style.opacity = a ? 1 : 0;
            c.fluss[i].setV(a ? 70 : 0); c.fluss[i].sichtbar(a); c.fluss[i].step(dt);
          });
          const taster = c.p.bauart === 'taster';
          BT.setText(c.zustand, c.betaetigt ? 'acionado' : 'repouso');
          BT.setText(c.zustand2, art === 'COM' ? (zu ? 'COM ↔ NA: lâmpada 1 acesa' : offen ? 'COM ↔ NF: lâmpada 2 acesa' : 'contato em movimento')
            : (an[0] ? 'Circuito fechado' : 'Circuito aberto'));
          BT.setText(c.zustand3, taster ? 'Botão de pulso: volta sozinho ao ser solto'
            : 'Chave: fica na posição');
          c.anzeige('Contato', ARTNAME[art]);
          c.anzeige('Acionamento', c.betaetigt ? 'acionado' : 'repouso', c.betaetigt);
          if (art === 'COM') {
            c.anzeige('Lâmpada 1 (NA)', an[0] ? 'acesa' : 'apagada');
            c.anzeige('Lâmpada 2 (NF)', an[1] ? 'acesa' : 'apagada');
          } else {
            c.anzeige('Lâmpada 1 (NA)', art === 'NA' ? (an[0] ? 'acesa' : 'apagada') : '–');
            c.anzeige('Lâmpada 2 (NF)', art === 'NF' ? (an[0] ? 'acesa' : 'apagada') : '–');
          }
          c.anzeige('Depois de soltar', taster ? 'volta ao repouso' : 'fica como está');
        },
      },
      {
        titel: 'Repique em câmera lenta, e como filtrar',
        beschreibung: 'Um dedo aperta o botão várias vezes. Ao fechar e ao abrir, o contato repica: liga e desliga várias vezes em poucos milissegundos. Sem filtro, o microcontrolador conta cada repique como um aperto. Experimente o filtro RC com Schmitt trigger ou o filtro por software. <i>Câmera lenta: 25×; cada ciclo dura 120 ms.</i>',
        viewBox: '0 0 800 540',
        regler: [
          { id: 'pull', label: 'Ligação', typ: 'auswahl', wert: 'up', optionen: [['up', 'Pull-up'], ['down', 'Pull-down']] },
          { id: 'modus', label: 'Filtro de repique', typ: 'auswahl', wert: 'nenhuma', optionen: [['nenhuma', 'nenhum'], ['rc', 'RC + Schmitt trigger'], ['sw', 'Software']] },
          { id: 'prell', label: 'Duração do repique', min: 0, max: 0.01, schritt: 0.0005, wert: 0.004, einheit: 's' },
          { id: 'tau', label: 'Constante de tempo τ = R·C', min: 0.001, max: 0.02, schritt: 0.0005, wert: 0.006, einheit: 's', aktivWenn: (p) => p.modus === 'rc' },
          { id: 'warte', label: 'Tempo de espera (software)', min: 0.001, max: 0.02, schritt: 0.0005, wert: 0.008, einheit: 's', aktivWenn: (p) => p.modus === 'sw' },
        ],
        setup(c) {
          c.ts = 0; c.zyklus = -1; c.ev = []; c.zu = false; c.finger = false; c.uc = U; c.schmitt = true;
          c.erkannt = false; c.stabilSeit = 0; c.gezaehlt = 0; c.echt = 0; c.tErst = null; c.verz = null; c.netz = null; c.letzteProbe = -1;
        },
        aenderung(c, was) {
          const pu = c.p.pull === 'up';
          if (was === 'prell' || (c.netz && was === 'tau') || (c.netz && was === 'warte')) return;
          if (c.netz) c.netz.remove();
          const s = c.netz = BT.el(c.svg, 'g');
          // Zustände neu beginnen
          c.uc = pu ? U : 0; c.schmitt = pu; c.erkannt = false; c.gezaehlt = 0; c.echt = 0; c.verz = null; c.tErst = null;
          BT.zweipol(s, 'bat', 60, 120, 60, 260, { hilfeText: 'Alimentação de 5 V do botão e do microcontrolador.' });
          BT.text(s, 38, 196, '5 V', 'beschr', 'end');
          BT.draht(s, [[60, 120], [60, 60], [200, 60]]);
          BT.draht(s, [[60, 260], [60, 330], [200, 330]]);
          BT.knoten(s, 200, 190);
          const rHilfe = pu
            ? 'Resistor de pull-up de 10 kΩ: mantém a entrada em 5 V enquanto o botão está aberto. Apertado, a entrada vai ao terra (ativo em nível baixo).'
            : 'Resistor de pull-down de 10 kΩ: mantém a entrada em 0 V enquanto o botão está aberto. Apertado, a entrada vai a 5 V (ativo em nível alto).';
          const tHilfe = () => `Repica por cerca de ${BT.fmt(c.p.prell, 's')} depois de cada fechamento e abertura. Agora ${c.zu ? 'fechado' : 'aberto'}.`;
          if (pu) {
            BT.zweipol(s, 'R', 200, 60, 200, 170, { halb: 26, hilfe: ['Resistor de pull-up', ''], hilfeText: rHilfe });
            BT.text(s, 218, 120, 'R_P = 10 kΩ', 'klein-beschr', 'start');
            BT.draht(s, [[200, 170], [200, 210]]);
            c.k = kontakt(s, 200, 270, 'NA', { L: 60, weg: 70, titel: 'Botão (NA)', hilfeText: tHilfe });
            BT.text(s, 130, 306, 'Botão', 'klein-beschr');
          } else {
            c.k = kontakt(s, 200, 115, 'NA', { L: 55, weg: 70, titel: 'Botão (NA)', hilfeText: tHilfe });
            BT.text(s, 130, 150, 'Botão', 'klein-beschr');
            BT.draht(s, [[200, 170], [200, 210]]);
            BT.zweipol(s, 'R', 200, 210, 200, 330, { halb: 26, hilfe: ['Resistor de pull-down', ''], hilfeText: rHilfe });
            BT.text(s, 218, 275, 'R_P = 10 kΩ', 'klein-beschr', 'start');
          }
          BT.knoten(s, 200, 330);
          const mc = BT.block(s, 560, 130, 170, 120, 'µC', { ein: ['links', 0.5], gnd: ['unten', 0.5] }, {
            titel: 'Microcontrolador',
            hilfeText: () => `Conta cada passagem para “apertado” como um aperto. Até agora, ${c.gezaehlt} contados para ${c.echt} apertos reais.${c.p.modus === 'sw' ? ` Filtro por software: um estado novo só vale depois de ${BT.fmt(c.p.warte, 's')} sem mudança.` : ''}` });
          c.zText = BT.text(s, 645, 200, '', 'beschr');
          BT.text(s, 645, 226, c.p.modus === 'sw' ? 'Filtro por software' : 'Contador', 'klein-beschr');
          BT.draht(s, [mc.gnd, [645, 330], [370, 330]]);
          if (c.p.modus === 'rc') {
            BT.draht(s, [[200, 190], [250, 190]]);
            BT.zweipol(s, 'R', 250, 190, 330, 190, { halb: 22, hilfe: ['Resistor do filtro RC', ''],
              hilfeText: () => `R = 10 kΩ. Junto com C, dá τ = R·C = ${BT.fmt(c.p.tau, 's')}.` });
            BT.text(s, 290, 172, 'R = 10 kΩ', 'klein-beschr');
            BT.draht(s, [[330, 190], [370, 190]]);
            BT.knoten(s, 370, 190);
            BT.zweipol(s, 'C', 370, 190, 370, 330, { halb: 14, hilfe: ['Capacitor do filtro RC', ''],
              hilfeText: () => `C = ${BT.fmt(c.p.tau / RRC, 'F')}, agora com ${BT.fmt(c.uc, 'V')}. Sua tensão muda tão devagar que os repiques curtos quase não a alteram.` });
            c.cText = BT.text(s, 392, 265, '', 'klein-beschr', 'start');
            BT.knoten(s, 370, 330);
            BT.draht(s, [[370, 330], [200, 330]]);
            BT.draht(s, [[370, 190], [430, 190]]);
            // Schmitt-Trigger nach DIN EN 60617-12: Rechteck mit „1“ und Hysteresezeichen
            const st = BT.block(s, 430, 160, 60, 60, '', { ein: ['links', 0.5], aus: ['rechts', 0.5] }, {
              titel: 'Schmitt trigger',
              hilfeText: () => `Porta com dois limiares: só passa a 1 acima de ${BT.fmt(VT_PLUS, 'V')} e só volta a 0 abaixo de ${BT.fmt(VT_MINUS, 'V')}. No meio, mantém o estado. Agora: ${c.schmitt ? '1' : '0'}.` });
            BT.text(s, 448, 198, '1', 'beschr');
            BT.el(s, 'path', { d: 'M 458 202 L 472 202 L 472 180 L 482 180 M 466 202 L 466 180 L 478 180', class: 'draht duenn', fill: 'none' });
            BT.text(s, 460, 240, 'Schmitt trigger', 'klein-beschr');
            BT.draht(s, [st.aus, mc.ein]);
            BT.text(s, 525, 180, 'entrada', 'klein-beschr');
          } else {
            BT.draht(s, [[200, 190], mc.ein]);
            BT.draht(s, [[370, 330], [200, 330]]);
            BT.text(s, 470, 180, 'entrada', 'klein-beschr');
          }
          // Zeitdiagramme
          const kurven = [{ klasse: 'kurve2', name: 'entrada direta' }];
          if (c.p.modus === 'rc') kurven.push({ klasse: 'kurve1', name: 'Capacitor' }, { klasse: 'kurve3', name: 'Limiares' }, { klasse: 'kurve3' });
          c.g1 = new BT.Zeitgraph(s, { x: 80, y: 366, b: 690, h: 74, spanne: PER, ymin: -0.3, ymax: 5.5, ymaxText: '5 V', yminText: '0 V',
            titel: 'Tensão na entrada (120 ms)', kurven });
          c.g2 = new BT.Zeitgraph(s, { x: 80, y: 486, b: 690, h: 36, spanne: PER, ymin: -0.2, ymax: 2.3, ymaxText: 'dedo', yminText: 'detectado',
            titel: 'Aperto do botão', kurven: [{ klasse: 'kurve1', name: 'dedo apertando' }, { klasse: 'kurve2', name: 'detectado pelo µC' }],
            hilfe: 'Em cima: quando o dedo realmente aperta. Embaixo: o que o microcontrolador entende. Cada subida conta como um aperto.' });
          c.ts = Math.floor(c.ts / PER) * PER; c.zyklus = -1; c.ev = []; c.zu = false; c.finger = false; c.letzteProbe = -1;
        },
        update(c, dt) {
          const pu = c.p.pull === 'up', rc = c.p.modus === 'rc', sw = c.p.modus === 'sw';
          const C = c.p.tau / RRC;
          const ziel = c.ts + dt / ZEITLUPE;
          const knoten = () => {
            if (rc) {
              if (c.zu) return pu ? 0 : U;
              return pu ? (U * RRC + c.uc * RP) / (RP + RRC) : c.uc * RP / (RP + RRC);
            }
            return c.zu ? (pu ? 0 : U) : (pu ? U : 0);
          };
          const punkt = () => {
            const w = [knoten()];
            if (rc) w.push(c.uc, VT_PLUS, VT_MINUS);
            c.g1.add(c.ts, w);
            c.g2.add(c.ts, [c.finger ? 2.1 : 1.2, c.erkannt ? 1 : 0]);
          };
          while (c.ts < ziel) {
            c.ts += DT;
            const z = Math.floor(c.ts / PER);
            if (z !== c.zyklus) {                                    // neuer Durchgang: Drücken und Loslassen planen
              c.zyklus = z;
              const t0 = z * PER;
              c.ev = prellFolge(t0 + T_DRUECK, c.p.prell, true).concat(prellFolge(t0 + T_LOS, c.p.prell * 0.5, false));
            }
            const ph = c.ts - c.zyklus * PER;
            const finger = ph >= T_DRUECK && ph < T_LOS;
            if (finger && !c.finger) { c.echt++; c.tErst = c.ts; }
            if (finger !== c.finger) { punkt(); c.finger = finger; punkt(); }
            let wechsel = false;
            while (c.ev.length && c.ev[0][0] <= c.ts) { const zu = c.ev.shift()[1]; if (zu !== c.zu) { punkt(); c.zu = zu; wechsel = true; } }
            // RC-Glied
            if (rc) {
              const zuU = pu ? 0 : U;
              if (c.zu) c.uc += (zuU - c.uc) * DT / (RRC * C);
              else c.uc += ((pu ? U : 0) - c.uc) * DT / ((RP + RRC) * C);
              if (c.uc > VT_PLUS) c.schmitt = true;
              if (c.uc < VT_MINUS) c.schmitt = false;
            }
            const roh = knoten() > 2.5;                               // logischer Pegel am Eingang
            const pegel = rc ? c.schmitt : roh;
            const gedr = pu ? !pegel : pegel;
            let neu = c.erkannt;
            if (sw) {
              if (wechsel) c.stabilSeit = c.ts;
              if (gedr !== c.erkannt && c.ts - c.stabilSeit >= c.p.warte) neu = gedr;
            } else neu = gedr;
            if (neu !== c.erkannt) {
              punkt(); c.erkannt = neu; punkt();
              if (neu) { c.gezaehlt++; if (c.tErst != null) { c.verz = c.ts - c.tErst; c.tErst = null; } }
            }
            if (wechsel) punkt();
            if (c.ts - c.letzteProbe >= 1e-4) { c.letzteProbe = c.ts; punkt(); }
          }
          c.k.setzen(c.zu ? 1 : 0);
          BT.setText(c.zText, `contados: ${c.gezaehlt}`);
          if (c.cText) BT.setText(c.cText, 'C = ' + BT.fmt(C, 'F'));
          const fehl = c.gezaehlt - c.echt;
          c.anzeige('dedo', c.finger ? 'apertando' : 'solto');
          c.anzeige('Contato', c.zu ? 'fechado' : 'aberto');
          c.anzeige('Tensão na entrada', BT.fmt(knoten(), 'V'));
          if (rc) c.anzeige('Tensão no capacitor', BT.fmt(c.uc, 'V'));
          c.anzeige('Apertos reais', String(c.echt));
          c.anzeige('Contados pelo µC', String(c.gezaehlt), Math.abs(fehl) > 1);
          c.anzeige('Atraso na detecção', c.verz == null ? '–' : BT.fmt(c.verz, 's'));
          c.anzeige('Resultado', Math.abs(fehl) > 1 ? 'contagem repetida' : 'filtrado, sem repique', Math.abs(fehl) > 1);
        },
      },
    ],
  });
})();
