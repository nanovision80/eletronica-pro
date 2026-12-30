import type { ComponentType } from './catalog';

export interface Brief {
  /** O que a peça faz, em poucas frases. */
  summary: string;
  formula: [expression: string, meaning: string];
}

/** Resumos dos 12 tipos com artigo. `V_F` vira subscrito e `**x**` vira negrito na tela. */
export const BRIEFS: Partial<Record<ComponentType, Brief>> = {
  resistor: {
    summary: 'Limita a corrente e divide tensões. A energia elétrica que ele retém vira calor.',
    formula: ['V = R · I', 'Lei de Ohm: tensão é resistência vezes corrente'],
  },
  potenciometro: {
    summary: 'Resistor ajustável. Um cursor desliza sobre uma trilha resistiva e capta parte da tensão aplicada às pontas.',
    formula: ['V_saída = V_entrada · R₂ / (R₁ + R₂)', 'Divisor de tensão, sem carga na saída'],
  },
  capacitor: {
    summary: 'Armazena energia em um campo elétrico. Segura variações rápidas de tensão e bloqueia a corrente contínua.',
    formula: ['τ = R · C', 'Tempo para carregar até 63% por um resistor; em 5 τ, passa de 99%'],
  },
  indutor: {
    summary: 'Armazena energia em um campo magnético e se opõe às variações da corrente.',
    formula: ['v_L = L · Δi / Δt', 'Quanto mais rápida a variação da corrente, maior a tensão que surge'],
  },
  diodo: {
    summary: 'Deixa a corrente passar em um só sentido: do anodo para o catodo.',
    formula: ['P = V_F · I', 'Calor no diodo; V_F é cerca de 0,7 V no silício e de 0,2 a 0,4 V no Schottky'],
  },
  led: {
    summary: 'Diodo que emite luz. Precisa sempre de algo que limite a corrente, em geral um resistor em série.',
    formula: ['R = (V_fonte − V_F) / I', 'Resistor em série com o LED'],
  },
  transistor: {
    summary: 'Um sinal pequeno controla uma corrente grande. Serve como chave eletrônica e como amplificador.',
    formula: ['I_C = β · I_B', 'Transistor bipolar na região ativa; o MOSFET é controlado por tensão'],
  },
  ci: {
    summary: 'Reúne em uma só peça um circuito inteiro: portas lógicas, amplificadores, temporizadores, microcontroladores.',
    formula: ['f = 1,44 / ((R₁ + 2 · R₂) · C)', 'Exemplo: frequência do NE555 no modo astável'],
  },
  regulador: {
    summary: 'Transforma uma tensão variável em uma tensão fixa. No tipo linear, a diferença vira calor.',
    formula: ['P = (V_entrada − V_saída) · I', 'Calor gerado no regulador linear'],
  },
  chave: {
    summary: 'Fecha ou abre um circuito por ação mecânica. A chave fica na posição; o botão de pulso volta sozinho.',
    formula: ['τ = R · C', 'Filtro de repique: escolha τ maior que o tempo de repique, em geral de 5 a 20 ms'],
  },
  rele: {
    summary: 'Chave acionada por um eletroímã. Uma corrente pequena na bobina comanda um circuito separado, de maior potência.',
    formula: ['I_bobina = V_bobina / R_bobina', 'Corrente que o circuito de controle precisa fornecer'],
  },
  cristal: {
    summary: 'Lâmina de quartzo que vibra em uma frequência muito precisa. Marca o ritmo de relógios e microcontroladores.',
    formula: ['C₁ = C₂ = 2 · (C_L − C_trilhas)', 'Capacitores de carga; C_L vem do datasheet e as trilhas somam de 3 a 5 pF'],
  },
};
