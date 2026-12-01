# Notas

Bloco de notas de Markdown para Windows. Gratuito, de código aberto, sem conta, sem nuvem e sem assinatura: suas notas são arquivos `.md` comuns numa pasta do seu computador.

*A simple, free and open source Markdown notes app for Windows. Your notes are plain `.md` files in a folder you choose. The interface is in Portuguese (pt-BR).*

![Notas, editor e leitura lado a lado](docs/screenshot.png)

## Baixar

Pegue o instalador mais recente em [**Releases**](https://github.com/lucasfbb/notas-md/releases/latest) (`Notas-Setup-x.y.z.exe`).

O instalador ainda não tem assinatura digital, então o Windows mostra "O Windows protegeu o computador". Clique em **Mais informações → Executar assim mesmo**. Se preferir, compile você mesmo (veja abaixo).

## O que faz

- **Suas notas, seus arquivos.** Escolha qualquer pasta. Tudo é `.md` puro, que abre em qualquer outro editor, Git ou serviço de sincronização (OneDrive, Dropbox, Syncthing).
- **Salva sozinho** enquanto você escreve e mantém o tipo de quebra de linha do arquivo (CRLF ou LF).
- **Três modos:** Editar (Markdown com cor), Lado a lado (com rolagem sincronizada) e Ler.
- **Listas de tarefas clicáveis:** no modo Ler, clique em `- [ ]` para marcar.
- **Ctrl+P** abre uma nota pelo nome (ou cria, se não existir). **Ctrl+Shift+F** busca texto em todas as notas e abre direto na linha.
- **Imagens:** cole (Ctrl+V) ou arraste e elas vão para uma pasta `anexos/` ao lado da nota.
- **Compatível com Obsidian:** links `[[Nota]]`, `[[Nota|apelido]]` e `![[imagem.png]]`. Dá para abrir um cofre do Obsidian direto.
- **Organização:** criar, renomear, duplicar, arrastar entre pastas e mandar para a Lixeira pela barra lateral.
- Blocos de código com cor, tabelas, citações, tema claro, escuro ou igual ao Windows, corretor ortográfico em português.
- Percebe quando outro programa muda a nota e recarrega.
- Abre arquivos `.md` pelo "Abrir com" do Windows.

![Modo leitura no tema escuro](docs/screenshot-escuro.png)

## Atalhos

| Atalho | Ação |
| --- | --- |
| Ctrl+N / Ctrl+Shift+N | Nova nota / nova pasta |
| Ctrl+O | Abrir outra pasta |
| Ctrl+P | Abrir nota pelo nome |
| Ctrl+Shift+F | Buscar em todas as notas |
| Ctrl+E | Alternar entre editar e ler |
| Ctrl+Shift+E | Lado a lado |
| Ctrl+\ | Mostrar ou esconder a barra lateral |
| Ctrl+B, Ctrl+I, Ctrl+K, Ctrl+Shift+X | Negrito, itálico, link, riscado |
| Ctrl+F | Procurar e substituir na nota |
| F2 | Renomear a nota aberta |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom |

## Compilar a partir do código

Precisa de [Node.js](https://nodejs.org/) 20 ou mais novo.

```powershell
git clone https://github.com/lucasfbb/notas-md.git
cd notas-md
npm install
npm start          # roda o app
npm run dist       # gera o instalador em release/
```

## Como o código está organizado

| Arquivo | Papel |
| --- | --- |
| `main.js` | Processo principal do Electron: janela, leitura e escrita de arquivos, busca, observação da pasta. |
| `preload.js` | Ponte entre a janela e o sistema (`contextIsolation` e `sandbox` ligados). |
| `src/renderer.js` | Interface: editor (CodeMirror 6), árvore, leitura (markdown-it + DOMPurify), paletas. Compilado para `dist/` pelo `build.mjs` (esbuild). |
| `index.html`, `style.css` | Estrutura e tema (cores em variáveis CSS, claro e escuro). |
| `scripts/make-icon.js` | Gera `build/icon.png`. |

Teste local sem clicar: `NOTAS_USERDATA=<pasta> NOTAS_SMOKE=<roteiro.json> npx electron .` executa passos `{ "js": "...", "wait": 500, "shot": "print.png" }` na janela e tira prints. Funciona só fora do instalador.

## Contribuir

Issues e pull requests são bem-vindos. Para mudanças grandes, abra uma issue antes para conversar.

## Licença

[MIT](LICENSE)
