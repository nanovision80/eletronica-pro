import type { ComponentType } from '../../domain/catalog';

/**
 * Artigos dos 12 tipos, traduzidos e condensados de github.com/FrankG65/electronic-components (MIT, © 2026 FrankG65),
 * com trechos próprios sobre identificação e cuidados. Marcação: **negrito** e `V_F` para subscrito.
 */
export interface Article {
  /** Simulações do módulo `simulador`, na ordem de exibição. */
  sims: string[];
  how: string[];
  identify: string[];
  uses: string[];
  care: string[];
  together: string[];
  formulas: [expression: string, meaning: string][];
  table?: { head: string[]; rows: string[][] };
}

export const ARTICLES: Partial<Record<ComponentType, Article>> = {
  resistor: {
    sims: ['widerstand'],
    how: [
      'Em um metal, os elétrons livres são empurrados pela tensão e batem o tempo todo nos átomos. Cada choque transfere energia, e o material esquenta. Essa dificuldade à passagem é a **resistência**.',
      'Sobre um corpo de cerâmica há uma camada resistiva cortada em espiral. Quanto mais longo e estreito o caminho, maior a resistência.',
      'O resistor não “gasta” corrente: tudo o que entra por um lado sai pelo outro. O que ele transforma em calor é energia.',
    ],
    identify: [
      '**PTH:** faixas de cor. Com 4 faixas, as duas primeiras são algarismos, a terceira é o multiplicador e a quarta é a tolerância. Com 5 faixas, há um algarismo a mais.',
      '**SMD:** três algarismos (472 = 47 × 10² = 4,7 kΩ), quatro algarismos nos de 1% (4701) ou o código EIA-96 nos 0603 (68C = 49,9 kΩ). A letra R marca a vírgula: 4R7 = 4,7 Ω.',
      'Na dúvida, meça com o multímetro e a peça fora do circuito.',
    ],
    uses: ['Limitar a corrente de um LED', 'Dividir uma tensão para medir', 'Pull-up e pull-down em entradas digitais', 'Resistor de base de um transistor', 'Medir corrente (shunt)'],
    care: [
      'Escolha uma potência de pelo menos o dobro da calculada. Um resistor PTH comum suporta 1/4 W; um SMD 0603, 0,1 W.',
      'Um resistor perto do limite fica quente o bastante para queimar a pele.',
    ],
    together: [
      '**Com capacitor:** define o tempo de carga (τ = R · C), base de filtros e temporizadores.',
      '**Com LED ou diodo:** fixa a corrente, porque o diodo sozinho quase não a limita.',
      '**Com outro resistor:** em série as resistências se somam; em paralelo o total fica menor que o menor deles.',
    ],
    formulas: [
      ['P = V · I = I² · R = V² / R', 'Potência transformada em calor'],
      ['R_série = R₁ + R₂', 'Resistores em série'],
      ['1/R_paralelo = 1/R₁ + 1/R₂', 'Resistores em paralelo'],
    ],
    table: {
      head: ['Tipo', 'Características'],
      rows: [
        ['Filme de carbono', 'Barato, ±5%, um pouco de ruído'],
        ['Filme metálico', '±1% ou melhor, pouco ruído, estável com a temperatura'],
        ['Fio', 'Suporta vários watts, mas tem indutância'],
        ['SMD', 'Pequeno, para montagem automática'],
      ],
    },
  },
  potenciometro: {
    sims: ['potentiometer'],
    how: [
      'Uma trilha resistiva liga os terminais 1 e 3. O cursor, no terminal 2, encosta em um ponto dela e a divide em duas partes, R₁ e R₂, que somadas dão sempre o valor nominal.',
      '**Com três terminais** ele é um divisor de tensão: o cursor entrega uma parte ajustável da tensão de entrada. **Com dois terminais** (cursor e uma ponta) ele é um resistor variável.',
      'Uma carga ligada ao cursor fica em paralelo com R₂ e puxa a tensão para baixo.',
    ],
    identify: [
      'O valor vem escrito (B10K) ou em código de três algarismos (103 = 10 kΩ).',
      '**Curva:** em geral B é linear e A é logarítmica, usada em volume. Alguns fabricantes invertem as letras. Para confirmar, meça na metade do giro: no linear, o cursor fica perto de metade do valor.',
      'O valor total é o que se mede entre as duas pontas; ele não muda ao girar.',
    ],
    uses: ['Volume, tom e brilho', 'Ajuste lido por uma entrada analógica', 'Calibração de circuitos (trimpot)', 'Sensor de posição, como dentro de um servo'],
    care: [
      'A potência é baixa, em geral de 0,05 a 0,5 W. Não controle motores ou lâmpadas diretamente.',
      'Como resistor variável, coloque um resistor fixo em série: no fim do curso, a resistência chega a zero.',
      'Trimpots são feitos para poucos ajustes, às vezes menos de 200.',
    ],
    together: [
      '**Com microcontrolador:** pontas em VCC e GND, cursor em uma entrada analógica. Valores de 1 a 10 kΩ costumam funcionar bem.',
      '**Com capacitor:** vira um tempo ajustável, por exemplo a velocidade de um pisca-pisca.',
      '**Com uma carga:** ela deve ter pelo menos 10 vezes o valor do potenciômetro.',
    ],
    formulas: [
      ['R₁ + R₂ = R_total', 'As duas partes somam o valor nominal'],
      ['V_saída = V_entrada · R_x / (R₁ + R_x)', 'Com carga; R_x é R₂ em paralelo com a carga'],
    ],
  },
  capacitor: {
    sims: ['kondensator', 'elko'],
    how: [
      'São duas superfícies condutoras separadas por um isolante, o **dielétrico**. Quanto maior a área e mais fino o isolante, maior a capacitância.',
      'Com tensão aplicada, elétrons se juntam em uma placa e saem da outra. Nenhuma corrente atravessa o isolante; a energia fica no campo elétrico entre as placas.',
      'Quanto mais carregado, menor a corrente de carga. Por isso a tensão sobe rápido no início e devagar no fim: 63% depois de um τ e mais de 99% depois de cinco.',
      'Carregado, ele se comporta como um circuito aberto para corrente contínua. Para corrente alternada, quanto maior a frequência, mais fácil a passagem.',
    ],
    identify: [
      '**Cerâmico e poliéster:** código em picofarads. 104 = 10 × 10⁴ pF = 100 nF. Uma letra depois indica a tolerância: J = 5%, K = 10%, M = 20%.',
      '**Eletrolítico:** valor e tensão escritos no corpo. A faixa clara com sinais de menos marca o **negativo**; na peça nova, a perna mais curta também.',
      '**Tântalo:** ao contrário, a marca indica o **positivo**.',
      '**Cerâmico SMD:** quase nunca traz marcação. Guarde na embalagem ou meça.',
    ],
    uses: ['Filtrar a tensão em fontes', 'Desacoplar cada CI com 100 nF bem perto dos pinos', 'Deixar passar o sinal e bloquear a parte contínua (áudio)', 'Marcar tempo, como no NE555', 'Filtros e osciladores'],
    care: [
      'Eletrolítico e tântalo têm polaridade. Invertidos, esquentam e podem estourar.',
      'Use tensão nominal com folga de pelo menos 20%; no tântalo, o dobro da tensão do circuito.',
      'Capacitores grandes de fonte continuam carregados com o aparelho desligado e podem dar choque. Descarregue por um resistor antes de mexer.',
      'Cerâmicos de alta capacitância (X7R, X5R) perdem parte do valor perto da tensão nominal.',
    ],
    together: [
      '**Com resistor:** circuito RC, que marca tempo e filtra.',
      '**Com indutor:** circuito LC, que oscila em uma frequência própria.',
      '**Com diodo:** o retificador carrega o capacitor nos picos, e ele sustenta a carga nos intervalos.',
      '**Eletrolítico com cerâmico em paralelo:** o primeiro segura variações grandes e lentas; o segundo, as rápidas.',
    ],
    formulas: [
      ['Q = C · V', 'Carga armazenada'],
      ['E = ½ · C · V²', 'Energia armazenada'],
      ['V_ondulação ≈ I / (f · C)', 'Filtro de fonte; f é 60 Hz em meia onda e 120 Hz em onda completa, na rede de 60 Hz'],
      ['f_corte = 1 / (2π · R · C)', 'Frequência de corte do filtro RC'],
    ],
    table: {
      head: ['Tipo', 'Faixa', 'Características'],
      rows: [
        ['Cerâmico', 'pF a µF', 'Pequeno, barato, sem polaridade'],
        ['Poliéster', 'nF a µF', 'Estável, poucas perdas, sem polaridade'],
        ['Eletrolítico', 'µF a mF', 'Grande capacitância, com polaridade, envelhece com o calor'],
        ['Tântalo', 'µF', 'Pequeno e estável, com polaridade, não tolera sobretensão'],
      ],
    },
  },
  indutor: {
    sims: ['spule'],
    how: [
      'Toda corrente cria um campo magnético. Em um fio enrolado, os campos das espiras se somam. Um núcleo de ferro ou ferrite reforça o campo e aumenta muito a indutância.',
      'Quando a corrente muda, o campo muda e induz uma tensão no próprio fio. Pela **lei de Lenz**, essa tensão sempre se opõe à mudança: freia a subida e tenta manter a corrente na descida.',
      'No capacitor, a tensão não dá saltos. No indutor, quem não dá saltos é a corrente.',
    ],
    identify: [
      '**Axial:** parece um resistor, em geral de corpo verde, e usa as mesmas cores, com o valor em **µH**.',
      '**SMD e tambor:** código de três algarismos em µH (101 = 100 µH) ou com R na vírgula (4R7 = 4,7 µH).',
      'O multímetro só confirma que o fio não está rompido. Para o valor é preciso um medidor LCR.',
    ],
    uses: ['Armazenar energia em fontes chaveadas', 'Filtrar interferência de alta frequência', 'Circuitos sintonizados de rádio', 'Eletroímãs, relés e motores'],
    care: [
      'Não passe da **corrente de saturação**: o núcleo deixa de ajudar e a indutância despenca.',
      'Ao cortar a corrente de uma bobina surge um pico de tensão que destrói transistores. Use um diodo de roda livre.',
    ],
    together: [
      '**Com resistor:** a corrente sobe com τ = L / R.',
      '**Com capacitor:** a energia vai e volta entre os dois campos (circuito LC).',
      '**Com MOSFET, diodo e capacitor:** forma um conversor chaveado, que abaixa ou eleva a tensão.',
    ],
    formulas: [
      ['E = ½ · L · I²', 'Energia armazenada'],
      ['τ = L / R', 'Constante de tempo com um resistor'],
      ['X_L = 2π · f · L', 'Oposição à corrente alternada'],
      ['f₀ = 1 / (2π · √(L · C))', 'Frequência de ressonância com um capacitor'],
    ],
  },
  diodo: {
    sims: ['diode'],
    how: [
      'É um cristal de silício com duas regiões: a **P**, com lacunas (anodo), e a **N**, com elétrons livres (catodo). Na fronteira se forma a **camada de depleção**, sem portadores livres, que isola.',
      '**Polarização direta** (positivo no anodo): a camada se estreita e, perto de 0,6 a 0,7 V, quase desaparece. A corrente cresce muito rápido.',
      '**Polarização reversa** (positivo no catodo): a camada se alarga e só passa uma corrente minúscula. Acima da tensão reversa máxima, o diodo comum se rompe; o **Zener** é feito para trabalhar nessa região.',
    ],
    identify: [
      'A **faixa** no corpo marca o catodo, a mesma barra do símbolo.',
      'No teste de diodo do multímetro, o silício mostra de 0,5 a 0,7 V em um sentido e nada no outro. O Schottky mostra de 0,15 a 0,4 V.',
      'Vidro alaranjado pequeno costuma ser diodo de sinal ou Zener: só a referência impressa diferencia.',
    ],
    uses: ['Retificar corrente alternada', 'Proteger contra pilha invertida', 'Roda livre em relés e motores', 'Referência de tensão (Zener)', 'Proteção contra surtos (TVS)'],
    care: [
      'Um diodo ligado direto à fonte, sem nada que limite a corrente, queima.',
      'Confira três limites no datasheet: corrente média, tensão reversa e, em circuitos rápidos, o tempo de recuperação. O 1N4007 é lento demais para fontes chaveadas.',
    ],
    together: [
      '**Com capacitor:** retificador com filtro, a fonte mais simples.',
      '**Com relé ou motor:** em paralelo com a bobina, com a faixa no positivo, absorve o pico ao desligar.',
      '**Zener com resistor:** referência de tensão simples para correntes pequenas.',
    ],
    formulas: [
      ['I = I_S · (e^(V / (n · V_T)) − 1)', 'Equação de Shockley; V_T ≈ 26 mV à temperatura ambiente'],
      ['R = (V_entrada − V_Z) / (I_Z + I_carga)', 'Resistor para um Zener'],
    ],
    table: {
      head: ['Tipo', 'Queda direta', 'Exemplo'],
      rows: [
        ['Retificador', '≈ 0,7 a 1 V', '1N4007: 1 A, 1000 V'],
        ['Sinal', '≈ 0,7 V', '1N4148: rápido, correntes pequenas'],
        ['Schottky', '≈ 0,2 a 0,5 V', '1N5819: 1 A, 40 V, muito rápido'],
        ['Zener', 'Usado na reversa', '1N4733A: 5,1 V, 1 W'],
      ],
    },
  },
  led: {
    sims: ['led'],
    how: [
      'É um diodo feito de um semicondutor que libera **luz** quando elétrons e lacunas se recombinam. No silício comum, essa energia vira calor.',
      'O material define a cor e também a tensão: a luz azul tem mais energia que a vermelha, por isso o LED azul precisa de cerca de 3 V, e o vermelho, de 1,8 a 2 V.',
      'O branco costuma ser um LED azul coberto por fósforo amarelo.',
      'O brilho acompanha a corrente, que dispara a partir de V_F. Por isso o que se controla é a corrente, e não a tensão.',
    ],
    identify: [
      '**PTH:** a perna longa é o anodo (+). O lado chanfrado do corpo é o catodo (−), o que ajuda se as pernas já foram cortadas.',
      '**SMD:** uma marca verde, um chanfro ou um triângulo embaixo indica o catodo, mas o padrão varia. Teste com o multímetro.',
      'No teste de diodo, um LED bom acende fraco.',
    ],
    uses: ['Indicadores', 'Iluminação', 'Displays', 'Controle remoto (infravermelho)', 'Isolar sinais (optoacoplador)'],
    care: [
      'Nunca ligue direto na fonte: use um resistor em série ou uma fonte de corrente.',
      'Um LED comum de 5 mm aceita 20 mA contínuos, e poucos volts de tensão reversa. Os de alto brilho ficam bem visíveis com 1 a 5 mA.',
      'Não ligue LEDs em paralelo com um só resistor: a corrente se divide mal.',
    ],
    together: [
      '**Com resistor:** o ponto de operação é onde a curva do LED cruza a reta do resistor.',
      '**Com transistor:** quando o pino do microcontrolador não fornece corrente suficiente.',
      '**Vários em série:** as quedas se somam, e a mesma corrente passa por todos.',
    ],
    formulas: [
      ['P_R = (V_fonte − V_F) · I', 'Calor no resistor'],
      ['V_F ≈ 1240 / λ', 'Estimativa em volts, com o comprimento de onda λ em nanômetros'],
    ],
    table: {
      head: ['Cor', 'Comprimento de onda', 'Queda típica'],
      rows: [
        ['Infravermelho', '850 a 940 nm', '1,2 a 1,5 V'],
        ['Vermelho', '620 a 640 nm', '1,8 a 2,1 V'],
        ['Amarelo', '585 a 595 nm', '2,0 a 2,2 V'],
        ['Verde intenso', '520 a 530 nm', '2,8 a 3,2 V'],
        ['Azul e branco', '450 a 470 nm', '2,9 a 3,4 V'],
      ],
    },
  },
  transistor: {
    sims: ['transistor', 'mosfet'],
    how: [
      '**Bipolar (NPN, PNP):** três camadas, emissor, base e coletor. Com cerca de 0,7 V entre base e emissor, o emissor lança elétrons na base. Como ela é muito fina, quase todos passam para o coletor. Uma corrente de base pequena libera uma corrente de coletor bem maior; a razão é o ganho β, ou h_FE.',
      'Ele tem três estados: **corte** (desligado), **região ativa** (amplifica) e **saturação** (chave ligada, com 0,1 a 0,3 V entre coletor e emissor).',
      '**MOSFET:** o gate é isolado por uma camada finíssima de óxido. Acima da tensão de limiar, seu campo elétrico cria um canal entre source e drain. É controlado por **tensão**: a corrente no gate só aparece no instante de ligar e desligar.',
    ],
    identify: [
      'Só a referência diz o que ele é: o mesmo encapsulamento TO-92 ou TO-220 abriga transistores, reguladores e sensores.',
      'A **ordem dos terminais varia**, até entre peças equivalentes. BC547 e 2N3904, por exemplo, costumam ser espelhados. Confira no datasheet.',
      'No multímetro, um bipolar aparece como dois diodos que partem da base (NPN) ou chegam a ela (PNP).',
    ],
    uses: ['Ligar relés, motores e LEDs a partir de um microcontrolador', 'Amplificar áudio e sinais de sensores', 'Fontes chaveadas (MOSFET)', 'Controle de brilho e velocidade por PWM', 'Proteção contra inversão de polaridade (MOSFET)'],
    care: [
      'Bipolar: nunca ligue a base direto na fonte, use um resistor de base.',
      'MOSFET com microcontrolador: escolha um tipo “logic level” e confira R_DS(on) na tensão que o pino fornece. O limiar (V_th) é só onde ele **começa** a conduzir.',
      'MOSFET: ponha cerca de 10 kΩ do gate ao terra, para ele não ligar sozinho. O gate queima com eletricidade estática.',
      'Com bobinas e motores, sempre use o diodo de roda livre.',
    ],
    together: [
      '**Com relé:** o transistor aciona a bobina, e o diodo protege o transistor.',
      '**Com capacitores:** separam a parte contínua entre estágios de um amplificador.',
      '**Com outro transistor:** o par Darlington multiplica os ganhos.',
    ],
    formulas: [
      ['R_B = (V_controle − 0,7 V) · β / (3 · I_C)', 'Resistor de base para usar como chave, com folga de 3 vezes'],
      ['I_E = I_B + I_C', 'O emissor leva a soma das correntes'],
      ['P = V_CE · I_C', 'Calor no bipolar'],
      ['P = I_D² · R_DS(on)', 'Calor no MOSFET ligado'],
    ],
    table: {
      head: ['', 'Bipolar', 'MOSFET'],
      rows: [
        ['Controle', 'Corrente na base', 'Tensão no gate'],
        ['Ligado', 'Queda de 0,1 a 0,3 V', 'Resistência baixa, em geral de mΩ a poucos Ω'],
        ['Exemplos', 'BC547, 2N2222, TIP120', '2N7000, IRLZ44N'],
      ],
    },
  },
  ci: {
    sims: ['ne555'],
    how: [
      'Transistores, resistores e ligações são formados juntos na mesma pastilha de silício, que depois recebe um encapsulamento com pinos.',
      'O **NE555** da simulação mostra bem a ideia. Três resistores iguais criam os limiares de ⅓ e ⅔ da alimentação, dois comparadores observam a tensão de um capacitor, e um flip-flop guarda o estado da saída.',
      'O capacitor carrega por R₁ e R₂ e descarrega só por R₂. Como os limiares acompanham a alimentação, a frequência não depende dela.',
    ],
    identify: [
      'O **pino 1** fica ao lado do chanfro ou do ponto. Visto de cima, a contagem segue no **sentido anti-horário**.',
      'A referência tem prefixo do fabricante, número e sufixo do encapsulamento. Em NE555P, o P indica DIP nas peças da Texas Instruments.',
      'Números de quatro algarismos ao lado costumam ser a data: 2214 é a semana 14 de 2022.',
    ],
    uses: ['Temporizadores (NE555)', 'Amplificadores operacionais (LM358)', 'Lógica (74HC, CD4000)', 'Registradores de deslocamento (74HC595)', 'Microcontroladores (ATmega328P)'],
    care: [
      'Coloque um capacitor de 100 nF entre alimentação e terra, o mais perto possível dos pinos.',
      'Confira a tensão de alimentação antes de ligar: muitos CIs atuais aceitam só 3,3 V.',
      'Em CIs CMOS, não deixe entradas sem uso soltas; ligue-as ao terra ou à alimentação. As saídas sem uso ficam abertas.',
      'Alimentação invertida costuma destruir o CI na hora.',
    ],
    together: [
      '**NE555 com resistores e capacitor:** só eles definem o tempo; o CI é a chave em volta.',
      '**Com transistor ou MOSFET:** quando a saída não fornece a corrente da carga.',
      '**Com cristal:** marca o ritmo de microcontroladores e relógios.',
    ],
    formulas: [
      ['t_alto = 0,693 · (R₁ + R₂) · C', 'NE555 astável: tempo com a saída ligada'],
      ['t_baixo = 0,693 · R₂ · C', 'NE555 astável: tempo com a saída desligada'],
      ['t = 1,1 · R · C', 'NE555 monoestável: duração do pulso único'],
    ],
  },
  regulador: {
    sims: ['spannungsregler'],
    how: [
      'O regulador **linear** funciona como uma válvula controlada: um transistor entre a entrada e a saída muda de resistência o tempo todo para manter a saída fixa. Um amplificador compara a saída com uma referência interna e faz a correção.',
      'O excesso de tensão vira calor. De 12 V para 5 V com 1 A são 7 W perdidos, mais do que os 5 W que chegam à carga.',
      'A entrada precisa ficar um pouco acima da saída. Essa diferença mínima é o **dropout**: cerca de 2 V na série 78xx e de 0,2 a 1,3 V nos reguladores LDO.',
    ],
    identify: [
      'Na série **78xx**, os dois últimos algarismos são a tensão: 7805 = 5 V, 7812 = 12 V. A série 79xx é para tensões negativas.',
      'No **AMS1117**, a tensão vem depois do hífen (AMS1117-3.3) ou é ajustável (ADJ).',
      'A **ordem dos pinos muda** entre famílias: 7805, 7905 e LM317 são diferentes entre si. Confira no datasheet.',
    ],
    uses: ['Alimentar microcontroladores a partir de 9 ou 12 V', 'Alimentação limpa para circuitos analógicos', 'Fonte ajustável (LM317)', 'Fonte de corrente constante (LM317 e um resistor)'],
    care: [
      'Acima de 1 W, aproximadamente, um TO-220 já precisa de dissipador.',
      'Use os capacitores de entrada e saída que o datasheet pede; sem eles, o regulador pode oscilar.',
      'A aba metálica está ligada a um dos pinos, nem sempre ao terra. Isole antes de juntar dois no mesmo dissipador.',
    ],
    together: [
      '**Com retificador e capacitor de filtro:** a fonte linear clássica.',
      '**Com diodo:** da saída para a entrada, evita que um capacitor grande na saída force o regulador ao contrário.',
      '**Regulador chaveado:** faz o mesmo com 80 a 95% de rendimento, com mais peças e mais ruído.',
    ],
    formulas: [
      ['rendimento = V_saída / V_entrada', 'Regulador linear'],
      ['V_entrada ≥ V_saída + dropout', 'Condição para regular'],
      ['V_saída = 1,25 V · (1 + R₂ / R₁)', 'Ajuste do LM317'],
      ['T_chip = T_ambiente + P · R_térmica', 'Um TO-220 sem dissipador tem cerca de 65 °C/W'],
    ],
  },
  chave: {
    sims: ['taster'],
    how: [
      'Um contato metálico fixo e um móvel, preso a uma mola, se encostam ou se separam. A **chave** trava na posição; o **botão de pulso** volta quando é solto.',
      '**NA** (normalmente aberto) só conduz acionado. **NF** (normalmente fechado) conduz em repouso. O **reversível** tem um terminal comum que alterna entre os dois.',
      '**Repique:** ao se tocar, os contatos quicam por 0,5 a 10 ms e ligam e desligam várias vezes. Uma lâmpada não percebe, mas um microcontrolador conta cada quique.',
    ],
    identify: [
      'SPST: um circuito, liga e desliga. SPDT: um circuito, duas posições. DPDT: dois circuitos, duas posições.',
      'No **tact switch** de quatro pinos, eles já estão ligados dois a dois por dentro. Descubra os pares com o multímetro em continuidade.',
      'Na chave de três terminais, o comum costuma ser o do meio.',
    ],
    uses: ['Entrada de microcontroladores', 'Liga e desliga', 'Fim de curso em máquinas', 'Inverter um motor (DPDT)', 'Configurar endereços (DIP switch)'],
    care: [
      'Um tact switch suporta só cerca de 50 mA em 12 V. Para cargas maiores, use transistor ou relé.',
      'Uma entrada digital aberta lê valores ao acaso: use pull-up ou pull-down, que muitos microcontroladores já têm por dentro.',
      'A corrente máxima em tensão contínua costuma ser menor que em alternada, porque o arco demora mais a apagar.',
    ],
    together: [
      '**Com resistor:** pull-up (apertado = 0) ou pull-down (apertado = 1).',
      '**Com capacitor:** filtra o repique. Por software, basta aceitar a mudança depois de 10 a 20 ms estável.',
      '**Com relé ou motor:** a faísca ao abrir gasta os contatos; um diodo ou um filtro RC ajuda.',
    ],
    formulas: [['I = V / R_pull-up', 'Corrente com o botão apertado: 0,5 mA em 5 V com 10 kΩ']],
  },
  rele: {
    sims: ['relais'],
    how: [
      'A corrente na bobina magnetiza um núcleo de ferro, que atrai uma peça móvel, a **armadura**. Ela empurra o contato e fecha o circuito da carga. Sem corrente, uma mola a traz de volta.',
      'Controle e carga **não se tocam**: só o campo magnético os liga. Por isso um circuito de 5 V pode comandar a rede elétrica.',
      'Para atrair é preciso mais corrente do que para manter, porque a armadura encostada fecha melhor o campo. Isso evita que o relé fique trepidando.',
      'Ao desligar, a bobina tenta manter a corrente e gera um pico de centenas de volts. O **diodo de roda livre** dá um caminho a essa corrente.',
    ],
    identify: [
      'No corpo vêm a tensão da bobina (5VDC) e o limite dos contatos (10A 250VAC).',
      'Com o multímetro: a bobina tem de dezenas a centenas de ohms; o par comum–NF dá continuidade em repouso, e o comum–NA não.',
    ],
    uses: ['Ligar lâmpadas e bombas com um microcontrolador', 'Automóveis: farol, buzina, partida', 'Trocar sinais de caminho', 'Travamento e segurança em painéis'],
    care: [
      '**A rede elétrica mata.** Desligue o disjuntor antes de mexer, use caixa fechada e mantenha as trilhas da rede afastadas das de baixa tensão.',
      'Um pino de microcontrolador não aciona a bobina, que pede de 30 a 100 mA. Use transistor e diodo.',
      'O limite dos contatos vale para carga resistiva. Motores e transformadores exigem folga.',
    ],
    together: [
      '**Com transistor e diodo:** o circuito padrão de acionamento.',
      '**Com LED e resistor em paralelo com a bobina:** mostra se o relé está ligado.',
      '**Com um filtro RC nos contatos:** reduz a faísca em cargas indutivas.',
    ],
    formulas: [
      ['P = V² / R_bobina', 'Consumo da bobina'],
      ['v_pico = L · Δi / Δt', 'Pico ao desligar sem o diodo'],
    ],
  },
  cristal: {
    sims: ['quarz'],
    how: [
      'O quartzo é **piezoelétrico**: a pressão gera tensão, e a tensão o deforma. Com uma tensão alternada, a lâmina vibra, com muita força apenas na sua frequência própria.',
      'Essa frequência depende do corte e da espessura e muda muito pouco com o tempo e a temperatura. O fator Q chega a centenas de milhares, contra cerca de 100 de um bom circuito LC.',
      'Os 32 768 Hz dos relógios são 2¹⁵: dividindo por dois quinze vezes, sobra exatamente um pulso por segundo.',
    ],
    identify: [
      'A frequência vem gravada na lata: 16.000 = 16 MHz. O cilindro metálico fino é quase sempre de 32,768 kHz.',
      'O **cristal** tem dois terminais úteis e precisa de um circuito que o faça oscilar. O **oscilador** pronto tem quatro e já entrega o sinal com alimentação.',
      'O multímetro não testa cristais: teste no circuito, com osciloscópio ou frequencímetro.',
    ],
    uses: ['Relógio de microcontroladores', 'Relógios de tempo real (DS3231, DS1307)', 'Rádios', 'Comunicação serial e USB'],
    care: [
      'Monte bem perto do CI, com trilhas curtas e os capacitores de carga ao terra.',
      'Quedas podem trincar a lâmina. Aqueça pouco ao soldar, sobretudo os cilíndricos.',
      'A ponta de prova do osciloscópio pode parar a oscilação; meça em 10×.',
    ],
    together: [
      '**Com dois capacitores de 12 a 22 pF:** o circuito usual em microcontroladores.',
      '**Com divisores (flip-flops):** gera frequências menores e exatas.',
      '**Ressonador cerâmico:** alternativa mais barata e menos precisa, cerca de 0,5%.',
    ],
    formulas: [
      ['erro por dia ≈ 0,0864 s · ppm', '20 ppm dão até 1,7 s por dia, ou cerca de 52 s por mês'],
      ['T = 1 / f', 'Período: 62,5 ns em 16 MHz'],
    ],
  },
};
