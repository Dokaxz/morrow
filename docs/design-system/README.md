# Design System do Morrow

O ponto de partida é o [`DESIGN.md`](../../DESIGN.md), na raiz. Aqui ficam os detalhes:

| Documento | Conteúdo |
| :--- | :--- |
| [design-tokens.md](design-tokens.md) | Todos os tokens, valores no claro e no escuro, e como os temas os sobrescrevem |
| [components.md](components.md) | Botões, campos, diálogos, linhas, selos, cartões, estados vazios, carregando e erro |
| [accessibility-and-motion.md](accessibility-and-motion.md) | Contraste medido, foco, teclado, redução de movimento e durações |
| [brand.md](brand.md) | Logo, símbolo, ícones do app, onde fica cada asset e a Social Preview do GitHub |

## Como os arquivos se ligam

```text
docs/brand/            kit oficial (fonte de verdade; não vai para o instalador)
  └─ npm run icon ──▶  assets/brand/*.png, build/icon.png, build/icon.ico
node_modules/@fontsource-variable/*
  └─ npm run fonts ─▶  assets/fonts/*.woff2
styles/tokens.css      fontes + primitivos + semânticos (light-dark)
style.css              componentes, só com tokens
src/themes.js          paletas de terceiros: sobrescrevem superfícies, texto, destaque e sintaxe
src/renderer.js        tema do CodeMirror (usa os mesmos tokens)
```

## Para mudar algo

- **Uma cor:** mude o primitivo ou o semântico em `styles/tokens.css`, confira o contraste (tabela em accessibility-and-motion.md) e tire um print nos dois temas.
- **Um componente:** em `style.css`, usando só tokens. Se precisar de um valor novo e recorrente, crie o token.
- **Um tema de terceiros:** em `src/themes.js`, com a paleta oficial do projeto; `themeVars()` calcula hover, seleção e o resto.
- **O logo ou o ícone:** troque o original em `docs/brand/` e rode `npm run icon`. Nunca edite os PNGs de `assets/brand/` à mão.
