/* Núcleo do simulador de componentes: desenho em SVG, gráficos, ajuda e animação.
 * Adaptado de https://github.com/FrankG65/electronic-components, © 2026 FrankG65, licença MIT (arquivo LICENSE).
 * Mudanças: textos em português, estilos sem atributo style (política de segurança do servidor), encerramento
 * ao sair da tela e pausa fora da área visível. Os nomes internos continuam em alemão, como no original. */

const NS = 'http://www.w3.org/2000/svg';

export const BT = {
  liste: [],
  register(b) { this.liste.push(b); },
  finde(id) { return this.liste.find(b => b.id === id); },
};

/** SVG-Element erzeugen und anhängen. */
BT.el = function (parent, tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) {
    if (k === 'style') e.style.cssText = attrs[k];   // o atributo seria barrado pela política de segurança
    else e.setAttribute(k, attrs[k]);
  }
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};

BT.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
BT.lerp = (a, b, t) => a + (b - a) * t;

/** Zahl mit SI-Vorsatz und deutschem Dezimalkomma formatieren, z. B. 0.0123 A → „12,3 mA“. */
BT.fmt = function (v, einheit = '', stellen = 3) {
  if (!isFinite(v)) return '–';
  const ohneAbstand = einheit === '°' || einheit === '%';
  if (v === 0) return '0' + (ohneAbstand ? '' : ' ') + einheit;
  if (Math.abs(v) < 1e-13) return '≈ 0 ' + einheit;   // unter 0,1 pA bzw. 0,1 pV: praktisch null
  // Winkel, Prozent, Pegel und Temperaturen ohne SI-Vorsatz (kein „m°“ oder „k%“)
  if (['°', '%', 'dB', 'dBV', '°C', 'K', 'rpm'].includes(einheit)) {
    const dez = Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
    let s0 = v.toFixed(dez);
    if (s0.includes('.')) s0 = s0.replace(/0+$/, '').replace(/\.$/, '');
    s0 = s0.replace(/^-/, '−');
    return s0.replace('.', ',') + (ohneAbstand ? '' : ' ') + einheit;
  }
  const vorsatz = [['T', 1e12], ['G', 1e9], ['M', 1e6], ['k', 1e3], ['', 1], ['m', 1e-3], ['µ', 1e-6], ['n', 1e-9], ['p', 1e-12]];
  const a = Math.abs(v);
  let p = vorsatz.find(([, f]) => a >= f * 0.9995) || vorsatz[vorsatz.length - 1];
  const x = v / p[1];
  let s = x.toPrecision(stellen);
  if (s.includes('e')) s = String(Number(s));
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  s = s.replace(/^-/, '−');                                    // echtes Minuszeichen statt Bindestrich
  return s.replace('.', ',') + ' ' + p[0] + einheit;
};

/* ---------- Maus-Hilfe (Tooltips) für Schaltungsteile ---------- */

/** Gemeinsame Hilfetexte der Standard-Schaltsymbole (für beide Oberflächen). */
BT.HILFE_TYP = {
  R: ['Resistor', 'Limita a corrente: quanto maior R, menor a corrente (I = V / R). A energia elétrica se transforma em calor.'],
  C: ['Capacitor', 'Duas placas condutoras separadas por um isolante. Armazena carga no campo elétrico; a corrente contínua não o atravessa.'],
  L: ['Indutor', 'Fio enrolado. Com corrente, cria um campo magnético e se opõe a qualquer variação dela (autoindução).'],
  D: ['Diodo', 'Válvula elétrica: só conduz do anodo (triângulo) para o catodo (barra), e a partir de cerca de 0,7 V.'],
  LED: ['LED (diodo emissor de luz)', 'Acende com corrente no sentido direto (triângulo → barra). Sempre precisa de um resistor em série.'],
  Z: ['Diodo Zener', 'Trabalha em polarização reversa: a partir da tensão Zener ele conduz e mantém a tensão quase constante.'],
  bat: ['Bateria (fonte de tensão)', 'Traço longo e fino = polo positivo, traço curto e grosso = polo negativo. Ela empurra os elétrons do polo negativo, pelo circuito, até o positivo.'],
  lampe: ['Lâmpada', 'Acende quando há corrente.'],
  quelle: ['Fonte de tensão ajustável', 'Fornece a tensão ajustada no controle.'],
  schalter: ['Chave', 'Fecha ou abre o circuito. Só há corrente com a chave fechada.'],
};
BT.HILFE_DRAHT = ['Fio (cobre)', 'Liga os componentes. Sua resistência é tão pequena que em geral pode ser desprezada.'];
BT.HILFE_KNOTEN = ['Nó', 'Aqui a corrente se divide. Lei dos nós: tudo o que entra também sai.'];

/**
 * Hilfe an ein SVG-Element hängen. text darf eine Funktion sein (wird beim Anzeigen ausgewertet → aktuelle Werte).
 * opt.fokus = false: nicht per Tab-Taste anspringbar (z. B. für Leitungen).
 */
BT.hilfe = function (el, titel, text, opt = {}) {
  if (!el) return el;
  el._hilfe = { titel, text };
  el.classList.add('hat-hilfe');
  if (opt.fokus !== false) {
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', titel + ': ' + (typeof text === 'function' ? '' : String(text).replace(/<[^>]+>/g, '')));
  }
  return el;
};

/** Unsichtbare, größere Trefferfläche (damit dünne Teile leicht zu treffen sind). */
BT.treffer = (parent, x, y, b, h) => BT.el(parent, 'rect', { x, y, width: b, height: h, class: 'treffer' });

(function hilfeTooltip() {
  let tip = null, aktuell = null, touchTimer = null;
  const holeTip = () => {
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'hilfe-tip'; tip.setAttribute('role', 'tooltip');
      document.body.appendChild(tip);
    }
    return tip;
  };
  const zeige = (el, x, y) => {
    const t = holeTip(), hl = el._hilfe;
    const text = (typeof hl.text === 'function' ? hl.text() : hl.text);
    t.innerHTML = `<b>${BT.subHtml(hl.titel)}</b><span>${BT.subNurHtml(text)}</span>`;
    t.classList.add('sichtbar');
    const b = t.offsetWidth, hoehe = t.offsetHeight;
    let left = x + 16, top = y + 18;
    if (left + b > innerWidth - 8) left = Math.max(8, x - b - 12);
    if (top + hoehe > innerHeight - 8) top = Math.max(8, y - hoehe - 12);
    t.style.left = left + 'px'; t.style.top = top + 'px';
    if (aktuell && aktuell !== el) aktuell.classList.remove('hilfe-aktiv');
    aktuell = el; el.classList.add('hilfe-aktiv');
  };
  const verstecke = () => {
    if (tip) tip.classList.remove('sichtbar');
    if (aktuell) aktuell.classList.remove('hilfe-aktiv');
    aktuell = null;
  };
  BT.hilfeZeigen = zeige; BT.hilfeVerstecken = verstecke;
  const finde = (z) => (z && z.closest ? z.closest('.hat-hilfe') : null);
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const el = finde(e.target);
    if (el) zeige(el, e.clientX, e.clientY); else if (aktuell && !aktuell.matches(':focus')) verstecke();
  }, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    const el = finde(e.target);
    if (e.pointerType !== 'touch') return;
    clearTimeout(touchTimer);
    if (el) { zeige(el, e.clientX, e.clientY); touchTimer = setTimeout(verstecke, 4000); } else verstecke();
  });
  document.addEventListener('focusin', (e) => {
    const el = finde(e.target);
    if (el && el._hilfe) { const r = el.getBoundingClientRect(); zeige(el, r.left + r.width / 2, r.bottom); }
  });
  document.addEventListener('focusout', (e) => { if (finde(e.target)) verstecke(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') verstecke(); });
  addEventListener('scroll', () => { if (aktuell && !aktuell.matches(':focus')) verstecke(); }, { passive: true });
})();

/* ---------- Schaltsymbole als Zweipole ---------- */

/**
 * Zeichnet einen Zweipol (Symbol nach DIN EN 60617) zwischen zwei Punkten inkl. Zuleitungen.
 * typ: R, C, Cel, L, D, LED, Z, bat, lampe, schalter, quelle
 * Rückgabe: { g, sym } – sym ist die Gruppe des eigentlichen Symbols (für Hervorhebungen).
 */
BT.zweipol = function (parent, typ, x1, y1, x2, y2, opt = {}) {
  const g = BT.el(parent, 'g', { class: 'zweipol ' + (opt.klasse || '') });
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const h = opt.halb || 20; // halbe Symbollänge
  BT.el(g, 'line', { x1, y1, x2: mx - ux * h, y2: my - uy * h, class: 'draht' });
  BT.el(g, 'line', { x1: mx + ux * h, y1: my + uy * h, x2, y2, class: 'draht' });
  const winkel = Math.atan2(dy, dx) * 180 / Math.PI;
  const s = BT.el(g, 'g', { transform: `translate(${mx},${my}) rotate(${winkel})` });
  const L = (a) => BT.el(s, 'line', Object.assign({ class: 'draht' }, a));
  switch (typ) {
    case 'R':
      BT.el(s, 'rect', { x: -h, y: -8, width: 2 * h, height: 16, class: 'symbol' });
      break;
    case 'C':
      L({ x1: -h, y1: 0, x2: -4, y2: 0 }); L({ x1: 4, y1: 0, x2: h, y2: 0 });
      L({ x1: -4, y1: -15, x2: -4, y2: 15, class: 'draht dick' });
      L({ x1: 4, y1: -15, x2: 4, y2: 15, class: 'draht dick' });
      break;
    case 'L':
      BT.el(s, 'rect', { x: -h, y: -7, width: 2 * h, height: 14, class: 'symbol gefuellt' });
      break;
    case 'Cel':   // gepolter Elektrolytkondensator: Pluspol (x1-Seite) offen, Minuspol gefüllt, „+“ am Pluspol
      L({ x1: -h, y1: 0, x2: -4, y2: 0 }); L({ x1: 4, y1: 0, x2: h, y2: 0 });
      L({ x1: -4, y1: -15, x2: -4, y2: 15, class: 'draht dick' });
      BT.el(s, 'rect', { x: 3, y: -15, width: 5, height: 30, class: 'symbol gefuellt' });
      BT.el(s, 'text', { x: -10, y: -18, class: 'klein-beschr', 'text-anchor': 'middle', transform: `rotate(${-Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI} -10 -18)` }, '+');
      break;
    case 'D': case 'LED': case 'Z':
      L({ x1: -h, y1: 0, x2: h, y2: 0 });
      BT.el(s, 'path', { d: 'M -9 -11 L 9 0 L -9 11 Z', class: 'symbol' });
      L({ x1: 9, y1: -11, x2: 9, y2: 11, class: 'draht dick' });
      if (typ === 'Z') L({ x1: 9, y1: 11, x2: 4, y2: 11, class: 'draht dick' });
      if (opt.varicap) L({ x1: 15, y1: -11, x2: 15, y2: 11, class: 'draht dick' });   // Kapazitätsdiode: zweite Platte
      if (typ === 'LED') {
        for (const o of [0, 8]) {
          L({ x1: -1 + o, y1: -14, x2: 7 + o, y2: -23, class: 'draht duenn' });
          BT.el(s, 'path', { d: `M ${7 + o} -23 l -6 1 l 3 4 z`, class: 'pfeilspitze' });
        }
      }
      break;
    case 'bat':
      L({ x1: -h, y1: 0, x2: -3, y2: 0 }); L({ x1: 4, y1: 0, x2: h, y2: 0 });
      L({ x1: -3, y1: -16, x2: -3, y2: 16, class: 'draht dick' }); // Pluspol (lang)
      L({ x1: 4, y1: -8, x2: 4, y2: 8, class: 'draht dicker' });   // Minuspol (kurz)
      break;
    case 'lampe':
      BT.el(s, 'circle', { cx: 0, cy: 0, r: h * 0.7, class: 'symbol' });
      L({ x1: -h * 0.5, y1: -h * 0.5, x2: h * 0.5, y2: h * 0.5 });
      L({ x1: -h * 0.5, y1: h * 0.5, x2: h * 0.5, y2: -h * 0.5 });
      L({ x1: -h, y1: 0, x2: -h * 0.7, y2: 0 }); L({ x1: h * 0.7, y1: 0, x2: h, y2: 0 });
      break;
    case 'quelle':
      BT.el(s, 'circle', { cx: 0, cy: 0, r: h * 0.7, class: 'symbol' });
      if (opt.wechsel) {
        // Wechselspannungsquelle nach DIN EN 60617: Sinuslinie im Kreis, quer zur Leitung lesbar
        const r = h * 0.45;
        BT.el(s, 'path', { d: `M ${-r} 0 C ${-r / 2} ${-r * 1.1}, 0 ${-r * 1.1}, 0 0 S ${r / 2} ${r * 1.1}, ${r} 0`,
          class: 'draht', fill: 'none', transform: 'rotate(90)' });
      } else {
        L({ x1: -h * 0.7, y1: 0, x2: h * 0.7, y2: 0 });   // Gleichspannungsquelle: Strich in Leitungsrichtung
      }
      L({ x1: -h, y1: 0, x2: -h * 0.7, y2: 0 }); L({ x1: h * 0.7, y1: 0, x2: h, y2: 0 });
      break;
    case 'schalter': {
      BT.el(s, 'circle', { cx: -h, cy: 0, r: 3, class: 'knoten' });
      BT.el(s, 'circle', { cx: h, cy: 0, r: 3, class: 'knoten' });
      const hebel = L({ x1: -h, y1: 0, x2: h, y2: -14, class: 'draht dick schalthebel' });
      s.setAttribute('data-h', h);
      g.setzen = (zu) => hebel.setAttribute('y2', zu ? 0 : -14);
      break;
    }
  }
  // Zusatzteile gehören zum Symbol und werden deshalb in dessen eigenem Koordinatensystem
  // gezeichnet (Mitte = 0, Symbol reicht von −h bis +h). So können sie nicht verrutschen.
  // kern: 1 oder 2 Striche über dem Symbol (Eisen- bzw. Ferritkern einer Spule).
  if (opt.kern) {
    const anzahl = opt.kern === true ? 1 : opt.kern;
    for (let i = 0; i < anzahl; i++) L({ x1: -h, y1: -12 - i * 6, x2: h, y2: -12 - i * 6, class: 'draht' });
  }
  BT.treffer(s, -h - 4, -24, 2 * h + 8, 48);
  if (opt.hilfe !== false) {
    const [titel, text] = opt.hilfe || BT.HILFE_TYP[typ] || [typ, ''];
    BT.hilfe(g, titel, opt.hilfeText || text);
  }
  BT.anschluss(g, x1, y1); BT.anschluss(g, x2, y2);
  return { g, sym: s, a: [x1, y1], b: [x2, y2] };
};

/* ---------- Anschlusspunkte: Grundlage der automatischen Geometrieprüfung ---------- */

/** Merkt einen Anschlusspunkt (Pin, Knoten, Leitungsende) am zugehörigen SVG.
 *  Die Prüfung im Selbsttest verlangt, dass jedes Leitungsende auf einem solchen Punkt liegt. */
BT.anschluss = function (el, x, y) {
  const alt = el.dataset.pins ? el.dataset.pins + ';' : '';
  el.dataset.pins = alt + x.toFixed(2) + ',' + y.toFixed(2);
  return el;
};

/** Lötpunkt/Knoten zeichnen. */
BT.knoten = (parent, x, y) => BT.anschluss(BT.hilfe(BT.el(parent, 'circle', { cx: x, cy: y, r: 3.5, class: 'knoten' }), ...BT.HILFE_KNOTEN, { fokus: false }), x, y);

/** Text (Beschriftung) zeichnen. */
BT.text = function (parent, x, y, t, klasse = 'beschr', anker = 'middle') {
  const e = BT.el(parent, 'text', { x, y, class: klasse, 'text-anchor': anker });
  BT.setText(e, t);
  return e;
};

/** Text setzen; „X_Y“ wird als X mit tiefgestelltem Y dargestellt (z. B. R_V, U_aus). */
BT.setText = function (e, t) {
  t = String(t);
  if (e._t === t) return;
  e._t = t;
  if (!t.includes('_')) { e.textContent = t; return; }
  e.textContent = '';
  t.split(/(_[A-Za-z0-9À-ú]+(?:,[A-Za-z]+)*)/).forEach(teil => {
    if (!teil) return;
    if (teil[0] === '_') BT.el(e, 'tspan', { 'baseline-shift': 'sub', 'font-size': '75%' }, teil.slice(1));
    else BT.el(e, 'tspan', {}, teil);
  });
};

/** Gleiche Umwandlung für HTML-Text. */
/** Nur Tiefstellung, HTML bleibt erhalten (für Beschreibungstexte). */
BT.subNurHtml = (t) => String(t || '').replace(/([A-Za-zβτ])_([A-Za-z0-9À-ú]+)/g, '$1<sub>$2</sub>');
BT.subHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/_([A-Za-z0-9À-ú]+)/g, '<sub>$1</sub>');

/** Linienzug aus Punktliste. */
BT.draht = function (parent, punkte, klasse = 'draht') {
  const g = BT.el(parent, 'g');
  const pts = punkte.map(p => p.join(',')).join(' ');
  const linie = BT.el(g, 'polyline', { points: pts, class: klasse, fill: 'none' });
  BT.el(g, 'polyline', { points: pts, class: 'treffer-linie', fill: 'none' });
  // Enden merken: Die Geometrieprüfung verlangt, dass sie auf einem Anschlusspunkt liegen.
  linie.dataset.enden = JSON.stringify([punkte[0], punkte[punkte.length - 1]]);
  BT.anschluss(g, ...punkte[0]); BT.anschluss(g, ...punkte[punkte.length - 1]);
  return BT.hilfe(g, ...BT.HILFE_DRAHT, { fokus: false });
};

/* ---------- Teilchenfluss entlang eines Pfades ---------- */

BT.Fluss = class {
  /** d: SVG-Pfad, n: Anzahl Teilchen, opt.teilchen: CSS-Klasse (e = Elektron, h = Loch) */
  constructor(parent, d, n, opt = {}) {
    this.g = BT.el(parent, 'g', { class: 'fluss' });
    this.pfad = BT.el(this.g, 'path', { d, fill: 'none', stroke: 'none' });
    this.len = this.pfad.getTotalLength() || 1;
    this.n = n; this.pos = 0; this.v = 0;
    this.punkte = [];
    for (let i = 0; i < n; i++) this.punkte.push(BT.el(this.g, 'circle', { r: opt.r || 3.6, class: opt.teilchen || 'e' }));
    this.step(0);
  }
  /** Geschwindigkeit in Pixel/Sekunde (negativ = rückwärts). */
  setV(v) { this.v = v; }
  step(dt) {
    this.pos = (this.pos + this.v * dt) % this.len;
    if (this.pos < 0) this.pos += this.len;
    const ab = this.len / this.n;
    for (let i = 0; i < this.n; i++) {
      const p = this.pfad.getPointAtLength((this.pos + i * ab) % this.len);
      this.punkte[i].setAttribute('cx', p.x.toFixed(1));
      this.punkte[i].setAttribute('cy', p.y.toFixed(1));
    }
  }
  sichtbar(an) { this.g.style.opacity = an ? 1 : 0.12; }
};

/** Elektronengeschwindigkeit (Pixel/s) aus Strom, logarithmisch gestaucht, damit kleine und große Ströme sichtbar bleiben. */
BT.vAusStrom = function (I, Iref = 0.01) {
  const a = Math.abs(I);
  if (a < Iref * 1e-4) return 0;
  const v = 40 * (1 + Math.log10(a / Iref) / 2) + 40;
  return Math.sign(I) * BT.clamp(v, 6, 260);
};

/* ---------- Diagramme ---------- */

/** Zeitverlauf (wie ein Oszilloskop). */
BT.Zeitgraph = class {
  constructor(parent, o) {
    Object.assign(this, { spanne: 10, ymin: 0, ymax: 1, kurven: [{ klasse: 'kurve1' }] }, o);
    this.g = BT.el(parent, 'g', { class: 'graph' });
    const { x, y, b, h } = this;
    BT.el(this.g, 'rect', { x, y, width: b, height: h, class: 'graph-flaeche' });
    for (let i = 1; i < 4; i++) BT.el(this.g, 'line', { x1: x, x2: x + b, y1: y + h * i / 4, y2: y + h * i / 4, class: 'gitter' });
    if (this.titel) BT.text(this.g, x, y - 6, this.titel, 'graph-titel', 'start');   // über dem Rahmen, damit die Kurven frei bleiben
    BT.text(this.g, x - 4, y + 10, this.ymaxText ?? String(this.ymax), 'achse', 'end');
    BT.text(this.g, x - 4, y + h, this.yminText ?? String(this.ymin), 'achse', 'end');
    BT.text(this.g, x + b, y + h + 14, 't →', 'achse', 'end');
    if (this.ymin < 0 && this.ymax > 0) {
      const y0 = this.yp(0);
      BT.el(this.g, 'line', { x1: x, x2: x + b, y1: y0, y2: y0, class: 'nulllinie' });
    }
    this.linien = this.kurven.map(k => BT.el(this.g, 'polyline', { class: 'kurve ' + k.klasse, fill: 'none' }));
    BT.hilfe(this.g, this.hilfeTitel || 'Gráfico no tempo', this.hilfe || ('Mostra, como um osciloscópio, a variação dos valores no tempo. À direita é “agora”; à esquerda, o passado. Curvas: ' + this.kurven.map(k => k.name).filter(Boolean).join(', ') + '.'));
    this.daten = [];
    let lx = x + b - 6;
    for (let i = this.kurven.length - 1; i >= 0; i--) {
      const k = this.kurven[i];
      if (!k.name) continue;
      const t = BT.text(this.g, lx, y - 6, k.name, 'legende ' + k.klasse, 'end');
      lx -= k.name.length * 7 + 14;
    }
  }
  yp(v) { return this.y + this.h - (BT.clamp(v, this.ymin, this.ymax) - this.ymin) / (this.ymax - this.ymin) * this.h; }
  add(t, werte) {
    this.daten.push([t, werte]);
    while (this.daten.length && this.daten[0][0] < t - this.spanne) this.daten.shift();
    const t0 = t - this.spanne;
    this.linien.forEach((l, k) => {
      l.setAttribute('points', this.daten.map(([ti, w]) =>
        (this.x + (ti - t0) / this.spanne * this.b).toFixed(1) + ',' + this.yp(w[k]).toFixed(1)).join(' '));
    });
  }
  leeren() { this.daten = []; }
};

/** Statische Kennlinie y = fn(x) mit beweglichem Arbeitspunkt. */
BT.Kennlinie = class {
  constructor(parent, o) {
    Object.assign(this, { n: 200 }, o);
    this.g = BT.el(parent, 'g', { class: 'graph' });
    const { x, y, b, h } = this;
    BT.el(this.g, 'rect', { x, y, width: b, height: h, class: 'graph-flaeche' });
    const x0 = this.xp(0), y0 = this.yp(0);
    if (this.xmin < 0 && this.xmax > 0) BT.el(this.g, 'line', { x1: x0, x2: x0, y1: y, y2: y + h, class: 'nulllinie' });
    if (this.ymin < 0 && this.ymax > 0) BT.el(this.g, 'line', { x1: x, x2: x + b, y1: y0, y2: y0, class: 'nulllinie' });
    // Titel über dem Rahmen, Achsenname darüber – sonst überlagern sie sich
    if (this.titel) BT.text(this.g, x, y - 6, this.titel, 'graph-titel', 'start');
    if (this.xname) BT.text(this.g, x + b, y + h + 15, this.xname, 'achse', 'end');
    if (this.yname) BT.text(this.g, x, this.titel ? y - 26 : y - 6, this.yname, 'achse', 'start');   // Abstand reicht auch für Tiefstellungen
    this.kurve = BT.el(this.g, 'polyline', { class: 'kurve kurve1', fill: 'none' });
    this.punkt = BT.el(this.g, 'circle', { r: 6, class: 'arbeitspunkt' });
    BT.hilfe(this.g, this.hilfeTitel || (this.titel ? ('Curva: ' + this.titel) : 'Curva característica'), this.hilfe || 'Mostra a relação entre duas grandezas do componente. O ponto laranja é o ponto de operação atual e se move com os controles.');
    this.setFn(this.fn);
  }
  xp(v) { return this.x + (v - this.xmin) / (this.xmax - this.xmin) * this.b; }
  yp(v) { return this.y + this.h - (BT.clamp(v, this.ymin, this.ymax) - this.ymin) / (this.ymax - this.ymin) * this.h; }
  setFn(fn) {
    this.fn = fn;
    const p = [];
    // Die Kurve endet dort, wo sie den Rahmen verlässt – statt als Waagerechte am Rand weiterzulaufen
    let draussen = false;
    for (let i = 0; i <= this.n; i++) {
      const xv = this.xmin + (this.xmax - this.xmin) * i / this.n;
      const yv = fn(xv);
      const aus = !(yv >= this.ymin && yv <= this.ymax);
      if (aus && draussen) continue;          // schon außerhalb: nichts zeichnen
      p.push(this.xp(xv).toFixed(1) + ',' + this.yp(yv).toFixed(1));
      if (aus && p.length > 1) break;         // gerade hinausgelaufen: am Rand enden
      draussen = aus;
    }
    this.kurve.setAttribute('points', p.join(' '));
  }
  setPunkt(xv, yv) {
    // Der Punkt (Radius 6) bleibt ganz im Rahmen, auch am Anschlag eines Reglers
    const r = 6;
    this.punkt.setAttribute('cx', BT.clamp(this.xp(BT.clamp(xv, this.xmin, this.xmax)), this.x + r, this.x + this.b - r));
    this.punkt.setAttribute('cy', BT.clamp(this.yp(yv), this.y + r, this.y + this.h - r));
  }
};

/** Glühen/Leuchten: Farbe mit Helligkeit 0…1 als Füllung setzen. */
BT.leuchte = function (el, rgb, hell) {
  hell = BT.clamp(hell, 0, 1);
  el.style.fill = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(0.08 + 0.92 * hell).toFixed(3)})`;
  el.style.filter = hell > 0.05 ? `drop-shadow(0 0 ${(4 + 18 * hell).toFixed(1)}px rgba(${rgb[0]},${rgb[1]},${rgb[2]},${hell.toFixed(2)}))` : 'none';
};

/** Thermometer zeichnen; liefert setz(temperaturAnteil 0…1). */
BT.thermometer = function (s, x, y, h, opt = {}) {
  const g = BT.el(s, 'g');
  BT.el(g, 'rect', { x: x - 9, y, width: 18, height: h, rx: 9, class: 'glas' });
  BT.el(g, 'circle', { cx: x, cy: y + h + 10, r: 15, class: 'glas' });
  const saeule = BT.el(g, 'rect', { x: x - 4, width: 8, style: 'fill:#ef4444' });
  BT.el(g, 'circle', { cx: x, cy: y + h + 10, r: 11, style: 'fill:#ef4444' });
  for (let i = 0; i <= 4; i++) BT.el(g, 'line', { x1: x + 9, y1: y + h * i / 4, x2: x + 15, y2: y + h * i / 4, class: 'draht duenn' });
  const setz = (anteil) => {
    const hh = BT.clamp(anteil, 0.02, 1) * h;
    saeule.setAttribute('y', (y + h - hh).toFixed(1)); saeule.setAttribute('height', hh.toFixed(1));
  };
  setz(0.5);
  return { g, setz };
};

/** Pfeilspitze mit der Spitze bei (x, y), zeigend in Richtung (dx, dy) – liegt immer genau auf ihrer Linie. */
function pfeil(g, x, y, dx, dy, laenge = 12, breite = 5) {
  const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
  const bx = x - ux * laenge, by = y - uy * laenge;
  const d = `M ${x.toFixed(1)} ${y.toFixed(1)} L ${(bx - uy * breite).toFixed(1)} ${(by + ux * breite).toFixed(1)} L ${(bx + uy * breite).toFixed(1)} ${(by - ux * breite).toFixed(1)} Z`;
  return BT.el(g, 'path', { d, class: 'pfeilspitze' });
}

BT.pfeil = pfeil;   // auch für Bauteildateien: Pfeilspitze genau auf einer Linie

/** Hilfe und Anschlüsse eines Symbols eintragen. */
function fertig(g, punkte, titel, text, treffer) {
  for (const p of punkte) BT.anschluss(g, p[0], p[1]);
  if (titel) BT.hilfe(treffer || g, titel, text || '');
  return g;
}

/** NPN: Basis links bei (bx, by); Kollektor oben rechts, Emitter unten rechts. */
BT.npn = function (s, bx, by, r = 30, opt = {}) {
  const g = BT.el(s, 'g', { class: 'sym-npn' });
  const c = [bx + 34, by - 30], e = [bx + 34, by + 30], b = [bx, by];
  BT.el(g, 'circle', { cx: bx + 16, cy: by, r, class: 'symbol', style: 'fill:none' });
  BT.el(g, 'line', { x1: bx, y1: by - 18, x2: bx, y2: by + 18, class: 'draht dicker' });
  BT.el(g, 'line', { x1: bx, y1: by - 9, x2: bx + 34, y2: by - 30, class: 'draht' });
  BT.el(g, 'line', { x1: bx, y1: by + 9, x2: bx + 34, y2: by + 30, class: 'draht' });
  pfeil(g, bx + 30, by + 9 + 21 * 30 / 34, 34, 21);   // auf der Emitterlinie, zeigt hinaus
  fertig(g, [b, c, e], opt.titel, opt.hilfeText, BT.treffer(g, bx - 6, by - r - 4, r + 48, 2 * r + 8));
  return { g, b, c, e };
};

/* ---------- Integrierte Schaltung als Block ----------
 * pins: { name: ['links'|'rechts'|'oben'|'unten', anteil 0…1] }
 * Liefert für jeden Namen den Anschlusspunkt auf dem Rand.
 */
BT.block = function (s, x, y, b, h, beschriftung, pins = {}, opt = {}) {
  const g = BT.el(s, 'g', { class: 'sym-block' });
  const rahmen = BT.el(g, 'rect', { x, y, width: b, height: h, rx: 10, class: 'symbol' });
  if (beschriftung) BT.text(g, x + b / 2, y + 30, beschriftung, 'gross-beschr');
  const aus = { g, rahmen };
  const punkte = [];
  for (const [name, [seite, anteil]] of Object.entries(pins)) {
    const p = seite === 'links' ? [x, y + h * anteil]
      : seite === 'rechts' ? [x + b, y + h * anteil]
        : seite === 'oben' ? [x + b * anteil, y]
          : [x + b * anteil, y + h];
    aus[name] = p; punkte.push(p);
  }
  fertig(g, punkte, opt.titel, opt.hilfeText, BT.treffer(g, x, y, b, h));
  return aus;
};

/* ---------- Montagem de uma simulação ---------- */

function h(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const k in attrs) k === 'html' ? (e.innerHTML = attrs[k]) : e.setAttribute(k, attrs[k]);
  for (const f of filhos) if (f != null) e.append(f);
  return e;
}

let contador = 0;

/** Monta a simulação em `container` e devolve a função que a encerra. */
BT.montar = function (sim, container) {
  const svg = BT.el(null, 'svg', { viewBox: sim.viewBox || '0 0 800 440', class: 'sim-svg', role: 'group', 'aria-label': sim.titel });
  const anzeigen = h('div', { class: 'sim-values' });
  const regler = h('div', { class: 'sim-controls' });
  const parada = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = { sim, svg, p: {}, t: 0, tempo: 1, pause: parada, felder: {} };
  ctx.anzeige = (name, wert, hinweis) => {
    let f = ctx.felder[name];
    if (!f) {
      f = h('div', { class: 'sim-value' }, h('span', { html: BT.subHtml(name) }), h('strong'));
      ctx.felder[name] = f; anzeigen.append(f);
    }
    const texto = BT.subHtml(wert);
    if (f._t !== texto) { f._t = texto; f.lastChild.innerHTML = texto; }
    f.classList.toggle('alert', !!hinweis);
  };
  // Um controle com „aktivWenn“ só vale enquanto a condição for verdadeira.
  const linhas = [];
  const ativar = () => {
    for (const [r, linha] of linhas) {
      if (!r.aktivWenn) continue;
      const an = !!r.aktivWenn(ctx.p);
      linha.classList.toggle('off', !an);
      linha.querySelectorAll('input, select, button').forEach(e => { e.disabled = !an; });
    }
  };
  const mudar = (id) => { if (sim.aenderung) sim.aenderung(ctx, id); ativar(); };
  for (const r of sim.regler || []) {
    ctx.p[r.id] = r.wert;
    const id = `sim-${++contador}`;
    const rotulo = h('label', { for: id, html: BT.subHtml(r.label) });
    let linha;
    if (r.typ === 'knopf') {
      const b = h('button', { type: 'button', id }, r.text || r.label);
      b.addEventListener('click', () => mudar(r.id));
      linha = h('div', { class: 'sim-row' }, rotulo, b);
    } else if (r.typ === 'schalter') {
      const b = h('button', { type: 'button', id });
      const mostra = () => { b.textContent = (ctx.p[r.id] ? r.an : r.aus) || (ctx.p[r.id] ? 'Ligado' : 'Desligado'); b.setAttribute('aria-pressed', String(!!ctx.p[r.id])); };
      b.addEventListener('click', () => { ctx.p[r.id] = !ctx.p[r.id]; mostra(); mudar(r.id); });
      mostra();
      linha = h('div', { class: 'sim-row' }, rotulo, b);
    } else if (r.typ === 'auswahl') {
      const sel = h('select', { id });
      r.optionen.forEach(([wert, text]) => sel.append(h('option', { value: wert }, text)));
      sel.value = r.wert;
      sel.addEventListener('change', () => { ctx.p[r.id] = sel.value; mudar(r.id); });
      linha = h('div', { class: 'sim-row' }, rotulo, sel);
    } else {
      const saida = h('output', { for: id });
      const inp = h('input', { type: 'range', id, min: r.min, max: r.max, step: r.schritt || 'any', value: r.wert });
      const mostra = () => {
        saida.textContent = r.format ? r.format(ctx.p[r.id]) : BT.fmt(ctx.p[r.id], r.einheit || '');
        inp.setAttribute('aria-valuetext', saida.textContent);
      };
      inp.addEventListener('input', () => { ctx.p[r.id] = parseFloat(inp.value); mostra(); mudar(r.id); });
      mostra();
      linha = h('div', { class: 'sim-row' }, rotulo, saida, inp);
    }
    linhas.push([r, linha]);
    regler.append(linha);
  }

  const pausa = h('button', { type: 'button' });
  const mostraPausa = () => { pausa.textContent = ctx.pause ? 'Continuar' : 'Pausar'; };
  pausa.addEventListener('click', () => { ctx.pause = !ctx.pause; mostraPausa(); });
  mostraPausa();
  const tempo = h('select', { 'aria-label': 'Velocidade da animação' },
    h('option', { value: '0.25' }, 'Velocidade ¼'), h('option', { value: '0.5' }, 'Velocidade ½'),
    h('option', { value: '1', selected: '' }, 'Velocidade 1×'), h('option', { value: '2' }, 'Velocidade 2×'));
  tempo.addEventListener('change', () => { ctx.tempo = parseFloat(tempo.value); });
  const iniciar = () => {
    svg.replaceChildren(); anzeigen.replaceChildren(); ctx.felder = {}; ctx.t = 0;
    sim.setup(ctx); mudar();
    if (sim.update) sim.update(ctx, 1 / 60);   // preenche valores e posições antes de a animação começar
  };
  const outra = h('button', { type: 'button' }, 'Reiniciar');
  outra.addEventListener('click', iniciar);

  container.replaceChildren(
    h('div', { class: 'sim-stage' }, svg),
    h('div', { class: 'sim-side' }, regler, anzeigen, h('div', { class: 'row' }, pausa, tempo, outra)));
  iniciar();

  let quadro = 0, antes = 0;
  const passo = (agora) => {
    quadro = requestAnimationFrame(passo);
    const dt = antes ? Math.min(0.05, (agora - antes) / 1000) : 0.016;
    antes = agora;
    if (ctx.pause || !sim.update) return;
    ctx.t += dt * ctx.tempo;
    sim.update(ctx, dt * ctx.tempo);
  };
  // Fora da área visível a animação para, para não gastar bateria nem processador.
  const olho = new IntersectionObserver(([e]) => {
    cancelAnimationFrame(quadro);
    antes = 0;
    if (e.isIntersecting) quadro = requestAnimationFrame(passo);
  });
  olho.observe(svg);
  return () => { olho.disconnect(); cancelAnimationFrame(quadro); BT.hilfeVerstecken(); container.replaceChildren(); };
};
