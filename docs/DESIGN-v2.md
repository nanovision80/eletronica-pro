# eletronica-pro: design da aplicação web (v2)

Status: **aprovado**. Etapas 1 (base), 2 (conhecimento) e 3 (projetos e datasheets) implementadas.

## 1. O que muda

A v1 é um arquivo HTML com dados no navegador. A v2 é uma aplicação com servidor e banco de dados na sua rede, acessível pelo PC e pelo celular, com o mesmo estoque nos dois.

## 2. Decisões já tomadas

| Tema | Decisão | O que se abre mão |
|---|---|---|
| Servidor | PC ou Raspberry em casa, sem login | Fora de casa só abre com uma VPN, como Tailscale |
| Banco | SQLite | Não serve para vários servidores ao mesmo tempo, o que não é o caso |
| Datasheets | Biblioteca de PDFs + botão de busca externa | Baixar e anexar o PDF é manual |
| Ilustrações | Todas em 3D; na etapa 2, limitado às peças avulsas | Mais trabalho e mais peso; faixas menos legíveis (ver seção 7) |
| Projetos | Importar e exportar `.md`, comparar com o estoque e dar baixa | O `.md` precisa seguir um modelo de lista de materiais |

## 3. Stack

| Camada | Escolha | Por quê | Alternativa descartada |
|---|---|---|---|
| Servidor | Node 24 + Hono | Mesma linguagem da v1; Hono não traz outras dependências | Fastify: 15 dependências diretas para o mesmo resultado |
| Banco | SQLite embutido no Node | Nada para instalar ou compilar no Raspberry | PostgreSQL: outro serviço para manter. `better-sqlite3`: módulo nativo |
| Interface | React + TypeScript + React Router | Continua a v1 | |
| 3D | Three.js | 139 kB comprimido no teste; carregado só nas telas que usam | |
| Markdown | marked + DOMPurify | Exibe o projeto sem executar código embutido | |

Verificado antes de escrever este documento, com Node 22: leitura de 5.000 linhas em 2,6 ms, cópia do banco em uso e renderização 3D de um resistor.

**Risco aceito:** o Node 22 ainda marca o SQLite embutido como experimental. Por isso o acesso ao banco fica em um único módulo, que pode ser trocado por `better-sqlite3` sem mexer no resto.

**Reaproveitado da v1:** valores, tipos, busca, lote, conferência, Markdown, CSV e JSON, com seus 88 testes. São cerca de 1.500 das 2.950 linhas.

## 4. Telas

| Endereço | Conteúdo |
|---|---|
| `/` | Painel inicial |
| `/estoque` | Componentes: lista, busca, filtros e cadastro em lote |
| `/estoque/novo` e `/estoque/:id/editar` | Cadastro e edição, em página, com o desenho da peça ao lado |
| `/estoque/:id` | Detalhes: ilustração 3D, dados, teoria breve, datasheets, projetos que usam a peça, histórico |
| `/projetos` e `/projetos/:id` | Lista; projeto com materiais, o que falta e botão de montar |
| `/datasheets` | Biblioteca pesquisável, envio de PDF e busca externa |
| `/teoria` e `/teoria/:tipo` | Artigos curtos por componente |
| `/dados` | Configurações: nome, avisos, cópias, importação e exportação |

### Painel inicial

O esboço abaixo é da versão 2.0. O visual atual está em "Visual (versão 2.4)", na seção 12.

```
┌ Estoque ─────────┬──────────────────────────────────────────────┐
│ Início           │ [ Buscar em componentes, projetos, datasheets ]│
│ Estoque          │                                              │
│ Projetos         │ 312 itens   8.940 un.   14 acabando   6 zerados│
│ Datasheets       │                                              │
│ Teoria           │ [+ Adicionar] [Em lote] [Projetos] [Datasheets]│
│ Dados            │                                              │
│                  │ Itens por tipo      │ Acabando                │
│                  │ ███████ Resistores  │ NE555P      2           │
│                  │ ████ Capacitores    │ BC547       1           │
│                  │ ──────────────────────────────────────────── │
│                  │ Prontos para montar │ Últimas movimentações   │
└──────────────────┴──────────────────────────────────────────────┘
```

No celular, o menu vira uma barra inferior. Cada número do painel leva à lista já filtrada.

## 5. Banco de dados

| Tabela | Guarda |
|---|---|
| `components` | Os mesmos campos da v1, com especificações em JSON, mais o limite de estoque baixo |
| `movements` | Toda mudança de quantidade: antes, depois, motivo, data e montagem de origem |
| `projects` | Título, situação, etiquetas e o texto `.md` original |
| `project_links` | Peças do estoque escolhidas à mão para uma linha de materiais, ou a marca "não controlar" |
| `builds` | Cada montagem, com a quantidade e se foi desfeita |
| `datasheets`, `component_datasheets` | Título, referência, arquivo e ligação com componentes |

- Os PDFs ficam em uma pasta, não dentro do banco.
- Alterações de quantidade são enviadas como diferença (`+1`), para que PC e celular não apaguem a mudança um do outro. Na edição de um item já alterado em outro aparelho, o servidor recusa e pede para recarregar.
- **Backup diário automático** do banco, com as 14 últimas cópias. Ele fica no mesmo disco, então o painel lembra de baixar uma cópia completa (banco + PDFs) de tempos em tempos.

## 6. Projetos em Markdown

Modelo que eu também usarei ao criar projetos no Claude Code:

```markdown
---
titulo: Pisca-pisca com NE555
situacao: ideia
dificuldade: iniciante
etiquetas: temporizador, LED
---

## Lista de materiais

| Qtd | Componente | Observação |
|---:|---|---|
| 1 | CI NE555P DIP-8 | |
| 2 | resistor 10k 1/4W | |
| 1 | capacitor eletrolítico 10uF 16V | |
| 1 | LED vermelho 5mm | |

## Montagem

Texto livre, com imagens por link, código e tabelas.
```

A coluna **Componente** é lida pelo mesmo interpretador do cadastro em lote.

| Critério | Regra |
|---|---|
| Referência | `NE555` aceita `NE555P`; o contrário pede confirmação |
| Valor principal | Precisa ser igual |
| Tensão, potência e corrente máximas | O estoque pode ser maior que o pedido, nunca menor |
| Tensão de Zener, de saída e de bobina | Precisa ser igual |
| Cor, subtipo, dielétrico | Se diferentes ou não informados, pede confirmação |

Cada linha fica como **tem**, **parcial**, **falta** ou **confirmar**. Você pode corrigir a escolha, e ela fica salva.

- **Montar:** informa quantas unidades, mostra o que será descontado e só então grava, tudo de uma vez. Se faltar peça, não desconta nada.
- **Desfazer:** devolve as peças da montagem inteira.
- **Exportar:** devolve o mesmo `.md`; só o cabeçalho muda se você alterar a situação. Também dá para exportar todos em ZIP.
- Um `.md` fora do modelo é importado e exibido, com aviso de que não há materiais para comparar.

## 7. Ilustrações 3D

Modelos gerados por código a partir dos dados do item, sem imagens de terceiros. Dá para girar e aproximar.

| Componente | Modelo |
|---|---|
| Resistor PTH | Corpo com 4 ou 5 faixas calculadas do valor e da tolerância |
| Resistor SMD | Bloco no tamanho do encapsulamento, com o código impresso (`472`, `4701`) |
| Capacitor | Disco cerâmico com código (`104`), eletrolítico com faixa do negativo, poliéster, SMD |
| Diodo e LED | DO-35, DO-41 com faixa do catodo; LED na cor cadastrada, perna maior no anodo |
| Transistor e regulador | TO-92, TO-220, SOT-23, com a referência no corpo |
| CI | DIP e SOIC com o número certo de pinos e marca do pino 1; TQFP |
| Outros | Indutor, potenciômetro, trimpot, cristal, relé, botão, barra de pinos |
| Sem modelo próprio | Desenho 2D |

- **As faixas de cor aparecem também em texto**, com nome da cor e significado. Isso resolve a legibilidade do 3D e atende quem não distingue as cores.
- **Nada é presumido em silêncio.** Sem tolerância cadastrada, a última faixa é a mais comum e o texto avisa "suposta". Sem encapsulamento, o texto diz "ilustração típica".
- **A pinagem não é indicada**, porque varia entre fabricantes: isso é papel do datasheet.
- Em aparelhos sem suporte a 3D, ficam o texto e os dados.

## 8. Datasheets

- Envio de PDF pelo PC ou celular, ligado a um ou mais componentes. O mesmo arquivo enviado duas vezes não é duplicado.
- Pesquisa por referência, título e componente.
- O botão de busca externa abre uma nova aba com a referência em sites como Octopart, AllDatasheet, Mouser e DigiKey. Os endereços ficam em um arquivo de configuração. A conferência de cada endereço está na seção 12, etapa 3.
- Pesquisa no texto dentro dos PDFs fica fora da v2.

## 9. Teoria

Um artigo curto para 12 tipos: resistor, potenciômetro, capacitor, indutor, diodo, LED, transistor, circuito integrado, regulador, chave, relé e cristal. Cada um traz o que faz, a fórmula principal, como identificar, usos comuns e cuidados. O resumo aparece também na tela do componente.

O conteúdo é didático e geral. Limites de uma peça específica vêm do datasheet.

## 10. Segurança sem login

Qualquer pessoa no seu Wi-Fi poderá ver e alterar o estoque. O que o design protege:

- **Sites maliciosos abertos no seu navegador** não conseguem gravar no servidor: ele confere a origem de cada pedido e o endereço usado.
- PDFs são verificados e têm limite de tamanho; o Markdown é limpo antes de ser exibido.
- **Não abra a porta do servidor no roteador.** Para acesso externo, use uma VPN.

Como a rede local usa `http://`, o navegador bloqueia alguns recursos em outros aparelhos, como a cópia automática para a área de transferência e a instalação como aplicativo. O app terá alternativas para copiar.

## 11. Migração da v1

Em **Configurações**, importe o JSON da v1. Ele passa pela mesma conferência, com identificadores e datas preservados. O `estoque.html` continua funcionando, mas os dois não se sincronizam: depois de migrar, use só a v2.

## 12. Decisões da aprovação

Escolhida a opção A nas quatro.

### D1. Instalação

| Opção | Vantagem | Desvantagem |
|---|---|---|
| **A. Pacote pronto + Node (recomendada)** | Instala o Node, descompacta e inicia; funciona em Windows, Linux e Raspberry | Atualizar é trocar os arquivos do app |
| B. Docker | Isolado e fácil de atualizar | Exige Docker, mais pesado no Raspberry e no Windows |

### D2. Aviso de estoque baixo

| Opção | Vantagem | Desvantagem |
|---|---|---|
| **A. Limite geral de 5, ajustável por item (recomendada)** | Funciona sem configurar nada | Avisa também sobre peças de que você só tem poucas por natureza, até ajustar |
| B. Só por item | Só avisa o que você marcou | Painel vazio até configurar |
| C. Só o limite geral | Mais simples | 5 resistores e 5 Arduinos são tratados igual |

### D3. Calculadoras junto da teoria

| Opção | Vantagem | Desvantagem |
|---|---|---|
| **A. Três: código de cores, lei de Ohm e resistor para LED (recomendada)** | Úteis na bancada, e o código de cores já é necessário para o 3D | Um pouco mais de escopo |
| B. Nenhuma | Escopo menor | Só texto e fórmulas |

### D4. Execução

| Opção | Vantagem | Desvantagem |
|---|---|---|
| **A. Três entregas, com sua aprovação entre elas (recomendada)** | Você já usa a primeira e corrige o rumo cedo | Mais idas e vindas |
| B. Tudo de uma vez | Uma única entrega | Ajustes só aparecem no fim |

Entregas da opção A:

1. **Base:** servidor, banco, migração, painel, estoque, histórico e backup.
2. **Conhecimento:** tela de detalhes, 3D, teoria e calculadoras.
3. **Projetos e datasheets.**

### Definido durante a etapa 1

- Os botões `+` e `−` enviam a diferença. Já um número digitado é tratado como contagem: se a quantidade mudou em outro aparelho nesse meio-tempo, o servidor recusa e avisa.
- Componentes excluídos ficam recuperáveis no banco por 30 dias; o histórico deles permanece.
- A cópia diária só é feita nos dias em que houve mudança, para que as 14 guardadas sejam diferentes entre si.
- Restaurar uma cópia guarda antes o estado atual, na mesma lista.
- As tabelas de projetos e datasheets serão criadas na etapa 3, por migração automática do banco.

### Visual (versão 2.1)

Substituído pelo da versão 2.4, no que for diferente.

Escolhida a opção A, "Bancada" (`docs/visual/opcao-A-bancada.jpg`), com estas definições do usuário:

- Cards sem moldura, com fundo só um tom acima do fundo da janela e cantos de 8 px.
- Cadastro, edição, lote e exportação abrem em uma janela no centro da tela.

Decorrências:

- O Estoque abre em cards; a tabela continua em um botão, e a escolha fica guardada no navegador.
- Placas, módulos e sensores reconhecidos pela referência usam os desenhos do uSini Diagrams (`src/ui/pecas`). As peças avulsas são desenhadas em `src/ui/Part.tsx`, com as cores e os códigos do valor real.
- Sem tolerância cadastrada, o resistor é desenhado com 5% (dois algarismos) ou 1% (três).

### Definido durante a etapa 2 (versão 2.2)

Escolhas do usuário: começar pela teoria dos 12 tipos e usar 3D só nas peças avulsas. Placas, módulos, sensores, motores e fontes ficam com o desenho.

- O formato da peça é deduzido em um só lugar (`src/ui/form.ts`). O desenho, o modelo 3D e o texto das marcações partem dele.
- O 3D só redesenha quando algo muda, para poupar a bateria. A roda do mouse aproxima apenas com Ctrl, para não prender a rolagem da página.
- Teoria e 3D são baixados pelo navegador só quando abertos.
- As 18 simulações vêm do projeto electronic-components, de FrankG65 (MIT), traduzidas do alemão. As cerca de 81 restantes ficam para depois.
- Diferenças em relação ao original:
  - Fonte com capacitor: a conta da ondulação usava 100 Hz em um circuito de meia onda. Agora usa 60 Hz, como a rede no Brasil, e a medição recomeça a cada ajuste.
  - Regulador: com a proteção térmica atuando, a saída aparece como instável, e não como 5 V. A ligação do capacitor de entrada ao terra foi completada.
  - NE555: a forma de onda é calculada em passos menores, a janela acompanha a frequência, e acima de 8 Hz o LED mostra o brilho médio em vez de piscar.
- As simulações começam pausadas quando o aparelho pede menos movimento e param fora da tela.

### Definido durante a etapa 3 (versão 2.3)

Escolhas do usuário:

| Tema | Decisão | O que se abre mão |
|---|---|---|
| Imagens dos projetos | O servidor guarda uma cópia; o navegador continua sem acessar outros sites | O servidor passa a baixar arquivos externos, e a cópia completa cresce |
| Busca externa | Octopart, AllDatasheet, Mouser, DigiKey e uma busca geral no Google | Mais links na tela |
| Vários itens do estoque servem à mesma linha | As unidades são somadas | Uma montagem pode misturar tolerâncias ou encapsulamentos |
| Importar um título que já existe | Pergunta entre atualizar, que mantém escolhas e montagens, e criar outro | Um clique a mais |
| Situação | ideia, em andamento e concluído, com troca manual. Outro valor vindo do arquivo é mantido | Montar não muda a situação |
| Limites | PDF até 50 MB; imagens PNG, JPEG, GIF, WebP e SVG até 10 MB | |
| Linha sem controle, como fio ou solda | Pode ser marcada "não controlar" e deixa de impedir a montagem | |
| Exclusão de projeto e datasheet | Tem Desfazer e fica 30 dias no banco, como as peças | |
| Ordem de uso | Primeiro a peça mais próxima do pedido | |
| Encapsulamento diferente ou não cadastrado | Pede confirmação | Mais cliques |

Como a comparação se comporta (`src/projects/match.ts`):

- "NE555 aceita NE555P" vale para um sufixo só de letras, colado à referência. "ESP32" e "ESP32-C3" pedem confirmação. Um número cortado no meio é outra peça: LM35 não aceita LM358.
- Com a referência igual, o que não foi cadastrado não gera dúvida, e um valor diferente pede confirmação em vez de descartar a peça.
- Em fonte, sensor, módulo e motor, a tensão é a de uso, e não a máxima: precisa caber na faixa ou pede confirmação.
- Duas linhas não contam a mesma unidade. As linhas com peça escolhida à mão reservam primeiro.
- Texto que sobra na linha não impede a comparação, mas aparece como "não comparado".

Montagem:

- A tela envia o que mostrou. Se o estoque mudou nesse meio-tempo, o servidor recusa e pede nova conferência.
- Desfazer soma as unidades de volta, então mudanças feitas depois da montagem permanecem. Uma peça excluída volta só com as unidades devolvidas. Se ela foi apagada de vez, após 30 dias, nada é devolvido.
- Ao juntar duas peças, as escolhas de projetos e os datasheets passam para a que ficou.

Arquivos:

- PDFs ficam em `dados/datasheets` e imagens em `dados/imagens`, com nome calculado do conteúdo ou do endereço. A cópia diária guarda só o banco; a completa leva tudo.
- A cópia completa é gravada e lida aos poucos, para caber na memória de um Raspberry, com limite de 4 GB. Restaurar confere cada PDF e não apaga os arquivos atuais, para que a cópia de segurança continue válida.
- O servidor só baixa imagens da internet: endereços da rede local são recusados no momento da conexão, inclusive após redirecionamento.
- O `.md` precisa estar em UTF-8. Outra codificação é recusada, porque a exportação não sairia idêntica.

Endereços da busca externa, conferidos em 30/12/2026 com a referência NE555P: Octopart, Mouser e Google responderam. AllDatasheet e DigiKey recusam acesso automático (erro 403) e precisam ser conferidos em um navegador. A lista pode ser trocada em `buscas`, no `config.json`.

### Visual (versão 2.4)

O usuário definiu as imagens de `mocks/` como referência de layout. Elas substituem a opção "Bancada" e duas definições anteriores: agora os cards têm moldura fina, e cadastro e edição abrem em página inteira.

Escolhas do usuário:

| Tema | Decisão | O que se abre mão |
|---|---|---|
| Alcance | Só o layout, com os dados que já existem e sem mudar o banco | Foto, fabricante, modelo, descrição, tags, projeto por formulário e Relatórios ficam para outra etapa |
| Menu | Início, Componentes, Projetos, Documentação, Teoria e Configurações | Um item a mais que nas imagens, e Relatórios fora |
| Topo | Nome definido em Configurações e sino com avisos reais: peças acabando e cópia completa pendente. Sem login | O nome é o mesmo em todos os aparelhos, e a inicial fica no lugar da foto |
| Painel | Blocos das imagens primeiro; os que já existiam vêm abaixo | Página mais longa |
| Quarto número do painel | Peças acabando, no lugar de "Taxa de organização", que não tinha definição | Texto diferente da imagem |
| Etiquetas | Novo (até 7 dias), Acabando e Esgotado, no lugar de Popular e Destaque | |
| Card lateral | Leva à Teoria | |
| Páginas e janelas | Cadastro e edição em página; lote, exportação, montagem e escolha de peças em janela | |

Decorrências:

- Os endereços não mudaram (`/estoque`, `/datasheets`, `/dados`), para não quebrar favoritos.
- O card "Ver Relatórios" deu lugar a "Cadastrar em lote", e "Registrar Projeto" virou "Importar projeto".
- No lugar da foto, o cadastro mostra o desenho da peça, refeito a cada campo preenchido.
- Sair de um formulário preenchido, por link, botão voltar ou fechamento da aba, pergunta antes.
- A placa do banner, os ícones e a marca foram desenhados em SVG para o programa. A fonte passou de Barlow para Inter.
- As imagens só mostram o tema claro em computador. O tema escuro, o tablet (menu em trilho) e o celular (menu embaixo) foram derivados delas.

## 13. Critérios de aceite

1. O pacote inicia com um comando, em uma pasta limpa, sem baixar nada.
2. O JSON da v1 importa sem perda, e os testes existentes continuam passando.
3. PC e celular alterando a mesma peça não perdem nenhuma mudança.
4. Uma montagem com peça em falta não altera nada; desfazer restaura as quantidades exatas.
5. Um projeto importado e exportado sem edição sai idêntico.
6. Faixas de cor e códigos SMD conferidos contra tabela para toda a série E24 e E96.
7. Pedido vindo de outro site é recusado.
8. Restaurar o backup em uma pasta nova reproduz estoque, projetos e PDFs.
9. Uso verificado em 360, 768 e 1440 px, nos dois temas.

## 14. Fora da v2

Login, vários usuários, fotos, preços, localização física, consulta a APIs de distribuidores e pesquisa dentro dos PDFs.
