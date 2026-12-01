# Marca: logo, ícones e assets

## Fonte de verdade

O kit oficial (`Morrow_Kit_Roxo_Creme`) está em [`docs/brand/`](../brand/):

| Pasta | Conteúdo |
| :--- | :--- |
| `logos/` | Logo original, transparente, para fundo claro, monocromáticos, horizontais, símbolo e SVGs aproximados |
| `icons/` | Ícone do app (1024, 512, 192), `morrow.ico` (16 a 256 px), favicon 32, avatar social |
| `marketing/` | `github_social_preview_1200x630.png` (banner do README e Social Preview do GitHub) |
| raiz | `guia_visual.png`, `guia_de_marca.md`, `brand_tokens.css` |

`docs/` não entra no instalador. As outras peças de divulgação do kit (posts, carrossel, capas) ficam fora do repositório; elas não são interface.

## O que o app usa

Gerado por `npm run icon` (`scripts/brand-assets.js`), que só **reduz** os originais (e recorta o símbolo da variante clara do logo para fundo claro):

| Arquivo | Origem | Onde aparece |
| :--- | :--- | :--- |
| `assets/brand/logo-dark.png` (577×96) | `logo_transparente.png` | Boas-vindas e Sobre, tema escuro |
| `assets/brand/logo-light.png` (577×96) | `logo_para_fundo_claro.png` | Boas-vindas e Sobre, tema claro |
| `assets/brand/symbol-dark.png` (128×73) | `simbolo_transparente.png` | Tela "Nenhuma nota aberta", escuro |
| `assets/brand/symbol-light.png` (128×73) | recorte de `logo_para_fundo_claro.png` | Tela "Nenhuma nota aberta", claro |
| `build/icon.png` (512) | `app_icon_512.png` | Janela, barra de tarefas, bandeja (reduzido a 16–32 px) e notificações |
| `build/icon.ico` | `morrow.ico` | Executável, instalador, desinstalador e atalhos |

Os PNGs foram preferidos aos SVGs porque os SVGs do kit são traçados aproximados, com serrilhado visível.

O ícone na bandeja e em 16/24/32/48 px continua legível: o símbolo é simples (três faixas) e o `.ico` tem cada tamanho desenhado pelo kit.

## Uso

- Logo completo só onde a marca é o assunto (boas-vindas, Sobre, README). Na interface do dia a dia, nada de logo.
- Fundo escuro → `logo-dark`; fundo claro → `logo-light`. As classes `.brand-dark`/`.brand-light` escolhem pelo tema.
- Sem efeitos, sombras, contornos, rotação ou recoloração.

## Social Preview do GitHub (passo manual)

A imagem de compartilhamento do repositório é uma configuração do GitHub e não sai do código:

1. Abra **github.com/lucasfbb/morrow → Settings → General**.
2. Em **Social preview**, clique em **Edit → Upload an image…**.
3. Escolha `docs/brand/marketing/github_social_preview_1200x630.png` (1200×630, menos de 1 MB).
4. Salve. A prévia aparece em links do repositório no Slack, X, LinkedIn etc.

## Atualizar a marca

1. Substitua o arquivo em `docs/brand/` mantendo o nome.
2. Rode `npm run icon`.
3. Confira os prints nos temas claro e escuro e o ícone na bandeja.
