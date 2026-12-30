# Catálogo de componentes eletrônicos: design da v1

Status: **aprovado e implementado**.

## 1. Objetivo

1. Cadastrar componentes com tipo, referência, valores e quantidade.
2. Encontrar qualquer peça rapidamente, por texto, valor equivalente ou faixa.
3. Exportar a lista completa em Markdown para desenvolver projetos no Claude Code.

## 2. Decisões já tomadas

| Tema | Decisão | O que se abre mão |
|---|---|---|
| Dados | Locais, em IndexedDB | Sem sincronização entre aparelhos |
| Entrega | Um único arquivo HTML | Não instala como PWA; uso limitado no celular |
| Stack | React + TypeScript | Exige build com Node para alterar o código |
| Modelo | Híbrido: campos por tipo + campos livres | Formulário e código maiores |
| Duplicados | Perguntar na conferência | Um passo a mais quando há repetição |
| Projetos | Desenvolvidos no Claude Code | Sem sugestões dentro da página |
| Extras | Lote, encapsulamento e datasheet, backup e importação | Localização física fica fora da v1 |

## 3. Consequências do arquivo único

Testado no Chromium 159 abrindo a página por `file://`:

| Verificação | Resultado |
|---|---|
| Dados continuam após fechar e reabrir | Sim |
| Dados continuam após renomear o arquivo | Sim |
| Dados continuam após mudar de pasta | Sim |
| Service worker (requisito para instalar) | Recusado pelo navegador |
| Armazenamento persistente garantido | Recusado (`persist()` retornou `false`) |
| Gravar em um arquivo escolhido pelo usuário | Funciona; o navegador pede permissão de novo ao reabrir |

O que isso significa:

- **Offline funciona**, porque tudo está dentro do arquivo.
- **Os dados ficam no navegador, não no HTML.** Copiar o HTML para outro PC leva o app vazio. Para levar o estoque, usa-se o backup.
- **O navegador pode apagar os dados** ao limpar dados de navegação ou se faltar espaço em disco. Por isso o backup faz parte do desenho principal (decisão D1).
- **Firefox, Safari e navegadores de celular não foram testados.** O layout será responsivo, mas abrir um HTML local no celular costuma ser restrito. O mesmo arquivo pode ser hospedado em HTTPS no futuro, sem reescrever o app. Nesse caso o endereço muda e o estoque é levado pelo backup.

## 4. Arquitetura

```
src/
  domain/      tipos, unidades, catálogo de tipos, chave de duplicidade
  search/      interpretação da consulta, filtros, ordenação
  batch/       interpretação das linhas coladas
  io/          Markdown, JSON, CSV
  storage/     IndexedDB e backup
  ui/          telas React
tests/         testes unitários e de ponta a ponta
dist/          estoque.html (entregável)
```

`domain`, `search`, `batch` e `io` não dependem de React nem do navegador, então podem ser testados isoladamente. O build usa Vite com `vite-plugin-singlefile`. O arquivo final não faz nenhuma requisição de rede; só os links de datasheet abrem páginas externas.

## 5. Modelo de dados

```ts
interface Quantity { base: number; max?: number; raw: string }  // 4700 e "4k7"; max só em faixas

interface Component {
  id: string;
  type: ComponentType;
  reference: string;                  // "NE555P", "BC547"; opcional em passivos
  specs: Record<string, Quantity | string>;
  extras: { name: string; value: string }[];
  package: string;                    // "DIP-8", "0805"
  datasheetUrl: string;               // somente http(s)
  quantity: number;                   // inteiro >= 0
  notes: string;
  createdAt: string;
  updatedAt: string;
}
```

É obrigatório informar tipo, quantidade e pelo menos a referência ou o valor principal.

| Tipo | Campos próprios (principal em negrito) |
|---|---|
| Resistor | **resistência**, tolerância, potência |
| Potenciômetro / trimpot | **resistência**, subtipo, curva, potência |
| Capacitor | **capacitância**, tensão, dielétrico, tolerância |
| Indutor | **indutância**, corrente |
| Diodo | **referência**, subtipo (retificador, Zener, Schottky...), tensão, corrente |
| LED | **cor**, tamanho, tensão direta, subtipo (comum, RGB, endereçável) |
| Transistor | **referência**, subtipo (NPN, PNP, MOSFET N, MOSFET P...), tensão, corrente |
| Circuito integrado | **referência**, função, tensão de alimentação |
| Regulador de tensão | **referência**, tensão de saída, corrente |
| Chave / botão | **subtipo**, polos e posições, corrente |
| Relé | **tensão da bobina**, contatos, corrente |
| Cristal / oscilador | **frequência** |
| Conector | **subtipo**, vias, passo |
| Sensor | **referência**, grandeza, interface, tensão |
| Display | **referência**, subtipo, resolução, interface |
| Módulo / placa | **referência**, função, tensão |
| Motor / atuador | **subtipo**, tensão, corrente |
| Fonte / bateria | **tensão**, subtipo, corrente, capacidade |
| Fusível / proteção | **corrente**, tensão, subtipo |
| Outro | apenas campos livres |

Acréscimos feitos na implementação:

- `subtipo` em potenciômetros e fontes, para não confundir trimpot com potenciômetro nem pilha com fonte.
- Faixas nos campos de tensão, como `3,3-5V`. A busca `tensao:4v` encontra esse item.

## 6. Interpretação de valores

Todo valor é guardado como foi digitado e também convertido para a unidade base.

| Entrada | Interpretação |
|---|---|
| `4k7`, `4,7k`, `4.7k`, `4700` | 4700 Ω |
| `0R47`, `R47` | 0,47 Ω |
| `100n`, `0,1uF`, `100000pF` | 100 nF |
| `104` em capacitor | 100 nF (código de três dígitos) |
| `1/4W`, `0,25W` | 0,25 W |

Valores ambíguos não são decididos em silêncio; vão para confirmação:

| Entrada | Dúvida |
|---|---|
| `1m` em resistor | 1 MΩ ou 1 mΩ |
| `472` em resistor | 472 Ω ou código SMD de 4,7 kΩ |
| `1.000` | mil ou um |

## 7. Busca

Uma única caixa, com resultado a cada tecla. Os termos se somam (E lógico), sem diferenciar maiúsculas ou acentos.

| Consulta | Encontra |
|---|---|
| `4k7` | Itens de 4700, mesmo cadastrados como `4.7k` |
| `ne55` | NE555, NE556 |
| `capacitor eletrolitico 25v` | Os três critérios juntos |
| `tensao>=25` | Tensão de 25 V ou mais |
| `resistencia:1k..10k` | Faixa de valores |
| `qtd<5` | Itens acabando |
| `-smd` | Exclui o termo |

- Sinônimos: `ci`/`integrado`, `pot`/`potenciômetro`, `trimmer`/`trimpot`.
- Sem resultado, a busca tenta referências parecidas (até um caractere de diferença) e avisa que são aproximadas.
- Ordem: referência exata, início da referência, valor igual, demais ocorrências.
- Filtros visíveis por tipo, encapsulamento e disponibilidade; ordenação por coluna.
- A busca roda em memória. Meta: menos de 50 ms com 5.000 itens, a ser medida nos testes.

## 8. Cadastro em lote

Uma linha por componente:

```
resistor 4k7 1/4W 50
capacitor 100nF 50V ceramico x30
CI NE555P DIP-8 10
transistor BC547 TO-92 25un
```

1. O último número isolado, ou `x30`, `30x`, `30un`, é a quantidade.
2. Um número só vira quantidade se a linha continuar identificando a peça sem ele: `CI 4017` fica com a quantidade pendente.
   Um número isolado no meio da linha pede confirmação.
3. A conferência mostra cada linha como **pronta**, **ambígua**, **repetida** ou **inválida**, com edição no local.
4. Nada é gravado antes da confirmação. A gravação é única: entram todas as linhas confirmadas ou nenhuma.

## 9. Duplicados

Dois itens são iguais quando coincidem tipo, referência, valores normalizados, campos livres e encapsulamento. Assim, `4k7` e `4.7k` são o mesmo resistor, mas `4k7 1/4W` e `4k7 1W` não.

As opções são **somar**, **substituir a quantidade** ou **manter separado**, por item ou para todos. A regra vale para cadastro individual, lote e importação.

## 10. Exportação em Markdown

Botões para copiar e para baixar. Sempre exporta o catálogo completo, mesmo com filtro ativo.

```markdown
# Estoque de componentes

Gerado em 2026-12-29. 3 itens, 90 unidades.

## Resistores (1 item, 50 unidades)

| Referência | Resistência | Potência | Encapsulamento | Qtd |
|---|---|---|---|---:|
| | 4,7 kΩ | 0,25 W | axial | 50 |

## Capacitores (1 item, 30 unidades)

| Referência | Capacitância | Tensão | Dielétrico | Encapsulamento | Qtd |
|---|---|---|---|---|---:|
| | 100 nF | 50 V | cerâmico | radial | 30 |

## Circuitos integrados (1 item, 10 unidades)

| Referência | Função | Encapsulamento | Qtd |
|---|---|---|---:|
| NE555P | temporizador | DIP-8 | 10 |
```

Colunas vazias em todo o grupo são omitidas, para reduzir o texto.

## 11. Backup e importação

- **JSON:** cópia completa e versionada, usada para restaurar.
- **CSV:** para planilhas, com `;` e UTF-8. A importação aceita `;` ou `,`.
- Toda importação passa pela mesma conferência do lote. Um arquivo inválido é recusado sem alterar o estoque.

## 12. Interface

- **PC:** filtros à esquerda, tabela no centro, formulário em painel lateral.
- **Tela estreita:** busca fixa no topo, itens em cartões, formulário em tela cheia.
- Botões `+` e `−` na própria lista para ajustar a quantidade.
- Ao salvar, "salvar e adicionar outro" mantém tipo e encapsulamento, para cadastro em sequência.
- Exclusão com opção de desfazer.
- Tema claro e escuro conforme o sistema; uso completo pelo teclado.

## 13. Backup e itens zerados

**Backup: gravação automática com lembrete.** O usuário escolhe uma pasta, e cada alteração é gravada em `estoque-backup.json`.

- É uma pasta, e não um arquivo, porque escolher um arquivo existente na janela de salvar pode esvaziá-lo antes de o app conseguir lê-lo.
- Antes de gravar, o app lê o arquivo que está lá. Se for de outro catálogo, como o de outro PC ou o deste antes de o navegador ser limpo, ele não sobrescreve e pergunta o que fazer.
- `estoque-backup-anterior.json` guarda a versão do dia anterior de uso.
- Só funciona em Chrome e Edge no computador. Nos demais, um lembrete aparece com 20 alterações pendentes ou 7 dias sem backup.

**Itens zerados:** continuam no cadastro e saem no Markdown na seção "Esgotados".

## 14. Critérios de aceite

1. `estoque.html` abre por duplo clique, sem rede e sem erros no console.
2. Os exemplos das seções 6, 7 e 8 passam como testes automatizados.
3. Exportar e reimportar o JSON em um catálogo vazio reproduz os mesmos itens.
4. Os dados permanecem após fechar o navegador.
5. Uso verificado em 360 px, 768 px e 1440 px de largura, nos dois temas.
6. Texto digitado nunca é executado como HTML nem quebra a tabela Markdown.

## 15. Fora da v1

Localização física, sincronização, múltiplos usuários, fotos, preços, sugestões de projeto na página e instalação como PWA.
