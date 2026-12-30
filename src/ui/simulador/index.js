/* Simulações por componente, na ordem de registro. */
import { BT } from './nucleo.js';
import './simulador.css';
import './pecas/widerstand.js';
import './pecas/potentiometer.js';
import './pecas/kondensator.js';
import './pecas/elko.js';
import './pecas/spule.js';
import './pecas/diode.js';
import './pecas/led.js';
import './pecas/transistor.js';
import './pecas/mosfet.js';
import './pecas/ne555.js';
import './pecas/spannungsregler.js';
import './pecas/taster.js';
import './pecas/relais.js';
import './pecas/quarz.js';

export const simulacoes = (id) => BT.finde(id).sims.map((s) => ({ titulo: s.titel, descricao: BT.subNurHtml(s.beschreibung), montar: (el) => BT.montar(s, el) }));
