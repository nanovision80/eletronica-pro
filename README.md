# eletronica-pro

Estoque de componentes eletrônicos.

Aplicação web para uso pessoal na rede de casa: servidor Node com SQLite e telas em React.

## Usar

Descompacte `eletronica-pro-<versão>.zip` e siga o `LEIA-ME.txt`.

## Desenvolver

```
npm install
npm run build      # gera dist/
npm start          # inicia em http://localhost:3000, com dados em dist/dados
npm run dev        # telas com recarga automática; exige o servidor aberto
npm test           # regras, busca, servidor, segurança e cópias
npm run package    # gera o ZIP para uso
npm run e2e        # testa o ZIP, em Linux ou Windows; requer Playwright com Chromium
```

- `src/domain`, `search`, `batch`, `io`: regras, sem depender de tela ou servidor.
- `src/projects`: leitura do projeto em `.md` e comparação com o estoque.
- `src/server`: API e banco. Só `db.ts` conhece o SQLite.
- `src/ui`: telas.
- `src/ui/pecas`: desenhos do [uSini Diagrams](https://github.com/usini/diagrams), sob a licença nessa pasta.
- `src/ui/simulador`: simulações de [electronic-components](https://github.com/FrankG65/electronic-components), traduzidas, sob a licença nessa pasta.
- `src/ui/form.ts`: formato físico da peça; o desenho 2D, o modelo 3D (`src/ui/three`) e as marcações em texto partem dele.
- `v1/`: versão anterior, em arquivo único.
- `docs/DESIGN-v2.md`: decisões e trade-offs.
