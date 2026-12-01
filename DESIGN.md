# Design do Morrow

Este é o guia visual do Morrow. Vale para qualquer mudança de interface, feita por pessoa ou por agente de IA (Claude Code, Codex e outros). Os detalhes estão em [`docs/design-system/`](docs/design-system/README.md).

> **Resumo para quem tem pressa:** use os tokens de [`styles/tokens.css`](styles/tokens.css), nunca cores ou tamanhos soltos; roxo só para destaque; status sempre com texto ou ícone, além da cor; foco visível; nada de animação longa; o logo não se redesenha.

## 1. Filosofia

O Morrow é uma ferramenta de trabalho aberta o dia inteiro. A interface precisa ser **calma, densa e rápida de ler**:

- **Minimalismo funcional.** Cada elemento tem um trabalho. Se não ajuda a decidir o que fazer, sai.
- **O dia em poucos segundos.** O que é urgente (atrasado, alerta de produção, PR que pede você) vem primeiro e se distingue por cor **e** por posição, texto ou ícone.
- **O cliente é a referência.** Cada área tem a cor que o usuário escolheu; a marca do Morrow não compete com ela.
- **Escuro como expressão principal**, claro com identidade própria (creme), e todas as paletas de terceiros continuam funcionando.
- **Software, não landing page.** Sem gradientes chamativos, vidro, neon, sombras pesadas ou cards dentro de cards sem motivo.

## 2. Identidade

A marca oficial vem do kit `Morrow_Kit_Roxo_Creme`, guardado em [`docs/brand/`](docs/brand/). É a **fonte de verdade**: logo, símbolo, ícones, paleta e guia.

- **Logo:** símbolo em creme, lilás e roxo + o lettering "Morrow" em creme, sobre fundo escuro. Para fundo claro, use a variante com o lettering e a primeira faixa em grafite.
- **Frase:** "Organize hoje. Planeje amanhã."
- **Tipografia de apoio:** Inter.

### Regras do logo

| Faça | Não faça |
| :--- | :--- |
| Use os PNGs de `assets/brand/` (gerados do kit por `npm run icon`). | Redesenhar, redesenhar "parecido", trocar cores ou aplicar efeitos. |
| `logo-dark.png` em fundo escuro, `logo-light.png` em fundo claro (as classes `.brand-dark` e `.brand-light` trocam sozinhas). | Usar os SVGs do kit na interface: são traçados aproximados. |
| Logo completo só na boas-vindas e no Sobre; símbolo na tela vazia. | Repetir o logo em barras, cabeçalhos e cartões. |
| Espaço livre em volta, proporção original. | Esticar, recortar ou usar as peças de marketing como fundo. |

## 3. Paleta

| Nome | Hex | Papel |
| :--- | :--- | :--- |
| Noite | `#0D0C14` | Fundo mais escuro (barra lateral no tema escuro) |
| Creme | `#FAF1E9` | Títulos no escuro; base do tema claro |
| Lilás | `#B190E9` | Destaque no escuro: links, ícone ativo, foco |
| Roxo | `#895EEE` | Cor da marca; base do botão principal |
| Cinza | `#A8A3B5` | Texto secundário no escuro |
| Borda | `#302B3C` | Linhas fortes no escuro |

Cores de status (independentes do tema e da marca): **perigo/atrasado** vermelho, **sucesso** verde, **aviso** âmbar, **informação** azul. Cada uma tem `-text` (para texto), `-solid` (fundo cheio) e `-soft` (fundo leve).

**O roxo é tempero.** Ele aparece no botão principal da tela, no item escolhido, em links e no foco. Chips de calendário, contadores, bordas de cartão e selos são neutros ou da cor do status/cliente.

## 4. Tokens

Tudo em [`styles/tokens.css`](styles/tokens.css), em três camadas:

1. **Fontes locais** (Inter e JetBrains Mono em `assets/fonts/`, sem CDN).
2. **Primitivos** (`--night-*`, `--cream-*`, `--purple-*`, `--red-*`…, escalas de espaço, raio, fonte, tempo). Não use direto em componentes.
3. **Semânticos**, os que os componentes usam:

| Grupo | Tokens |
| :--- | :--- |
| Superfícies | `--bg` (área principal/editor), `--side` (barras laterais), `--panel` (cartões, linhas), `--raised` (diálogos, menus), `--sunken` |
| Texto | `--text-strong` (títulos), `--text`, `--muted`, `--faint` (metadados), `--disabled` |
| Linhas | `--border`, `--border-strong`, `--divider`, `--control-border` (campos, 3:1) |
| Estados | `--hover`, `--pressed`, `--active`/`--selected`, `--selection`, `--focus`, `--ring` |
| Destaque | `--accent` (texto/ícone), `--accent-2` (traços), `--accent-solid` + `--accent-text` (botão principal) |
| Status | `--danger`, `--success`, `--warning`, `--info`, `--overdue` com `-solid` e `-soft`; `--on-solid`, `--on-warning` |
| Código | `--code`, `--code-bg`, `--syn-*` |
| Elevação | `--shadow-1` (seleção), `--shadow-2` (toast, popover), `--shadow-3` (diálogo), `--overlay` |
| Escalas | `--sp-*` (4 px), `--r-*` (raios), `--fs-*` (tamanhos), `--fw-*`, `--ctrl-*` (alturas), `--icon-*`, `--dur-*`, `--ease-*` |

Os temas Morrow claro e escuro saem de `light-dark()`; o modo vem de `data-theme` (ou do Windows). As paletas de terceiros (`src/themes.js`) sobrescrevem só superfícies, texto, destaque e sintaxe. Tabela completa em [`docs/design-system/design-tokens.md`](docs/design-system/design-tokens.md).

## 5. Tipografia

| Uso | Token | Tamanho / peso |
| :--- | :--- | :--- |
| Título de página (Hoje) | `--fs-2xl` | 24 px, 700, `-0.02em` |
| Título de seção, mês do calendário | `--fs-xl` | 18 px, 600 |
| Título de cartão e diálogo | `--fs-lg` | 15 px, 600 |
| Interface | `--fs-md` | 13,5 px, 400–500 |
| Secundário, botão pequeno | `--fs-sm` | 12,5 px |
| Metadados | `--fs-xs` | 11,5 px |
| Rótulo de seção (MAIÚSCULAS) | `--fs-2xs` | 10,5 px, 700, `--tracking-caps` |
| Editor e leitura | `--editor-size` | 16 px, `--lh-prose` 1,7 |
| Código, chaves (PAY-123), atalhos | `--font-mono` | JetBrains Mono |

Números que mudam ou se alinham (horas, contadores, datas) usam `font-variant-numeric: tabular-nums`.

## 6. Espaçamento e forma

- Grade de **4 px** (`--sp-1` = 4, `--sp-2` = 8, `--sp-3` = 12, `--sp-4` = 16…).
- Raios: 4 (selos), 6 (itens de lista, ícones), 8 (botões, campos, linhas), 10–12 (cartões e diálogos). Nada acima de 12, exceto pílulas.
- Alturas de controle: 26 (pequeno), 32 (padrão), 36 (grande, campo de diálogo).
- Barra superior 44 px, barra de status 24 px, barra de áreas 52 px.

## 7. Iconografia

- Ícones em **SVG de traço** (24×24, `stroke-width` 1,8, pontas arredondadas), pelo helper `svg()` em `src/renderer.js`. É a mesma linguagem do Lucide; não adicione biblioteca.
- Tamanhos: 14 (em linha), 16 (padrão), 18 (cabeçalho de diálogo).
- Cor herdada (`currentColor`): `--muted` em repouso, `--text` no hover, `--accent` quando ativo.
- **Sem emoji como ícone** na interface. (O 🔁 continua valendo dentro do Markdown, porque faz parte da sintaxe de repetição.)
- Logos de serviços (Jira, GitHub, Sentry…) ficam como estão, em `assets/integrations/`. Não troque pela marca do Morrow.

## 8. Componentes

Padrões em [`docs/design-system/components.md`](docs/design-system/components.md). O essencial:

- **Botão:** `.btn` (neutro), `.btn.primary` (um por tela ou diálogo), `.btn.small`, `.icon-btn`.
- **Campos:** fundo `--bg`, borda `--control-border`, foco com `--focus` + halo `--active`.
- **Diálogo:** `.dialog` dentro de `#overlay` via `overlay()`; título `h2`, ações à direita em `.actions`.
- **Linha de item:** `.rem` (lembrete, tarefa, issue, PR, alerta). Atrasado/alerta = borda esquerda colorida + texto, não só cor.
- **Selo de status:** `.iss-st` com `.doing`, `.pr-ask`, `.pr-bad`, `.pr-good`, `.al-alert`, `.al-warn`.
- **Rótulo de seção:** `.sec` (MAIÚSCULAS, `--faint`; `.late` em vermelho).
- **Cartão de cliente:** `.day-card` com a cor da área no topo (`--c`).

## 9. Diretrizes de UX

- O urgente primeiro: produção → atrasados → hoje → issues/PRs → tarefas → próximos dias.
- Um botão principal por contexto. O resto é neutro.
- Estados vazios dizem o que fazer ("Nenhuma nota aberta" + botões), sem ilustração grande.
- Erros dizem o que aconteceu e o próximo passo, em `--danger`, perto de onde aconteceu.
- Carregando: `.spin`/`.cs-spin` e texto; nada de esqueleto que pisca.
- Preserve todos os atalhos de teclado (lista no README).
- Nunca mude o formato do Markdown do usuário para resolver aparência (por exemplo, o frontmatter é só decorado no editor).

## 10. Movimento

Curto e funcional: `--dur-1` 90 ms (cor, hover), `--dur-2` 140 ms (pressionar, seleção), `--dur-3` 220 ms (diálogo, toast), `--dur-4` 420 ms (anéis de progresso), curva `--ease-out`. Com `prefers-reduced-motion`, as durações vão a zero. Veja [`docs/design-system/accessibility-and-motion.md`](docs/design-system/accessibility-and-motion.md).

## 11. Antipadrões

- Cor literal (`#e5484d`, `rgba(...)`) num componente. Use o token; se faltar, crie no `tokens.css` e documente.
- Roxo em tudo: chips, bordas, contadores, fundos de cartão.
- Status só por cor (sem texto, ícone ou posição).
- Gradiente, vidro, brilho, sombra grande em elemento comum.
- Logo repetido, redesenhado ou em SVG aproximado.
- Emoji como ícone de interface.
- Fonte ou imagem carregada de CDN.
- Animação acima de ~250 ms em interação comum, ou que ignore `prefers-reduced-motion`.
- Mexer em `appId`, caminhos de dados, associação de arquivos ou atualização para "deixar bonito".

## 12. Checklist para uma tela nova

1. Só tokens semânticos (`--bg`, `--text`, `--accent`, `--danger`…), nada literal.
2. Funciona no Morrow escuro, no Morrow claro e em pelo menos uma paleta de terceiros (Dracula, GitHub Light).
3. Texto ≥ 4,5:1, bordas de campo e ícones ≥ 3:1.
4. Navegável por teclado, com foco visível, `title`/`aria-label` em botões só de ícone.
5. Status com texto ou ícone além da cor.
6. Transições com `--dur-*`; nada que pisque ou fique em loop.
7. Print real da tela nos dois temas antes de dar como pronto.

## 13. Onde está cada coisa

| O quê | Onde |
| :--- | :--- |
| Tokens | `styles/tokens.css` |
| Componentes | `style.css` (sem cores literais) |
| Paletas de terceiros | `src/themes.js` |
| Tema do editor (CodeMirror) | `src/renderer.js` (`highlight`, `theme`) |
| Kit original da marca | `docs/brand/` (logos, ícones, guia, social preview) |
| Assets usados pelo app | `assets/brand/`, `assets/fonts/`, `assets/integrations/` |
| Ícone do app | `build/icon.png` (janela, bandeja, notificação) e `build/icon.ico` (exe, instalador) |
| Gerar assets da marca | `npm run icon` (`scripts/brand-assets.js`) |
| Copiar fontes | `npm run fonts` (`scripts/copy-fonts.mjs`) |
