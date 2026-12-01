# Tokens

Fonte: [`styles/tokens.css`](../../styles/tokens.css). Carregado antes do `style.css` no `index.html`.

## Como o tema é escolhido

- `:root` tem `color-scheme: light dark`; `data-theme="light"` ou `"dark"` fixa um dos dois. Sem `data-theme` (tema "Morrow", que segue o Windows), vale a preferência do sistema.
- Cada token semântico do Morrow é `light-dark(valor-claro, valor-escuro)`.
- As paletas de terceiros (`src/themes.js`) definem `data-theme` pelo tipo (claro/escuro) e sobrescrevem, por estilo inline, superfícies, texto, linhas, destaque, estados e sintaxe (`themeVars()`). **Status, escalas, tipografia e movimento continuam vindo daqui**, então vermelho de atrasado é vermelho em qualquer tema.
- A janela abre com o fundo do tema (`main.js`, `backgroundColor`): `#13111B` no escuro, `#FBF7F2` no claro.

## Primitivos

### Marca (kit)

| Token | Valor |
| :--- | :--- |
| `--morrow-bg` | `#0D0C14` |
| `--morrow-cream` | `#FAF1E9` |
| `--morrow-lilac` | `#B190E9` |
| `--morrow-purple` | `#895EEE` |
| `--morrow-muted` | `#A8A3B5` |
| `--morrow-border` | `#302B3C` |

### Escalas de cor

| Família | Valores |
| :--- | :--- |
| Noite | 1000 `#09080E` · 950 `#0D0C14` · 900 `#13111B` · 850 `#1A1724` · 800 `#1F1C2B` · 750 `#252131` · 700 `#2A2636` · 650 `#302B3C` · 600 `#3A3449` · 500 `#5A536B` · 400 `#6E687C` · 300 `#8A849A` · 200 `#A8A3B5` · 100 `#CFCAD8` |
| Creme | 0 `#FFFFFF` · 25 `#FFFDFA` · 50 `#FBF7F2` · 100 `#FAF1E9` · 150 `#F3ECE3` · 200 `#EEE6DD` · 300 `#E6DDD2` · 400 `#D3C7B9` · 500 `#988C80` |
| Tinta | 900 `#1B1824` · 700 `#3D3849` · 600 `#5C5669` · 500 `#6E687C` |
| Roxo | 50 `#F4EFFD` · 100 `#EAE1FB` · 300 `#CDB8F4` · 400 `#B190E9` · 500 `#895EEE` · 600 `#7550E0` · 700 `#6A3FD4` · 800 `#5530B0` |
| Vermelho | 400 `#FF6B70` · 500 `#E5484D` · 600 `#CE2C31` · 700 `#C62A30` |
| Verde | 400 `#4CC38A` · 500 `#30A46C` · 700 `#1C7A4C` |
| Âmbar | 400 `#F1B53D` · 500 `#E5A33A` · 700 `#9A5B00` |
| Azul | 400 `#6CB4FF` · 500 `#0090FF` · 700 `#0B6BC4` |
| Terceiros | `--brand-openai` `#10A37F` (só o fundo do logo do ChatGPT) · `--logo-plate` `#FFFFFF` (atrás de logos de clientes e serviços) |

## Semânticos

| Token | Claro | Escuro | Uso |
| :--- | :--- | :--- | :--- |
| `--bg` | creme-50 | noite-900 | Área principal, editor, campos |
| `--side` | creme-150 | noite-950 | Barra lateral, barra de áreas, cartão de cliente |
| `--panel` | branco | noite-850 | Linhas e cartões |
| `--raised` | branco | noite-800 | Diálogos, paleta, toast |
| `--sunken` | creme-150 | noite-1000 | Trilhos, áreas rebaixadas |
| `--text-strong` | tinta-900 | creme (marca) | Títulos, item escolhido |
| `--text` | tinta-900 | creme-200 | Texto |
| `--muted` | tinta-600 | cinza (marca) | Texto secundário |
| `--faint` | tinta-500 | noite-300 | Metadados, rótulos |
| `--disabled` | creme-500 | noite-500 | Desabilitado (sem requisito de contraste) |
| `--border` | creme-300 | noite-700 | Bordas de cartão |
| `--border-strong` | creme-400 | noite-600 | Botões, chips |
| `--divider` | creme-300 | noite-750 | Separadores de região |
| `--control-border` | `#998B7C` | noite-400 | Campos (≥ 3:1) |
| `--hover` / `--pressed` | tinta 5% / 9% | creme 5,5% / 9% | Fundo ao passar o mouse / pressionar |
| `--active`, `--selected` | roxo-700 10% | roxo-500 18% | Item escolhido, fundo de destaque leve |
| `--selection` | roxo-700 20% | roxo-500 34% | Seleção de texto |
| `--accent` | roxo-700 | lilás | Link, ícone ativo, chave de issue |
| `--accent-2` | roxo-500 | lilás | Traços: citação, célula escolhida, redimensionar |
| `--accent-solid` | roxo-700 | roxo-600 | Botão principal, dia de hoje |
| `--accent-solid-hover` | roxo-800 | roxo-500 | Hover do botão principal |
| `--accent-text` | branco | branco | Texto sobre `--accent-solid` |
| `--focus` | roxo-700 | lilás | Contorno de foco |
| `--danger` / `-solid` / `-soft` | vermelho-700 / 600 / 10% | vermelho-400 / 600 / 16% | Erro, atrasado, alerta |
| `--success` / `-solid` / `-soft` | verde-700 / 500 / 11% | verde-400 / 500 / 17% | Conectado, aprovado |
| `--warning` / `-solid` / `-soft` | âmbar-700 / 500 / 14% | âmbar-400 / 500 / 17% | Aviso, não salvo |
| `--info` / `-solid` / `-soft` | azul-700 / 500 / 10% | azul-400 / 500 / 17% | Em andamento |
| `--overdue`, `--overdue-soft` | = danger | = danger | Atrasado |
| `--on-solid` / `--on-warning` | branco / tinta-900 | iguais | Texto sobre fundo de status |
| `--highlight` | amarelo 38% | amarelo 28% | `==marca==`, resultado de busca |
| `--code`, `--code-bg`, `--syn-*` | ver arquivo | ver arquivo | Código inline, blocos e sintaxe |
| `--shadow-1/2/3`, `--overlay` | sombras leves | sombras mais escuras | Elevação e fundo do diálogo |
| `--scrollbar`, `--scrollbar-hover` | tinta 20/34% | creme 16/28% | Barra de rolagem (aparece no hover) |
| `--ring` | | | `0 0 0 2px var(--bg), 0 0 0 4px var(--focus)` |

Aliases antigos (`--ui`, `--prose`, `--mono`, `--shadow`) continuam valendo e apontam para os novos.

## Escalas

| Grupo | Tokens |
| :--- | :--- |
| Espaço | `--sp-0` 2 · `--sp-1` 4 · `--sp-1h` 6 · `--sp-2` 8 · `--sp-3` 12 · `--sp-4` 16 · `--sp-5` 20 · `--sp-6` 24 · `--sp-8` 32 |
| Raio | `--r-xs` 4 · `--r-sm` 6 · `--r-md` 8 · `--r-lg` 10 · `--r-xl` 12 · `--r-pill` 999 |
| Fonte | `--fs-2xs` 10,5 · `--fs-xs` 11,5 · `--fs-sm` 12,5 · `--fs-md` 13,5 · `--fs-lg` 15 · `--fs-xl` 18 · `--fs-2xl` 24 |
| Peso | `--fw-regular` 400 · `--fw-medium` 500 · `--fw-semibold` 600 · `--fw-bold` 700 |
| Altura de linha | `--lh-tight` 1,25 · `--lh-ui` 1,4 · `--lh-prose` 1,7 |
| Controles | `--ctrl-xs` 22 · `--ctrl-sm` 26 · `--ctrl-md` 32 · `--ctrl-lg` 36 |
| Ícones | `--icon-sm` 14 · `--icon-md` 16 · `--icon-lg` 18 |
| Dimensões | `--rail-w` 52 · `--toolbar-h` 44 · `--statusbar-h` 24 · `--side-w` 260 (o usuário ajusta) · `--content-w` 760 · `--editor-size` 16 |
| Tempo | `--dur-1` 90 ms · `--dur-2` 140 ms · `--dur-3` 220 ms · `--dur-4` 420 ms · `--ease-out` · `--ease-in-out` |
| Camadas | `--z-rail` 3 · `--z-welcome` 20 · `--z-overlay` 30 · `--z-toast` 40 |

## Cores dos clientes

As cores de área (`AREA_COLORS` em `src/renderer.js`) são do usuário e ficam salvas em `.morrow/areas.json`. Elas não são tokens e não mudam com o tema. Use-as só como identificação: barra no topo do cartão, ponto, botão da área, borda do chip no calendário.
