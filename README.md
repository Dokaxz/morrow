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

## Áreas: uma por empresa, uma pessoal

Para quem trabalha para mais de uma empresa (ou separa trabalho e vida pessoal):

- Cada **área** é uma pasta principal com nome e cor, criada pelo **+** da barra à esquerda. Uma pasta que já existe também vira área, pelo botão direito → "Transformar em área".
- Clicar numa área (ou **Alt+1**, **Alt+2**…; **Alt+0** mostra todas) filtra a árvore, a busca, o calendário e a tela Hoje. Cada área lembra a última nota aberta nela.
- Notas, tarefas e lembretes novos vão para a área escolhida. O contador vermelho mostra o que vence hoje ou está atrasado em cada uma.
- A lista de áreas fica em `.notas/areas.json`, dentro da própria pasta de notas, e vai junto se você sincronizar a pasta.

## Hoje

A tela **Hoje** (Ctrl+Shift+H) abre sozinha na primeira vez que você usa o app no dia. Ela mostra, separado por área:

- lembretes atrasados e de hoje, com caixinha para concluir;
- **tarefas abertas sem data** (`- [ ] ...`) espalhadas pelas notas, com um botão para dar uma data a cada uma;
- os próximos dias e as notas que você mexeu recentemente.

**Começar o dia** cria a nota do dia (`Diário/AAAA-MM-DD.md`) já com a lista do dia. Às 08:00, uma notificação de bom dia resume quantas coisas tem em cada área (dá para desligar na engrenagem do calendário).

## Lembretes e calendário

Qualquer tarefa com data, em qualquer nota, vira lembrete, e o app avisa com uma notificação do Windows na hora marcada:

```markdown
- [ ] Ligar pro dentista (@2026-12-02 14:30)
- [ ] Renovar a CNH (@2026-12-07)
- [ ] Tomar remédio (@2026-12-02 08:00) 🔁 todo dia
```

- Sem hora, o aviso sai às 09:00. As repetições aceitas são `todo dia`, `dias úteis`, `toda semana`, `todo mês` e `todo ano`.
- **Ctrl+Alt+L de qualquer programa** abre a caixa de novo lembrete, com atalhos como "Em 15 min" e "Amanhã 09:00". Os lembretes criados por ela vão para `Lembretes.md`.
- Clique na notificação para **Concluir**, **Adiar 10 min**, **Adiar 1 h** ou abrir a nota.
- **Calendário** (Ctrl+Shift+C) mostra o mês, os atrasados, as próximas repetições e a "nota do dia" em `Diário/`.
- Fechar a janela deixa o app no ícone perto do relógio, para continuar avisando. Para iniciar junto com o Windows, use o menu desse ícone ou a engrenagem do calendário.
- Se o PC estava desligado na hora, o aviso sai quando o app abrir, desde que tenha sido nas últimas 24 horas. Os mais antigos ficam marcados como atrasados.
- A sintaxe `(@data hora)` é a mesma do plugin [Reminder](https://github.com/uphy/obsidian-reminder) do Obsidian, então os mesmos lembretes funcionam lá, inclusive no celular.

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
| Ctrl+Shift+H | Hoje |
| Alt+1…9 / Alt+0 | Trocar de área / ver todas |
| Ctrl+Shift+C | Calendário |
| Ctrl+Shift+L | Novo lembrete |
| Ctrl+Alt+L | Novo lembrete, de qualquer programa |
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
| `reminder-core.js` | Lê `(@data hora)` e calcula repetições. Usado pelos dois lados. |
| `reminders.js` | Índice dos lembretes e relógio que dispara as notificações. |
| `src/renderer.js` | Interface: editor (CodeMirror 6), árvore, leitura (markdown-it + DOMPurify), paletas. Compilado para `dist/` pelo `build.mjs` (esbuild). |
| `index.html`, `style.css` | Estrutura e tema (cores em variáveis CSS, claro e escuro). |
| `scripts/make-icon.js` | Gera `build/icon.png`. |

Teste local sem clicar: `NOTAS_USERDATA=<pasta> NOTAS_SMOKE=<roteiro.json> npx electron .` executa passos `{ "js": "...", "wait": 500, "shot": "print.png" }` na janela e tira prints. Funciona só fora do instalador.

## Contribuir

Issues e pull requests são bem-vindos. Para mudanças grandes, abra uma issue antes para conversar.

## Licença

[MIT](LICENSE)
