# Acessibilidade e movimento

Meta: **WCAG 2.2 AA**.

## Contraste medido (texto sobre superfície)

Razões calculadas com a fórmula da WCAG. Mínimo: 4,5 para texto comum, 3 para bordas de campo e ícones.

### Morrow escuro

| Texto | `--bg` | `--side` | `--panel` | `--raised` |
| :--- | ---: | ---: | ---: | ---: |
| `--text` | 15,1 | 15,7 | 14,3 | 13,5 |
| `--muted` | 7,6 | 7,9 | 7,2 | 6,8 |
| `--faint` | 5,2 | 5,4 | 4,9 | 4,6 |
| `--accent` | 7,2 | 7,4 | 6,7 | 6,4 |
| `--danger` | 6,8 | 7,0 | 6,4 | 6,0 |
| `--success` | 8,4 | 8,8 | 8,0 | 7,5 |
| `--warning` | 10,2 | 10,6 | 9,6 | 9,1 |
| `--info` | 8,6 | 8,9 | 8,1 | 7,6 |

### Morrow claro

| Texto | `--bg` | `--side` | `--panel` | `--raised` |
| :--- | ---: | ---: | ---: | ---: |
| `--text` | 16,4 | 14,9 | 17,5 | 17,5 |
| `--muted` | 6,6 | 6,0 | 7,0 | 7,0 |
| `--faint` | 5,0 | 4,6 | 5,3 | 5,3 |
| `--accent` | 6,0 | 5,5 | 6,4 | 6,4 |
| `--danger` | 5,2 | 4,7 | 5,6 | 5,6 |
| `--success` | 5,0 | 4,6 | 5,3 | 5,3 |
| `--warning` | 5,1 | 4,6 | 5,4 | 5,4 |
| `--info` | 5,0 | 4,6 | 5,4 | 5,4 |

### Outros pares

| Par | Escuro | Claro |
| :--- | ---: | ---: |
| Texto do botão principal (`--accent-text` sobre `--accent-solid`) | 5,3 | 6,4 |
| Contador vermelho (branco sobre `--danger-solid`) | 5,2 | 5,2 |
| Contador de aviso (`--on-warning` sobre `--warning-solid`) | 8,0 | 8,0 |
| Borda de campo (`--control-border` sobre `--panel`) | 3,3 | 3,3 |
| Contorno de foco (`--focus` sobre `--bg`) | 7,2 | 6,0 |

Não coloque texto sobre `--success-solid` ou `--info-solid` (3,2:1): use as versões `-soft` com texto `--success`/`--info`.

As paletas de terceiros seguem as cores oficiais de cada projeto; o contraste delas é o que os autores definiram.

## Foco e teclado

- `:focus-visible` com contorno de 2 px em `--focus` em botões, links, cartões de tema e checkboxes. Campos usam borda `--focus` + halo.
- Ações que aparecem no hover (editar, apagar numa `.rem`) também aparecem com `:focus-within`.
- Diálogos devolvem o foco ao fechar (`overlay()`); Esc fecha.
- Todos os atalhos existentes continuam (tabela no README). Mudança visual não remove atalho.
- Botões só de ícone: `title` sempre; `aria-label` quando o `title` não basta (por exemplo, checkbox de tarefa: "Concluir: nome da tarefa").

## Não depender só de cor

- Atrasado: cor + borda esquerda + data em destaque + seção "ATRASADOS".
- Status de issue/PR/alerta: sempre com texto no selo.
- Conectado: ponto verde + texto "conectada".
- Dia de hoje no calendário: círculo cheio no número, não só cor do texto.

## Texto pequeno e escala

- Menor texto: 10,5 px, só em rótulos em maiúsculas (peso 700) e contadores.
- O app respeita o zoom (Ctrl+= / Ctrl+-) e a escala do Windows; os tamanhos estão em px de CSS, que o Electron multiplica pela escala.
- A largura mínima da janela é 560 px; abaixo de 960 px o calendário empilha a lista do dia embaixo do mês.

## Movimento

| Token | Duração | Uso |
| :--- | :--- | :--- |
| `--dur-1` | 90 ms | Cor e fundo no hover |
| `--dur-2` | 140 ms | Pressionar (`scale(.94–.985)`), seleção, chevron da árvore |
| `--dur-3` | 220 ms | Diálogo (`pop-in`), toast, boas-vindas (`rise-in`), check da tarefa (`check-pop`) |
| `--dur-4` | 420 ms | Anel de uso do plano |

Curva: `--ease-out` (`cubic-bezier(.2, .8, .2, 1)`).

Regras:

- Só `opacity` e `transform` em animação; nada de animar `width`/`height`/`top`.
- Nada em loop, exceto indicadores de carregamento enquanto carregam.
- Com `prefers-reduced-motion: reduce`, os tokens de duração vão a 0 e uma regra global zera animações e transições restantes (os indicadores de carregamento ficam parados).
