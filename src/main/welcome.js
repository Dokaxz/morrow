'use strict';
// First note of a brand-new notes folder ("Notas/Bem-vindo.md" or "Notes/Welcome.md"), in the app's language.
const { getLang } = require('../core/i18n');

const WELCOME_MD = `# Bem-vindo ao Morrow

*Organização do presente e planejamento do amanhã.*

Tudo aqui é arquivo \`.md\` comum, nesta pasta. Dá para abrir em qualquer outro editor.

## Atalhos

| Atalho | O que faz |
| --- | --- |
| Ctrl+N | Nova nota |
| Ctrl+P | Abrir nota pelo nome |
| Ctrl+Shift+F | Buscar em todas as notas |
| Ctrl+E | Alterna entre editar e ler |
| Ctrl+Shift+E | Editor e leitura lado a lado |
| Ctrl+\\\\ | Mostra ou esconde a barra lateral |
| Ctrl+B / Ctrl+I / Ctrl+K | Negrito, itálico, link |
| F2 | Renomear a nota aberta |

## Coisas que funcionam

- [x] Salva sozinho enquanto você escreve
- [ ] Clique numa caixinha no modo leitura para marcar
- Cole uma imagem (Ctrl+V) e ela vai para a pasta \`anexos\`
- Links do jeito do Obsidian também: [[Bem-vindo]]

## Lembretes

Qualquer tarefa com data vira lembrete, e o app avisa com uma notificação do Windows:

- [ ] Exemplo de lembrete (@2030-01-01 09:00)
- [ ] Exemplo que se repete (@2030-01-01 08:00) 🔁 todo dia

Mais fácil: Ctrl+Shift+L aqui dentro, ou **Ctrl+Alt+L de qualquer programa**. O calendário fica em Ctrl+Shift+C.

\`\`\`js
console.log('bloco de código com cor');
\`\`\`

> Clique com o botão direito na barra lateral para criar, renomear, mover para a Lixeira.
`;

const WELCOME_MD_EN = `# Welcome to Morrow

*Organize today. Plan tomorrow.*

Everything here is a plain \`.md\` file in this folder. You can open it in any other editor.

## Shortcuts

| Shortcut | What it does |
| --- | --- |
| Ctrl+N | New note |
| Ctrl+P | Open a note by name |
| Ctrl+Shift+F | Search all notes |
| Ctrl+E | Switch between editing and reading |
| Ctrl+Shift+E | Editor and preview side by side |
| Ctrl+\\\\ | Show or hide the sidebar |
| Ctrl+B / Ctrl+I / Ctrl+K | Bold, italic, link |
| F2 | Rename the open note |

## Things that work

- [x] Saves on its own while you type
- [ ] Click a checkbox in reading mode to tick it
- Paste an image (Ctrl+V) and it goes to the \`anexos\` folder
- Obsidian-style links too: [[Welcome]]

## Reminders

Any task with a date becomes a reminder, and the app tells you with a Windows notification:

- [ ] Example reminder (@2030-01-01 09:00)
- [ ] Example that repeats (@2030-01-01 08:00) 🔁 every day

Easier: Ctrl+Shift+L in here, or **Ctrl+Alt+L from any program**. The calendar is on Ctrl+Shift+C.

\`\`\`js
console.log('code block with colors');
\`\`\`

> Right-click the sidebar to create, rename or move things to the Recycle Bin.
`;
const welcomeMd = () => (getLang() === 'en' ? WELCOME_MD_EN : WELCOME_MD);

module.exports = { welcomeMd };
