# Instruções para agentes

Morrow: app desktop (Electron 45 + CodeMirror 6, sem framework de UI) de notas em Markdown, tarefas e lembretes por cliente. Código em português do Brasil, interface em português.

## Interface: siga o Design System

Antes de mexer em qualquer coisa visual, leia o [`DESIGN.md`](DESIGN.md). O mínimo:

- Cores, fontes, espaços, raios, sombras e tempos vêm de [`styles/tokens.css`](styles/tokens.css). Em `style.css` e no HTML gerado por `src/renderer.js`, **nada de cor ou tamanho literal**: use os tokens semânticos (`--bg`, `--panel`, `--text`, `--muted`, `--accent`, `--danger`…). Faltou um token? Crie no `tokens.css` e documente em `docs/design-system/design-tokens.md`.
- Roxo só como destaque (botão principal, item escolhido, link, foco). Status sempre com texto ou ícone além da cor.
- Reaproveite os componentes de [`docs/design-system/components.md`](docs/design-system/components.md) (`.btn`, `.dialog` via `overlay()`, `.rem`, `.iss-st`, `.sec`, `.day-card`).
- Ícones: SVG de traço pelo helper `svg()`; nada de emoji como ícone e nada de biblioteca nova de ícones.
- Logo: só os PNGs de `assets/brand/` (gerados de `docs/brand/` por `npm run icon`). Não redesenhe.
- Teste no Morrow escuro e no claro, e numa paleta de terceiros; contraste AA; foco visível; respeite `prefers-reduced-motion`.

## Não mude sem pedido explícito

- `appId`, nome do produto, caminhos de dados (`userData`, `.morrow/`), associação de arquivos `.md` e o mecanismo de atualização (`electron-updater`, `build.publish`).
- O formato dos arquivos Markdown do usuário (aparência no editor se resolve com decoração, não reescrevendo o arquivo).
- Fluxos de login (OAuth, MCP, login por código do GitHub, ChatGPT) e onde os segredos ficam (`safeStorage`).
- Telemetria: o Morrow não tem e não deve ter.

## Comandos

- `npm run build` compila `src/` para `dist/`; `npm start` compila e abre.
- `npm run dist` gera o instalador em `release/`.
- `npm run icon` gera os assets da marca; `npm run fonts` copia as fontes.
- Releases: toda versão precisa de seção no `CHANGELOG.md` (Novidades/Correções) antes da tag; `scripts/release-notes.mjs` falha sem ela.
