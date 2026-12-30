# eletronica-pro

Aplicação web de uso pessoal para catalogar componentes eletrônicos. Roda em um PC ou Raspberry na rede de casa, sem login, e é usada no PC e no celular. Também guarda projetos em Markdown, compara a lista de materiais com o estoque e mantém uma biblioteca de datasheets.

- Versão atual: **2.4.0**. As três etapas estão implementadas: base, conhecimento, e projetos e datasheets. A 2.4 trouxe o visual das imagens de `mocks/`.
- Especificação completa, com opções descartadas e motivos: `docs/DESIGN-v2.md`. Leia as seções citadas abaixo antes de mexer na área correspondente.
- `docs/DESIGN.md` e `v1/` são da versão 1 (arquivo HTML único), mantida só para consulta e para o teste de migração.

## Regra 0

**Nenhuma decisão é tomada sem consulta ao usuário.** Ao encontrar algo não definido:

1. Pare.
2. Diga qual é a lacuna.
3. Apresente alternativas, com vantagens e desvantagens de cada uma.
4. Aguarde a decisão dele antes de continuar.

## Combinados com o usuário

- O trabalho é dividido em etapas, com aprovação dele entre uma e outra.
- Interface, documentação e mensagens em português do Brasil. Nomes no código em inglês, com comentários em português. Exceção: `src/ui/simulador` mantém os nomes internos em alemão do projeto original.
- As imagens de `mocks/` são a **referência de layout**. Decisões e diferenças: `docs/DESIGN-v2.md`, seção 12, "Visual (versão 2.4)".
- Cards brancos com **moldura fina** e cantos arredondados; uma cor suave por assunto: azul, peças; verde, projetos; lilás, documentação; laranja, atenção.
- Cadastro e edição de componente abrem em **página inteira**. Lote, exportação, montagem e escolha de peças abrem em **janela no centro da tela**, nunca na lateral.
- Nada de campo, número ou botão sem função: o que as imagens mostram e o programa não tem fica fora até ser aprovado.
- 3D só nas peças avulsas. Placas, módulos, sensores, motores e fontes ficam com o desenho.
- Precisa funcionar com o servidor em Windows e em Linux, inclusive Raspberry.

## Comandos

```
npm install
npm run dev        # telas com recarga; exige o servidor aberto (npm run build && npm start)
npm run typecheck
npm test           # Vitest
npm run build      # dist/site e dist/servidor.mjs
npm start          # http://localhost:3000, dados em dist/dados
npm run package    # eletronica-pro-<versão>.zip, o que o usuário instala
npm run e2e        # testa o ZIP: rode `npm run package` antes
```

- Requer Node 22.16 ou mais novo (24 recomendado).
- O e2e roda em Linux (`unzip` e `iniciar.sh`) e em Windows (`tar` e `iniciar.cmd`). O Playwright não está no `package.json`: `npm install --no-save playwright && npx playwright install chromium`.
- Uma parte só do e2e: `node tests/e2e.cjs migration`, `inventory`, `knowledge` ou `projects`. Para rodar partes ao mesmo tempo, dê a cada uma uma porta inicial, com folga: `PORTA=4320 node tests/e2e.cjs inventory`.
- No e2e, `waitForFunction` com função assíncrona segue sem esperar o resultado. Para esperar o servidor, use `waitServer`.
- `SHOTS=<pasta>` no e2e grava capturas de tela.
- `ESTOQUE_DADOS` e `ESTOQUE_PORTA` trocam a pasta de dados e a porta. Use-os em testes manuais, para não tocar no estoque real.

## Arquitetura

React 19, React Router 8, TypeScript estrito e Vite no navegador; Hono e o SQLite embutido no Node no servidor. O pacote final não tem dependências para instalar.

| Pasta | Conteúdo |
|---|---|
| `src/domain` | Regras puras: tipos (`catalog.ts`), valores e unidades (`units.ts`), marcações (`marks.ts`), contas (`calc.ts`), resumos de teoria (`theory.ts`) |
| `src/search`, `src/batch`, `src/io` | Busca, leitura do lote, Markdown, CSV, JSON |
| `src/projects` | Projeto em `.md`: leitura (`markdown.ts`), comparação com o estoque (`match.ts`) e imagens citadas (`images.ts`) |
| `src/server` | `app.ts` (rotas), `stock.ts` (regras de gravação), `db.ts`, `copies.ts` (backup), `read.ts` (validação da entrada), `security.ts`, `main.ts`; `projects.ts`, `datasheets.ts`, `images.ts` (cópia de imagens), `searches.ts` (busca externa), `files.ts` e `zip.ts` |
| `src/ui` | Telas. `store.tsx` guarda o estoque e consulta o servidor a cada 10 s; `panels.tsx` abre as janelas e mostra o aviso com Desfazer; `Topbar.tsx` tem a busca geral, o sino e o nome; `icons.tsx`, os ícones, a marca e a placa do banner |
| `src/ui/ComponentForm.tsx` | Formulário da peça, usado em página (`pages/ComponentEdit.tsx`) e na janela do lote |
| `src/ui/form.ts` | Formato físico da peça. O desenho (`Part.tsx`), o modelo 3D (`three/`) e as marcações em texto (`marks.ts`) partem dele |
| `src/ui/theory`, `src/ui/simulador` | Artigos, calculadoras e as 18 simulações |
| `src/ui/pecas` | Desenhos do uSini Diagrams, escolhidos em `drawings.ts` |
| `pacote/` | Scripts de início, LEIA-ME, licenças e o montador do ZIP |

## Regras que não aparecem à primeira vista

- **Banco:** só `db.ts` conhece o SQLite. Nunca altere uma migração publicada; acrescente outra ao fim de `MIGRATIONS`. Já há duas publicadas.
- **Nome do projeto:** era `estoque-componentes` até os primeiros pacotes da 2.2.0. O nome antigo continua de propósito em três lugares: no campo `app` dos backups em JSON (`src/io/backup.ts`), no serviço do systemd e no atalho de início do Windows. Trocar o primeiro faria o programa recusar backups existentes; trocar os outros deixaria duplicado ou órfão o início automático de quem já o ativou. O nome nas telas é "EletrônicaPro".
- **Quantidades:** os botões `+` e `−` enviam a diferença; um número digitado é contagem e é recusado se o valor mudou em outro aparelho. A edição confere `version` e responde 409 em conflito. Toda mudança gera uma linha em `movements`.
- **Respostas fora de ordem:** em `store.tsx`, uma consulta ou confirmação atrasada não pode substituir dados mais novos. `refresh` compara `rev`, e `flush` compara `version`. Sem isso, a tela pode ficar com o número errado até o estoque mudar de novo.
- **Segurança:** toda gravação exige o cabeçalho `x-estoque: 1` e a mesma origem (use `request` e `send` de `src/ui/api.ts`).
- **CSP estrita:** nada de script embutido, atributo `style` em HTML injetado, `eval` ou recurso externo. O `style` do React funciona, porque altera a página por código. PDFs e imagens de projetos saem com política própria, em `app.ts`.
- **Rede local em `http://`** não é contexto seguro: não há `navigator.clipboard` nem `crypto.randomUUID`. Use `copyText` (`src/ui/parts.tsx`) e `uid` (`src/domain/text.ts`).
- **Nada é presumido em silêncio:** valor ambíguo pede confirmação; tolerância ou encapsulamento ausente aparece como suposto. A pinagem não é indicada, porque varia entre fabricantes.
- **Texto original do projeto:** o `.md` é guardado como veio, e exportar devolve um arquivo idêntico. Só `setStatus` altera o texto, e apenas a linha da situação.
- **Montagem:** `Stock.take` e `Stock.giveBack` só podem ser chamados dentro de uma transação. A tela envia o plano que mostrou, e o servidor recusa se ele mudou.
- **Markdown de terceiros:** `ProjectText.tsx` só deixa passar as listas de marcações e atributos permitidos e troca o endereço das imagens antes de o conteúdo entrar na página. O navegador nunca acessa outros sites.
- **Imagens:** só o servidor baixa, e `images.ts` recusa endereços da rede local na conexão. Não troque por `fetch`, que não permite essa conferência.
- **Teoria, 3D e texto do projeto** são carregados sob demanda. Mantenha `three`, `simulador`, `marked` e `dompurify` fora do carregamento inicial.
- **`simulador/`:** edite os arquivos direto; a tradução automática que os gerou não existe mais. As diferenças em relação ao original estão em `docs/DESIGN-v2.md`, seção 12.
- **Nome do usuário:** fica em `meta`, como o limite de aviso. Não é login nem identifica quem fez cada mudança.
- **Sair do formulário:** a pergunta usa `useBlocker`, que exige o roteador de dados criado em `App.tsx`. Não troque por `BrowserRouter`.
- **Cores** vêm das variáveis de `style.css`, com `light-dark()`. O tema segue o aparelho.
- **Obras de terceiros:** ao incluir ou remover, atualize `pacote/arquivos/LICENCAS.txt`.

## O que já foi feito

**Versão 1:** catálogo em um arquivo HTML, com busca, lote e exportação em Markdown.

**Etapa 1, base (2.0 e 2.1):**
- Servidor, banco, API e pacote para Windows, Linux e Raspberry, com início automático opcional.
- Painel inicial, estoque em cards ou tabela, busca com filtros (`tensao>=25`, `resistencia:1k..10k`), cadastro individual e em lote.
- Aviso de estoque baixo (limite geral de 5, ajustável por item), histórico, exclusão com desfazer.
- Importação do JSON da versão 1 e de CSV; exportação em Markdown; cópia diária, cópia completa e restauração.
- Redesenho visual "Bancada" e desenhos do uSini.

**Etapa 2, conhecimento (2.2):**
- Tela de detalhes com modelo 3D, código de cores ou marcações em texto, resumo de teoria e histórico. Sem WebGL, fica o desenho.
- Teoria dos 12 tipos, com 18 simulações traduzidas de FrankG65/electronic-components (MIT).
- Calculadoras: código de cores, lei de Ohm e resistor para LED.

**Etapa 3, projetos e datasheets (2.3):**
- Projetos em `.md`: importar, exibir, exportar, comparar com o estoque, escolher peças, montar e desfazer.
- Biblioteca de PDFs ligada às peças, com busca nela e em outros sites.
- Painel com os projetos prontos para montar; busca do painel cobre projetos e datasheets; cópia completa com PDFs e imagens.

**Visual das imagens (2.4):**
- Menu lateral com ícones, topo com busca geral, sino e nome, painel inicial novo e rodapé.
- Cadastro e edição em página, com o desenho da peça ao vivo e os últimos cadastrados.
- Tema escuro, tablet e celular derivados das imagens, que só mostram computador no tema claro.

**Conferido:** 155 testes de unidade, no Windows 11. As quatro partes do e2e passam, com `iniciar.cmd`. PDF aberto no Edge. Atualização da 2.2.0 para a 2.3.0 com a mesma pasta de dados. Até a 2.2.0, o e2e rodou em Linux.

**Nunca testado:** versões 2.3.0 e 2.4.0 em Linux e Raspberry, `iniciar-com-o-windows.cmd`, abertura automática do navegador, celular de verdade, Firefox, Safari e início automático após reiniciar o computador.

**Limitação conhecida:** no lote, "2 vias" em um conector é tratado como ambíguo.

## Próximos passos

### Conferir com o usuário

- Links de AllDatasheet e DigiKey: recusam acesso automático e só foram conferidos pelo formato do endereço.
- Refazer o e2e em Linux: as versões 2.3.0 e 2.4.0 só foram testadas em Windows.

### Depois

- Recursos das imagens de `mocks/` que ficaram fora da 2.4, cada um dependendo de aprovação: foto de peças e projetos; fabricante, modelo, descrição e tags; cadastro de projeto por formulário, gerando o `.md`; tela Relatórios.
- Traduzir as cerca de 81 simulações restantes de FrankG65/electronic-components.
- Sugerir e desenvolver projetos com as peças do estoque, no modelo `.md` da seção 6. O estoque sai em Markdown pela própria aplicação.

## Ao concluir uma mudança

1. `npm run typecheck`, `npm test`, `npm run package` e `npm run e2e`.
2. Mudança visual: confira em 360, 768 e 1440 px, nos temas claro e escuro, sem rolagem lateral nem erro no console.
3. Atualize a versão no `package.json`, `docs/DESIGN-v2.md` se houve decisão nova, e este arquivo se o estado ou uma regra mudou.
4. Quem atualiza o programa troca os arquivos e mantém a pasta `dados`. Nenhuma versão pode exigir mais que isso.
