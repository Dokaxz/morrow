# Componentes

Todos em [`style.css`](../../style.css), montados em `src/renderer.js` (HTML em template strings). Não há framework de componentes: o padrão é **uma classe por papel**, com modificadores.

## Botões

| Classe | Quando |
| :--- | :--- |
| `.btn` | Ação comum. Fundo `--panel`, borda `--border-strong`, altura 32. |
| `.btn.primary` | A ação principal do contexto. **Uma por tela ou diálogo.** `--accent-solid`. |
| `.btn.small` | Ações em cabeçalho de cartão e calendário. Altura 26. |
| `.btn[disabled]` | Opacidade .55, sem cursor. |
| `.icon-btn` | Só ícone, 28×28. Sempre com `title` (e `aria-label` quando o `title` não descreve). |
| `.chip-btn` | Escolha rápida (Em 15 min, Amanhã 09:00). `.on` para o escolhido. |
| `.linkish` | Ação secundária em texto (Desconectar, Gerenciar uso). |

Atalhos dentro de botão usam `<kbd>` (fonte mono, borda inferior de 2 px).

## Campos

- Texto, data, hora e `select` em diálogos: fundo `--bg`, borda `--control-border`, raio `--r-md`, foco com borda `--focus` e halo `0 0 0 3px var(--active)`.
- `.fields` organiza rótulo + campo em grade; o rótulo (`label`) é `--fs-xs`, peso 500, `--muted`.
- Checkbox e rádio usam `accent-color: var(--accent-solid)` e foco visível. As regras de tamanho de campo de `.dialog input` **excluem** checkbox e rádio.
- Busca da paleta (`.palette input`) não tem borda: o próprio diálogo é o campo.

## Diálogos

```js
const box = document.createElement('div');
box.className = 'dialog meu-dialogo';
box.innerHTML = `<h2>Título</h2> ... <div class="actions"><button class="btn" data-act="close">Cancelar</button><button class="btn primary">Salvar</button></div>`;
const close = overlay(box, onClose);
```

- `overlay()` coloca o diálogo em `#overlay`, fecha no clique fora (mousedown) e devolve o foco.
- Fundo `--raised`, borda `--border`, raio 12, `--shadow-3`. Entra com `pop-in` (220 ms).
- Cabeçalho `h2` (15 px, 600). Ícone no título usa `--accent`.
- Texto de apoio: `.g-lead`. Observação: `.g-note`/`.g-foot` (`--faint`). Erro: `.g-error` (`--danger`).
- Ações: `.actions`, alinhadas à direita; texto legal ou dica à esquerda em `.src-legal`.

## Listas e linhas

`.rem` é a linha padrão de item com ação: lembrete, tarefa, issue, PR, alerta.

| Modificador | Efeito |
| :--- | :--- |
| `.done` | Título riscado, opacidade menor |
| `.late` | Borda esquerda `--overdue` + metadado em `--overdue` (cor **e** forma) |
| `.issue`, `.pr`, `.alert` | Logo do serviço à esquerda (`.iss-logo`) |
| `.alert.lv-alert` / `.lv-warn` | Borda esquerda vermelha / âmbar |

Partes: `.rem-title` (500), `.rem-meta` (`--fs-xs`, `--faint`, números tabulares), ações `.icon-btn` que aparecem no hover **e** no foco do teclado (`:focus-within`).

Na árvore de arquivos, `.row` (28 px); `.active` usa `--active` e ícone `--accent`.

## Selos (status)

`.iss-st` + um modificador. Sempre com texto (nunca só um ponto colorido):

| Modificador | Cor | Exemplo |
| :--- | :--- | :--- |
| (nenhum) | neutro (`--hover`, `--muted`) | To Do, A fazer |
| `.doing` | info | Em andamento, Code Review |
| `.pr-ask` | destaque | pede o seu review |
| `.pr-bad` | perigo | CI falhou, pediram mudanças |
| `.pr-good` | sucesso | aprovado |
| `.al-alert`, `.al-error` | perigo | em alerta, incidente SEV-2 |
| `.al-warn` | aviso | aviso |

Contadores: `.cnt.hot` e `.cs-count.hot` (perigo cheio, texto branco), `.cnt.warn` e `.cs-warn` (âmbar, texto escuro).

## Cartões

- `.day-card`: cartão de cliente na tela Hoje. Fundo `--side`, borda `--border`, **barra de 3 px no topo com a cor do cliente** (`--c`). Linhas `.rem` dentro dele ficam em `--panel`.
- `.src-card`, `.conn`: conexões de integrações (conta, área, filtro).
- `.meter`: medidor de uso do plano (anel `.ring`/`.u-ring` com `ok`/`warn`/`bad`).
- Evite cartão dentro de cartão além desses dois níveis.

## Seções

`.sec` é o rótulo de grupo (PRODUÇÃO, ATRASADOS, HOJE…): 10,5 px, 700, maiúsculas, `--faint`. `.sec.late` em `--overdue`. `.nav-sec` é o mesmo padrão na barra lateral.

## Calendário

- `.cell` (dia), `.today .num` (círculo `--accent-solid`), `.sel` (contorno `--accent-2`), `.out` (outro mês, opacidade .5), `.weekend`.
- `.chip`: compromisso. Fundo neutro, **borda esquerda na cor do cliente**, hora em negrito `--text-strong`. `.late` com fundo `--overdue-soft`; `.virtual` (repetição futura) tracejado; `.done` riscado.

## Estados

| Estado | Padrão |
| :--- | :--- |
| Vazio | Frase curta + ação (`#empty`, `.none`). Na tela sem nota aberta, o símbolo da marca (`.brand-mark`). |
| Carregando | `.spin` (diálogos) ou `.cs-spin` (barra lateral) + texto ("Conectando…"). |
| Erro | `.g-error` perto da ação, com o que fazer. Status do arquivo: `#status.error`. |
| Não salvo | `#status.dirty` (âmbar). |
| Toast | `toast('texto')`: fundo `--raised`, borda, `--shadow-2`; some sozinho. |
| Atualização | `.update-pill` no rodapé; `.ready` vira botão principal. |

## Marca na interface

- `.brand-logo` (boas-vindas, Sobre) e `.brand-mark` (tela vazia), sempre em par `.brand-dark` + `.brand-light`:

```html
<img class="brand-logo brand-dark" src="assets/brand/logo-dark.png" alt="Morrow">
<img class="brand-logo brand-light" src="assets/brand/logo-light.png" alt="Morrow">
```

## Editor (CodeMirror)

Em `src/renderer.js`: `highlight` (títulos em `--text-strong`, links `--accent`, código `--code`) e `theme` (cursor e seleção, busca com `--highlight`, campos da busca iguais aos do app). Decorações:

- `.cm-codeline`: blocos de código com fundo `--code-bg` e fonte mono.
- `.cm-frontmatter`: o YAML entre `---` no topo da nota vira um bloco discreto em mono. **Só aparência**; o arquivo não muda.
- `.cm-reminder`: `(@2026-12-05 10:00)` em destaque leve.
