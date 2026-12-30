# eletronica-pro

Aplicação web de uso pessoal para catalogar componentes eletrônicos. Roda em um PC ou Raspberry na rede de casa, sem login, e é usada no PC e no celular. O objetivo seguinte é montar projetos a partir das peças do estoque.

- Versão atual: **2.2.0**. Etapas 1 (base) e 2 (conhecimento) entregues. **Falta a etapa 3: projetos e datasheets.**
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
- Cards **sem moldura**, com fundo só um tom acima do fundo da janela e cantos levemente arredondados.
- Cadastro, edição e lote abrem em **janela modal no centro da tela**, nunca na lateral.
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
- O e2e usa `unzip` e `iniciar.sh`, então só roda em Linux. O Playwright não está no `package.json`: `npm install --no-save playwright && npx playwright install chromium`.
- Uma parte só do e2e: `node tests/e2e.cjs migration`, `inventory` ou `knowledge`. Para rodar partes ao mesmo tempo, dê a cada uma uma porta inicial, com folga: `PORTA=4320 node tests/e2e.cjs inventory`.
- `SHOTS=<pasta>` no e2e grava capturas de tela.
- `ESTOQUE_DADOS` e `ESTOQUE_PORTA` trocam a pasta de dados e a porta. Use-os em testes manuais, para não tocar no estoque real.

## Arquitetura

React 19, React Router 8, TypeScript estrito e Vite no navegador; Hono e o SQLite embutido no Node no servidor. O pacote final não tem dependências para instalar.

| Pasta | Conteúdo |
|---|---|
| `src/domain` | Regras puras: tipos (`catalog.ts`), valores e unidades (`units.ts`), marcações (`marks.ts`), contas (`calc.ts`), resumos de teoria (`theory.ts`) |
| `src/search`, `src/batch`, `src/io` | Busca, leitura do lote, Markdown, CSV, JSON |
| `src/server` | `app.ts` (rotas), `stock.ts` (regras de gravação), `db.ts`, `copies.ts` (backup), `read.ts` (validação da entrada), `security.ts`, `main.ts` |
| `src/ui` | Telas. `store.tsx` guarda o estoque e consulta o servidor a cada 10 s; `panels.tsx` abre as janelas |
| `src/ui/form.ts` | Formato físico da peça. O desenho (`Part.tsx`), o modelo 3D (`three/`) e as marcações em texto (`marks.ts`) partem dele |
| `src/ui/theory`, `src/ui/simulador` | Artigos, calculadoras e as 18 simulações |
| `src/ui/pecas` | Desenhos do uSini Diagrams, escolhidos em `drawings.ts` |
| `pacote/` | Scripts de início, LEIA-ME, licenças e o montador do ZIP |

## Regras que não aparecem à primeira vista

- **Banco:** só `db.ts` conhece o SQLite. Nunca altere uma migração publicada; acrescente outra ao fim de `MIGRATIONS`. Já há uma publicada.
- **Nome do projeto:** era `estoque-componentes` até os primeiros pacotes da 2.2.0. O nome antigo continua de propósito em três lugares: no campo `app` dos backups em JSON (`src/io/backup.ts`), no serviço do systemd e no atalho de início do Windows. Trocar o primeiro faria o programa recusar backups existentes; trocar os outros deixaria duplicado ou órfão o início automático de quem já o ativou. O título nas telas é "Estoque de componentes".
- **Quantidades:** os botões `+` e `−` enviam a diferença; um número digitado é contagem e é recusado se o valor mudou em outro aparelho. A edição confere `version` e responde 409 em conflito. Toda mudança gera uma linha em `movements`.
- **Segurança:** toda gravação exige o cabeçalho `x-estoque: 1` e a mesma origem (use `request` e `send` de `src/ui/api.ts`).
- **CSP estrita:** nada de script embutido, atributo `style` em HTML injetado, `eval` ou recurso externo. O `style` do React funciona, porque altera a página por código.
- **Rede local em `http://`** não é contexto seguro: não há `navigator.clipboard` nem `crypto.randomUUID`. Use `copyText` (`src/ui/parts.tsx`) e `uid` (`src/domain/text.ts`).
- **Nada é presumido em silêncio:** valor ambíguo pede confirmação; tolerância ou encapsulamento ausente aparece como suposto. A pinagem não é indicada, porque varia entre fabricantes.
- **Teoria e 3D** são carregados sob demanda. Mantenha `three` e `simulador` fora do carregamento inicial.
- **`simulador/`:** edite os arquivos direto; a tradução automática que os gerou não existe mais. As diferenças em relação ao original estão em `docs/DESIGN-v2.md`, seção 12.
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

**Conferido:** 116 testes de unidade e o e2e completo, em Chromium no Linux, em 360, 768 e 1440 px, nos dois temas.

**Nunca testado:** scripts no Windows, Raspberry, celular de verdade, Firefox, Safari e início automático após reiniciar o computador.

**Limitação conhecida:** no lote, "2 vias" em um conector é tratado como ambíguo.

## Próximos passos

### Etapa 3: projetos e datasheets (aguarda o aval do usuário para começar)

Especificação nas seções 4 a 6 e 8 de `docs/DESIGN-v2.md`. Nada foi escrito ainda.

1. **Banco:** nova migração com `projects`, `project_links`, `builds`, `datasheets` e `component_datasheets`, e a montagem de origem em `movements`.
2. **Projetos em `.md`:** importar, exibir e exportar. A coluna Componente da lista de materiais é lida pelo interpretador do lote (`src/batch/parse.ts`). O texto original fica guardado, para que exportar sem editar devolva um arquivo idêntico.
3. **Comparar com o estoque:** cada linha fica como tem, parcial, falta ou confirmar, segundo a tabela da seção 6. A escolha manual fica salva.
4. **Montar e desfazer:** mostra o que será descontado e grava em uma só transação. Se faltar peça, não desconta nada.
5. **Datasheets:** envio de PDF com verificação e limite de tamanho, sem duplicar, ligado a componentes; busca na biblioteca; botão de busca externa. Os PDFs ficam em uma pasta, fora do banco.
6. **Integrar:** menu, painel ("Prontos para montar"), detalhes da peça (datasheets e projetos que a usam) e cópia completa com os PDFs (`copies.ts`).
7. **Fechar:** testes, e2e, LEIA-ME, licenças e pacote. Os critérios de aceite 4, 5 e 8 da seção 13 são desta etapa.

Pontos a decidir com o usuário antes de codificar:
- O modelo de projeto prevê imagens por link, mas a CSP atual bloqueia imagens externas. É preciso escolher entre liberar, guardar uma cópia local ou mostrar só o link.
- Quais sites entram na busca externa. Os endereços previstos (Octopart, AllDatasheet, Mouser, DigiKey) ainda não foram conferidos.

O design prevê `marked` e `DOMPurify` para exibir o Markdown; nenhum dos dois está instalado.

### Depois

- Traduzir as cerca de 81 simulações restantes de FrankG65/electronic-components.
- Sugerir e desenvolver projetos com as peças do estoque, no modelo `.md` da seção 6. O estoque sai em Markdown pela própria aplicação.

## Ao concluir uma mudança

1. `npm run typecheck`, `npm test`, `npm run package` e `npm run e2e`.
2. Mudança visual: confira em 360, 768 e 1440 px, nos temas claro e escuro, sem rolagem lateral nem erro no console.
3. Atualize a versão no `package.json`, `docs/DESIGN-v2.md` se houve decisão nova, e este arquivo se o estado ou uma regra mudou.
4. Quem atualiza o programa troca os arquivos e mantém a pasta `dados`. Nenhuma versão pode exigir mais que isso.
