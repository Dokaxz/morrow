# Morrow changelog

Each version has **New** (what was added) and **Fixes** (bugs fixed), in English, followed by the
same in Portuguese: **Novidades** and **Correções**. Keep the Portuguese part last: the update
dialog shows the part in the app's language, and apps up to 0.14 show everything from the first
Portuguese heading on. The notes of each GitHub release come from here. Entries up to 0.14.1 are
only in Portuguese.

## 0.26.0 · December 7, 2026

### New
- **The whole meeting transcript in the note.** Meetings from Granola now come with a "Transcrição" section after the summary: one paragraph per turn, with the time and who spoke. Long meetings come in full.
  - Only paid Granola plans hand the transcript to apps. On the free plan the note still comes with the summary and your notes, and the Granola card in Connections says so. If you change plans, the transcript starts coming in on its own, also into recent notes you haven't edited.
  - A transcript still being processed comes in on a later sync. A note you edited is never rewritten.

### Novidades
- **A transcrição inteira da reunião na nota.** As reuniões do Granola agora vêm com uma seção "Transcrição" depois do resumo: um parágrafo por fala, com a hora e quem falou. Reuniões longas vêm inteiras.
  - Só os planos pagos do Granola entregam a transcrição para outros apps. No plano gratuito a nota continua vindo com o resumo e as suas anotações, e o cartão do Granola em Conexões avisa. Se você mudar de plano, a transcrição passa a entrar sozinha, também nas notas recentes que você não editou.
  - Transcrição ainda em processamento entra numa sincronização seguinte. Nota que você editou nunca é reescrita.

## 0.25.2 · December 7, 2026

### New
- **Reorder your areas by dragging.** In the left bar, drag a client, project or channel up or down: the others slide out of the way and it drops into place. The new order is kept, and Alt+1, Alt+2… follow it. Right-clicking an area also offers Move up and Move down.

### Novidades
- **Reordene as áreas arrastando.** Na barra da esquerda, arraste um cliente, projeto ou canal para cima ou para baixo: as outras abrem espaço e ela entra no lugar. A ordem nova fica salva, e Alt+1, Alt+2… acompanham. O botão direito numa área também tem Mover para cima e Mover para baixo.

## 0.25.1 · December 7, 2026

### New
- **A tidier sidebar.**
  - **Connections folds away**: click the "Connections" title to hide Meetings, Issues and PRs, Production and Claude; click again to show them. Morrow remembers it. Folded, the title still shows a "!" when a connection needs attention and, in red, how many items need you.
  - **Skills factory** and **Agent sessions** now sit in the top group, under Office.

### Novidades
- **Barra lateral mais enxuta.**
  - **Conexões recolhe**: clique no título "Conexões" para esconder Reuniões, Issues e PRs, Produção e Claude; clique de novo para mostrar. O Morrow lembra da escolha. Recolhido, o título continua mostrando um "!" quando uma conexão precisa de atenção e, em vermelho, quantos itens pedem você.
  - **Fábrica de skills** e **Sessões dos agentes** agora ficam no grupo de cima, abaixo do Escritório.

## 0.25.0 · December 7, 2026

### New
- **Easier writing in notes.**
  - **The "/" menu**: type `/` at the start of a line or after a space and pick what to insert: **Checklist** (`- [ ]`), Heading 1/2/3, List, Numbered list, Quote, Code block, Table, Divider, Bold, Italic, Strikethrough, Code, Link, Link to a note, Reminder and Today's date. What you type after the `/` filters it (`/check`, `/tab`, `/todo`…); Enter inserts, Esc closes. Inside code and the frontmatter, `/` is just text.
  - **`[[` lists your notes**: pick one and it becomes `[[Note name]]`.
  - **A bar over the selection**: select text to get bold, italic, strikethrough, code, link, heading (each click goes one level deeper), checklist, list and quote. Checklist, list and quote apply to every selected line; clicking again takes them off. Ctrl+B, Ctrl+I, Ctrl+Shift+X, Ctrl+` and Ctrl+K still work.
- **Jira stories with their subtasks on Today.**
  - Each Jira issue shows its type (Story, Bug, Task, Epic, Subtask) in color.
  - Your subtasks show under their story or task, with a bar of how many of its subtasks are done (e.g. 3/5).
  - If the story isn't yours, it still shows above your subtask, with its title, status, progress and "not assigned to you"; its key opens it in Jira.

### Novidades
- **Escrever nas notas ficou mais fácil.**
  - **Menu "/"**: digite `/` no começo da linha ou depois de um espaço e escolha o que inserir: **Checklist** (`- [ ]`), Título 1/2/3, Lista, Lista numerada, Citação, Bloco de código, Tabela, Divisória, Negrito, Itálico, Riscado, Código, Link, Link para nota, Lembrete e Data de hoje. O que você digita depois da `/` filtra (`/check`, `/tab`, `/tarefa`…); Enter insere, Esc fecha. Dentro de código e do frontmatter, a `/` é só texto.
  - **`[[` lista as suas notas**: escolha uma e ela vira `[[Nome da nota]]`.
  - **Barra na seleção**: selecione um texto para ter negrito, itálico, riscado, código, link, título (cada clique desce um nível), checklist, lista e citação. Checklist, lista e citação valem para todas as linhas selecionadas; clicar de novo tira. Ctrl+B, Ctrl+I, Ctrl+Shift+X, Ctrl+` e Ctrl+K continuam valendo.
- **Stories do Jira com as subtasks no Hoje.**
  - Cada issue do Jira mostra o tipo (Story, Bug, Task, Epic, Subtarefa) em cor.
  - As suas subtasks aparecem embaixo da story ou task mãe, com uma barra de quantas subtasks dela estão feitas (por exemplo, 3/5).
  - Se a story não está com você, ela aparece mesmo assim acima da sua subtask, com título, status, progresso e "não está com você"; a chave abre no Jira.

## 0.24.1 · December 7, 2026

### Fixes
- **Granola: a meeting synced while it was still recording no longer gets stuck.** While a meeting records, Granola puts "No summary yet" where the summary goes. Morrow took that as the summary, made a "New note" in "Reuniões a classificar", and never read that meeting again, so the title, summary and folder you set afterwards never came. Now:
  - A meeting comes in only once its summary is ready.
  - A meeting that changes in Granola (summary, title or folder) is read again. If you haven't touched the note, Morrow rewrites it with the new content and name. If it is still in "Reuniões a classificar" and now has a Granola folder, it moves to that area.
  - A note you edited is never overwritten, and a note you deleted doesn't come back.
  - Notes left stuck with "No summary yet" are repaired on the first sync after updating.

### Correções
- **Granola: reunião sincronizada no meio da gravação não fica mais presa.** Enquanto a reunião grava, o Granola põe "No summary yet" no lugar do resumo. O Morrow tomava isso como resumo, criava uma "New note" em "Reuniões a classificar" e nunca mais lia aquela reunião, então o título, o resumo e a pasta que você escolhia depois não chegavam. Agora:
  - A reunião só entra quando o resumo fica pronto.
  - Reunião que muda no Granola (resumo, título ou pasta) é lida de novo. Se você não mexeu na nota, o Morrow reescreve com o conteúdo e o nome novos. Se ela ainda está em "Reuniões a classificar" e ganhou pasta no Granola, vai para aquela área.
  - Nota que você editou nunca é sobrescrita, e nota que você apagou não volta.
  - Notas que ficaram presas com "No summary yet" são consertadas na primeira sincronização depois de atualizar.

## 0.24.0 · December 6, 2026

### New
- **YouTube on content areas.** In Edit area, a Content area on YouTube takes the **YouTube channel** (`@handle` or the link). Morrow reads the channel's public feed, with no sign-in or key, and keeps it for 30 minutes; ⟳ reads it now.
  - On the **Board**, a piece that matches a video shows its views. It matches by the video link in the piece or, without one, by a similar title.
  - A piece that is already on YouTube but not in Published gets **Mark published**: it moves to Published with the video's date and link (`video:` in the note).
  - Channel videos with no piece show in Published; a click opens them on YouTube.
  - **Today** shows the channel's latest video, with its date and views.
- The feed brings only the latest 15 videos, so older pieces show no views. Likes and comments aren't in it.

### Novidades
- **YouTube nas áreas de conteúdo.** Em Editar área, uma área de Conteúdo no YouTube aceita o **Canal do YouTube** (`@handle` ou o link). O Morrow lê o feed público do canal, sem login e sem chave, e guarda por 30 minutos; o ⟳ lê na hora.
  - No **Quadro**, a peça que bate com um vídeo mostra as visualizações. Ela bate pelo link do vídeo na peça ou, sem link, pelo título parecido.
  - A peça que já saiu no YouTube mas não está em Publicado ganha **Marcar publicado**: vai para Publicado com a data e o link do vídeo (`vídeo:` na nota).
  - Vídeos do canal sem peça aparecem em Publicado; o clique abre no YouTube.
  - A tela **Hoje** mostra o último vídeo do canal, com a data e as visualizações.
- O feed traz só os últimos 15 vídeos, então peças mais antigas ficam sem visualizações. Curtidas e comentários não vêm nele.

## 0.23.0 · December 6, 2026

### New
- **Move GitHub issues from the project board.** Each GitHub account in Issues and PRs has a new option, **Move issues on the board**, off until you turn it on. With it, the issues on the project board can be dragged (or moved with ← →), and Morrow changes them on GitHub with that account:
  - **Done** closes the issue; taking it out of Done reopens it.
  - **Doing** adds the repository's in-progress label, or creates "in progress" if it has none; **To do** removes it.
  - An issue with an open PR stays in Doing, and Morrow tells you why. If GitHub refuses (for example, your account can't write to the repository), the card goes back and the reason shows up.
- With the option off, the board says "read-only", with a link to turn it on.

### Novidades
- **Mover issues do GitHub pelo quadro de projeto.** Cada conta do GitHub em Issues e PRs tem uma opção nova, **Mover issues no quadro**, desligada até você ligar. Com ela, as issues do quadro de projeto se arrastam (ou andam com ← →), e o Morrow muda elas no GitHub com aquela conta:
  - **Feito** fecha a issue; tirar de Feito reabre.
  - **Fazendo** põe a etiqueta de andamento do repositório, ou cria "in progress" se ele não tiver; **A fazer** tira essa etiqueta.
  - Issue com PR aberto continua em Fazendo, e o Morrow avisa o porquê. Se o GitHub recusar (por exemplo, a sua conta não pode escrever no repositório), o cartão volta e aparece o motivo.
- Com a opção desligada, o quadro mostra "só leitura", com o atalho para ligar.

## 0.22.0 · December 6, 2026

### New
- **Project board**: Project areas now have the **Board** too, with **To do**, **Doing** and **Done**. The cards are the checkboxes in the area's notes. Drag a card, or use Tab and ← →, and Morrow rewrites its checkbox in the note; Enter or a click opens the note on that line. **+** on a column (or **+ Task**) adds the task to the area's `Tasks` note. Done shows the latest 8, with **+ N done** for the rest.
- **`- [/]` marks a task as in progress.** It shows half filled in the note, as "doing" on Today, and in the Doing column of the board. Clicking it marks it done.
- **GitHub issues on the project board**: in Edit area, a Project area takes **GitHub repositories** (`owner/name` or the link, several separated by commas). Their issues come in read-only: closed ones in Done, the ones with an open PR or an in-progress label in Doing, the rest in To do. A click opens the issue on GitHub; it changes column when it changes on GitHub. ⟳ syncs it now.
- **Issues assigned to you** on GitHub now show on Today and in Issues and PRs, next to your PRs.

### Novidades
- **Quadro de projeto**: as áreas de Projeto também ganham o **Quadro**, com **A fazer**, **Fazendo** e **Feito**. Os cartões são as caixinhas das notas da área. Arraste o cartão, ou use Tab e ← →, e o Morrow reescreve a caixinha na nota; Enter ou o clique abre a nota naquela linha. O **+** de uma coluna (ou **+ Tarefa**) anota a tarefa na nota `Tarefas` da área. Feito mostra as 8 mais recentes, com **+ N feitas** para o resto.
- **`- [/]` marca a tarefa como em andamento.** Ela aparece meio preenchida na nota, como "fazendo" na tela Hoje e na coluna Fazendo do quadro. Clicar nela marca como feita.
- **Issues do GitHub no quadro do projeto**: em Editar área, uma área de Projeto aceita **Repositórios do GitHub** (`dono/nome` ou o link, vários separados por vírgula). As issues deles entram só para leitura: fechadas em Feito, com PR aberto ou etiqueta de andamento em Fazendo, o resto em A fazer. O clique abre a issue no GitHub; ela muda de coluna quando muda lá. O ⟳ sincroniza na hora.
- **Issues atribuídas a você** no GitHub agora aparecem na tela Hoje e em Issues e PRs, junto dos seus PRs.

## 0.21.0 · December 6, 2026

### New
- **Sync one block or one account.** On Today, the Production, Issues and Pull requests blocks of each area show when they last synced ("Synced today at 20:33") and have their own ⟳, which syncs only those accounts. In the Issues and PRs and Production windows, each account has its own ⟳ and sync time; the button at the bottom is now **Sync all**. When you come back to the Morrow window and the last sync is more than 3 minutes old, it syncs on its own.
- **Area types**: when you create or edit an area (area menu › Edit name, type, color and image…) you pick **Company**, **Content**, **Project** or **Personal**. Existing areas stay as Company, with no change.
  - **Content** is a channel or profile, with its platform (YouTube, Instagram, TikTok, LinkedIn, blog, podcast) shown as a badge on the area's icon.
  - **Project** has a goal and a deadline; its card on Today shows them with the days left.
- **Content pieces**: in a Content area, **+** creates a piece (video, short, reels, carousel, post, story, article, episode) as a note in the area's `Content` folder, with a ready outline for that format. The note keeps its stage (idea, script, recording, editing, scheduled, published), format and publish date at the top. Today shows the area's pieces in **Publish**, **In production** and **Ideas**, with the stage in a selector; the Calendar shows each publication on its day.
- **Production board** (**Board** in the sidebar, below Calendar, when you have a Content area): one column per stage. Drag a card to change its stage, or use Tab and ← → (Enter opens the note); **+** on a column creates a piece already in that stage.

### Novidades
- **Sincronizar um bloco ou uma conta só.** Na tela Hoje, os blocos Produção, Issues e Pull requests de cada área mostram quando sincronizaram ("Sincronizado hoje às 20:33") e têm o próprio ⟳, que sincroniza só aquelas contas. Nas janelas de Issues e PRs e de Produção, cada conta tem o seu ⟳ e a hora; o botão de baixo virou **Sincronizar tudo**. Quando você volta para a janela do Morrow e a última busca tem mais de 3 minutos, ele sincroniza sozinho.
- **Tipos de área**: ao criar ou editar uma área (menu da área › Editar nome, tipo, cor e imagem…), você escolhe **Empresa**, **Conteúdo**, **Projeto** ou **Pessoal**. As áreas que já existem continuam como Empresa, sem mudar nada.
  - **Conteúdo** é um canal ou perfil, com a plataforma (YouTube, Instagram, TikTok, LinkedIn, blog, podcast) num selo no ícone da área.
  - **Projeto** tem objetivo e prazo; o cartão dele na tela Hoje mostra os dois e quantos dias faltam.
- **Peças de conteúdo**: numa área de Conteúdo, o **+** cria uma peça (vídeo, short, reels, carrossel, post, story, artigo, episódio) como uma nota na pasta `Conteúdo` da área, com um roteiro pronto para o formato. A nota guarda no topo a etapa (ideia, roteiro, gravação, edição, agendado, publicado), o formato e a data de publicar. A tela Hoje mostra as peças da área em **Publicar**, **Em produção** e **Ideias**, com a etapa num seletor; o Calendário mostra cada publicação no dia.
- **Quadro de produção** (na barra lateral, abaixo do Calendário, quando existe uma área de Conteúdo): uma coluna por etapa. Arraste o cartão para mudar a etapa, ou use Tab e ← → (Enter abre a nota); o **+** de uma coluna cria a peça já naquela etapa.

## 0.20.0 · December 4, 2026

### New
- **Skill factory** (in the sidebar, below Claude): say what a skill should do and pick the context (an area's notes, its open items, pasted text). ChatGPT writes the skill with your plan, you review it or ask for changes ("make it shorter"), and Morrow installs it in **Claude Code** (`~/.claude/skills`), **Codex** (`~/.agents/skills`) or both. The text is checked as you edit (name, description) and a skill with a password, token or key in it is not installed. Below, the skills already installed for each agent, with how many tokens their descriptions keep loaded in every conversation; open, show the folder or remove them (to the trash). Areas with the AI turned off send nothing to ChatGPT.

### Novidades
- **Fábrica de skills** (na barra lateral, abaixo de Claude): diga o que a skill deve fazer e escolha o contexto (notas de uma área, as pendências dela, um texto colado). O ChatGPT escreve a skill com o seu plano, você revisa ou pede um ajuste ("deixe mais curta") e o Morrow instala no **Claude Code** (`~/.claude/skills`), no **Codex** (`~/.agents/skills`) ou nos dois. O texto é conferido enquanto você edita (nome, descrição) e uma skill com senha, token ou chave não é instalada. Embaixo, as skills já instaladas em cada agente, com quantos tokens as descrições deixam carregados em toda conversa; dá para abrir, mostrar a pasta ou remover (vai para a lixeira). Áreas com a IA desligada não mandam nada ao ChatGPT.

## 0.19.16 · December 4, 2026

### Fixes
- Updating no longer fails with "Failed to uninstall old application files… : 2" when Morrow is running only as Claude's MCP server (no window). The installer didn't see that single process and tried to replace files still in use; now it closes everything running from Morrow's folder and checks before going on. The fix works from this update on: if the update to 0.19.16 itself fails, close Claude (or its sessions) and run it again.

### Correções
- A atualização não falha mais com "Falha ao desinstalar os arquivos do aplicativo antigo… : 2" quando o Morrow está aberto só como servidor MCP do Claude (sem janela). O instalador não enxergava esse processo único e tentava trocar arquivos em uso; agora ele fecha tudo o que roda da pasta do Morrow e confere antes de seguir. A correção vale a partir desta atualização: se a própria atualização para a 0.19.16 falhar, feche o Claude (ou as sessões dele) e rode de novo.

## 0.19.15 · December 4, 2026

### New
- The first-visit tour now opens each screen it explains (areas, Today, Calendar, reminders, notes, Meetings, Issues and PRs, Production, Claude, agent sessions, the Office, the Assistant, theme and language) instead of only pointing at the sidebar. People who already use Morrow don't get it on their own: **Help › See the tour again** (the menu shows with Alt) or **See the tour** in About.

### Novidades
- O tour do primeiro acesso agora abre cada tela que explica (áreas, Hoje, Calendário, lembretes, notas, Reuniões, Issues e PRs, Produção, Claude, sessões dos agentes, Escritório, Assistente, tema e idioma), em vez de só apontar a barra lateral. Quem já usa o Morrow não recebe o tour sozinho: **Ajuda › Ver o tour de novo** (o menu aparece com Alt) ou **Ver o tour** em Sobre.

## 0.19.14 · December 4, 2026

### New
- A tour on the first visit: right after picking the notes folder, Morrow points at each part of the window (areas, notes and search, Today, Calendar and reminders, connections, Claude, agent sessions and the Office, the Assistant, theme and language) and explains what it is for. Back, Next and **Skip the tour**, with the step count; Esc skips and the arrow keys move between steps. To see it again: **Help › See the tour again** (the menu shows with Alt) or **See the tour** in the About window.

### Novidades
- Um tour no primeiro acesso: logo depois de escolher a pasta de notas, o Morrow aponta cada parte da janela (áreas, notas e busca, Hoje, Calendário e lembretes, conexões, Claude, sessões dos agentes e o Escritório, o Assistente, tema e idioma) e explica para que serve. Tem Voltar, Próximo e **Pular o tour**, com a contagem dos passos; Esc pula e as setas mudam de passo. Para ver de novo: **Ajuda › Ver o tour de novo** (o menu aparece com Alt) ou **Ver o tour** na janela Sobre.

## 0.19.13 · December 4, 2026

### Fixes
- Jira: when Atlassian turned the access down inside a search reply, Morrow didn't renew it and the card showed the raw error (`{"error":true,"message":"Authentication failed..."}`). Now it renews the access in the background and searches again; if that isn't possible, the card says the access expired and offers **Connect again**.

### Correções
- Jira: quando a Atlassian recusava o acesso dentro da resposta da busca, o Morrow não renovava e o cartão mostrava o erro cru (`{"error":true,"message":"Authentication failed..."}`). Agora ele renova o acesso em segundo plano e busca de novo; se não der, o cartão avisa que o acesso expirou e oferece **Conectar de novo**.

## 0.19.12 · December 4, 2026

### New
- A session started from another one in the Claude desktop app (shown nested under it there) now goes to the main session's area and room, whatever folder it works in, and sits near it in the Office. Its details show **Started from** and **By main session: …**; an area picked for the session itself still wins, and a session moved to the top level in the app counts on its own again. Morrow only reads the app's session files, never changes them.

### Novidades
- Uma sessão aberta a partir de outra no Claude desktop (que aparece aninhada embaixo dela lá) agora vai para a área e a sala da sessão principal, seja qual for a pasta em que trabalha, e senta perto dela no Escritório. Os detalhes mostram **Aberta a partir de** e **Pela sessão principal: …**; a área escolhida para a própria sessão continua valendo, e uma sessão solta para o nível de cima no app volta a contar sozinha. O Morrow só lê os arquivos de sessão do app, nunca muda nada neles.

## 0.19.11 · December 3, 2026

### New
- **Customize** in the Office: for each area, pick how its people dress (everyday clothes, suit and tie, lab coat or uniform) and the colour of the tie, coat or uniform. The previews use the Office's own characters, and the Office changes right away, without leaving the screen. The option moved here from **Edit area**; a suit chosen in 0.19.10 stays.

### Novidades
- **Personalizar** no Escritório: para cada área, escolha como as pessoas se vestem (do dia a dia, terno e gravata, jaleco ou uniforme) e a cor da gravata, do jaleco ou do uniforme. As prévias usam os próprios bonecos do Escritório, e o Escritório muda na hora, sem sair da tela. A opção saiu do **Editar área**; o terno escolhido na 0.19.10 continua valendo.

## 0.19.10 · December 3, 2026

### New
- In the Office, an area can dress its agents in suits: in **Edit area**, **How agents dress in the Office** offers everyday clothes or suit and tie. In a suit area the characters wear a dark jacket, a white collar and a tie in the area's colour, and they change as soon as you switch the option.

### Novidades
- No Escritório, uma área pode vestir os agentes de terno: em **Editar área**, **Roupa dos agentes no Escritório** tem roupa do dia a dia ou terno e gravata. Numa área de terno, os bonecos usam paletó escuro, gola branca e gravata na cor da área, e trocam de roupa assim que você muda a opção.

## 0.19.9 · December 3, 2026

### New
- An agent session can go to an area on its own, whatever folder it runs in. In a session's details, **Area** now changes only that session; **By folder: …** goes back to the folder's rule. Useful when a session works on one project from another client's folder. The folder rules stay in **Folders and areas**.

### Novidades
- Uma sessão de agente pode ir para uma área sozinha, seja qual for a pasta em que ela roda. Nos detalhes da sessão, **Área** agora muda só aquela sessão; **Pela pasta: …** volta à regra da pasta. Serve para quando uma sessão trabalha num projeto a partir da pasta de outro cliente. As regras de pasta continuam em **Pastas e áreas**.

## 0.19.8 · December 3, 2026

### New
- With an area picked on the left, the Office shows only that area's room, filling the screen, and the count at the top covers only its sessions. Switching areas redraws it right away; **All areas** shows every room, as before.

### Novidades
- Com uma área escolhida à esquerda, o Escritório mostra só a sala dela, ocupando a tela, e a contagem no topo considera só as sessões dela. Ao trocar de área ele se redesenha na hora; **Todas as áreas** mostra todas as salas, como antes.

## 0.19.7 · December 3, 2026

### New
- On Today, when an area's pull requests come from more than one repository, they're grouped by repository, with the name and how many PRs each one has. The group with the most urgent PR comes first, and inside a group each PR shows only its number.

### Novidades
- No Hoje, quando os pull requests de uma área vêm de mais de um repositório, eles aparecem agrupados por repositório, com o nome e quantos PRs cada um tem. O grupo com o PR mais urgente vem primeiro, e dentro do grupo cada PR mostra só o número.

## 0.19.6 · December 3, 2026

### Fixes
- The warning about a GitHub organization that hasn't approved Morrow (added in 0.19.4) didn't show up, so the area's card just said 0 PRs. The check needed a GitHub permission Morrow's sign-in doesn't ask for. Now the organizations ticked for the area that bring no PR are checked one by one in a way that works with the sign-in you already have, and the card says which organization is blocking Morrow, with the link to grant access.

### Correções
- O aviso de organização do GitHub que não liberou o Morrow (da 0.19.4) não aparecia, e o card da área só dizia 0 PRs. A checagem precisava de uma permissão do GitHub que o login do Morrow não pede. Agora as organizações marcadas para a área que não trazem PR são conferidas uma a uma de um jeito que funciona com o login que você já tem, e o card diz qual organização está bloqueando o Morrow, com o link para liberar.

## 0.19.5 · December 3, 2026

### New
- A **Cancel** button while Morrow waits for you to sign in in the browser: Jira, Linear and GitHub (Issues and PRs), Sentry and Datadog (Production), Granola (Meetings) and ChatGPT (Assistant). It stops the sign-in right away and keeps nothing of it; if you finish in the browser afterwards, Morrow ignores it. You can connect again at once.
- On Today, **and N more** under issues, pull requests, production alerts, agent sessions and open tasks now opens the rest of the list right in the card, with **show less** to fold it back. It used to open the Issues and PRs dialog (or another one) instead.

### Fixes
- Long dialogs (Issues and PRs, Production, Meetings, Claude, Assistant, Theme and language, an agent session) no longer cut their content off against the footer. Only the middle scrolls, with room after the last item, and a line over the footer shows there is more below; it goes away at the end. Dialogs also stop short of the bottom of the window, and a session's details keep the Close button in view.

### Novidades
- Um botão **Cancelar** enquanto o Morrow espera o seu login no navegador: Jira, Linear e GitHub (Issues e PRs), Sentry e Datadog (Produção), Granola (Reuniões) e ChatGPT (Assistente). Ele para o login na hora e não guarda nada dele; se você terminar no navegador depois, o Morrow ignora. Dá para conectar de novo em seguida.
- No Hoje, o **e mais N** embaixo de issues, pull requests, alertas de produção, sessões dos agentes e tarefas abertas agora abre o resto da lista no próprio card, com **mostrar menos** para recolher. Antes ele abria o diálogo de Issues e PRs (ou outro).

### Correções
- Os diálogos longos (Issues e PRs, Produção, Reuniões, Claude, Assistente, Tema e idioma, a sessão de um agente) não cortam mais o conteúdo rente ao rodapé. Só o meio rola, com espaço depois do último item, e uma linha sobre o rodapé mostra que há mais embaixo; ela some no fim. Os diálogos também param antes da borda de baixo da janela, e os detalhes de uma sessão mantêm o botão Fechar à vista.

## 0.19.4 · December 3, 2026

### New
- When a GitHub organization hasn't approved Morrow, its pull requests don't show up. GitHub gives no error for this, so they used to just go missing. Now the GitHub connection and the Today card say which organization it is, with a link to request or grant access.

### Fixes
- With the Microsoft Store version of Claude, Claude could still see areas you had turned off in Connections > Claude, or miss ones you had turned on, and what it changed didn't show up in Morrow. The areas shared with Claude and the list of what it changed now live in your notes folder (in `.morrow`), and Morrow points Claude Code to the folder you have open by itself. After updating, check the areas in Connections > Claude.

### Novidades
- Quando uma organização do GitHub não liberou o Morrow, os pull requests dela não aparecem. O GitHub não avisa nenhum erro nesse caso, então eles simplesmente sumiam. Agora a conexão do GitHub e o card do Hoje mostram qual é a organização, com um link para pedir ou conceder o acesso.

### Correções
- Com o Claude da Microsoft Store, o Claude ainda podia ver áreas que você tinha desligado em Conexões > Claude, ou não ver as que você tinha liberado, e o que ele mudava não aparecia no Morrow. As áreas liberadas para o Claude e a lista do que ele mudou agora ficam na sua pasta de notas (em `.morrow`), e o Morrow aponta o Claude Code para a pasta que está aberta sozinho. Depois de atualizar, confira as áreas em Conexões > Claude.

## 0.19.3 · December 3, 2026

### New
- On first launch, the new notes folder is now **Morrow** inside your user folder (`C:\Users\<you>\Morrow`), with the same name in every language, instead of "Notas" or "Notes" in Documents. Folders you already use stay where they are.

### Novidades
- Na primeira abertura, a pasta de notas nova agora é **Morrow**, dentro da sua pasta de usuário (`C:\Users\<você>\Morrow`), com o mesmo nome em qualquer idioma, no lugar de "Notas" em Documentos. As pastas que você já usa continuam onde estão.

## 0.19.2 · December 3, 2026

### New
- On a wide screen the Office rooms grow sideways to fill it, instead of leaving dark bars on the sides. Every 4 tiles a room gets another column of desks, so more sessions fit inside. When you zoom in, the rooms go back to their usual width.

### Fixes
- After the window changed size, characters that were standing still could be drawn where the room used to be, sometimes inside another room. Now they go back to their place.

### Novidades
- Numa tela larga, as salas do Escritório crescem para os lados até preencher a largura, sem as faixas escuras nas bordas. A cada 4 ladrilhos a sala ganha mais uma coluna de mesas, então cabem mais sessões dentro dela. Com o zoom, as salas voltam à largura normal.

### Correções
- Depois de a janela mudar de tamanho, bonecos parados podiam ficar desenhados onde a sala estava antes, às vezes dentro de outra sala. Agora voltam para o lugar deles.

## 0.19.1 · December 3, 2026

### New
- **Agent sessions is now a page**, in the main area like Today and the Office, instead of a dialog. Claude Code and Codex each have a tile with their numbers and on/off switch; tabs show all sessions, only Claude Code, only Codex, or the folders of each area; sessions are grouped into waiting for you, working now, stopped today, yesterday, this week and older; there is a search box and an area filter; and the session you pick opens in a column on the right.
- **The Office comes alive:** a whiteboard with a sticky note per session (yellow waits for you, blue works), a wall clock with the real time, a window whose sky follows the time of day, a poster, a bookshelf, a water cooler, a printer that prints now and then, a floor lamp that glows at night, steaming mugs, a "z" over whoever rests on the sofa, and an office cat. With reduced motion turned on, nothing moves.

### Fixes
- The Office fits the window in width and height, so there's no need to scroll to see it all, and it refits when the sidebar opens or closes.
- Today, the Calendar, the Office and Agent sessions no longer scroll sideways in narrow windows; only up and down when needed.

### Novidades
- **Sessões dos agentes virou uma página**, na área principal como Hoje e o Escritório, no lugar do diálogo. O Claude Code e o Codex têm cada um o seu cartão, com os números e o liga/desliga; as abas mostram todas as sessões, só as do Claude Code, só as do Codex ou as pastas de cada área; as sessões ficam agrupadas em esperando você, trabalhando agora, paradas hoje, ontem, nesta semana e mais antigas; há busca e filtro por área; e a sessão escolhida abre numa coluna à direita.
- **O Escritório ganhou vida:** quadro branco com um post-it por sessão (amarelo espera você, azul trabalha), relógio com a hora real, janela com o céu da hora do dia, quadro, estante, bebedouro, impressora que imprime de vez em quando, abajur que acende à noite, caneca com fumaça, um "z" sobre quem descansa no sofá e um gato. Com a redução de movimento ligada, nada se mexe.

### Correções
- O Escritório cabe na janela, na largura e na altura, sem precisar rolar para ver tudo, e se ajusta quando a barra lateral abre ou fecha.
- Hoje, Calendário, Escritório e Sessões dos agentes não rolam mais para o lado em janelas estreitas; só para baixo, quando precisa.

## 0.19.0 · December 3, 2026

### New
- **Codex sessions too.** Morrow now also reads the Codex sessions on this computer (desktop app, terminal and IDE extension) and shows them with the Claude Code ones: in each client card on Today, in the session panel, in the sidebar badge and in the Office, where Codex sessions wear a cap. A Codex command waiting for your approval counts as **waiting for you**.
- **Connections → Agent sessions** (it was "Claude sessions") turns on Claude Code and Codex separately. Codex starts off, even if Claude Code was already on.
- The "Where I left off" note of a Codex session goes to `<area>/Codex/`.

### Novidades
- **Sessões do Codex também.** O Morrow agora lê também as sessões do Codex deste computador (app desktop, terminal e extensão da IDE) e mostra junto com as do Claude Code: no cartão de cada cliente em Hoje, no painel da sessão, no número da barra lateral e no Escritório, onde as sessões do Codex usam boné. Um comando do Codex esperando a sua aprovação conta como **esperando você**.
- **Conexões → Sessões dos agentes** (antes "Sessões do Claude") liga o Claude Code e o Codex separadamente. O Codex começa desligado, mesmo que o Claude Code já esteja ligado.
- A nota "Onde parei" de uma sessão do Codex fica em `<área>/Codex/`.

## 0.18.1 · December 3, 2026

### Fixes
- In the Office, a session that changes state (from working to waiting for you, for example) now stays at its own desk. Before, the room could reshuffle and characters swapped desks.

### Correções
- No Escritório, uma sessão que muda de estado (de trabalhando para esperando você, por exemplo) agora fica na própria mesa. Antes, a sala podia se embaralhar e os bonecos trocavam de mesa.

## 0.18.0 · December 3, 2026

### New
- **Claude sessions in each client.** Morrow reads the Claude Code sessions on this computer and shows, in each client card on Today, what is **waiting for you** (a question, a plan to approve, a reply that ends in a question), what is **working** and what stopped recently. Click a session to see its folder, branch, your last request, where Claude left off and its pull requests.
- **Connections → Claude sessions** in the sidebar, with a badge counting the sessions waiting for you. There you turn it on and tell Morrow which folder belongs to which client (a folder covers its subfolders and worktrees).
- **Office** (Ctrl+Shift+O): a pixel-art floor with one room per client and one character per Claude session. Working sessions type at a desk with a bubble saying what they are doing (editing a file, running a command, searching the web) and their helpers beside them; sessions waiting for you stand up with a “!”; the ones that stopped recently rest on the sofa. Click a character to open the session. Respects reduced motion.
- Optional **“Where I left off” note** per session, kept up to date in `<area>/Claude/`. It has only the fields Morrow extracts, never the conversation.
- In areas where the AI is on, the sessions go into the context of the daily and of the questions you ask.
- Private by design: off until you turn it on, read-only, nothing leaves the computer, and passwords, tokens, keys and connection strings that show up in the conversations are hidden. Turning it off deletes what Morrow kept from the sessions.

### Novidades
- **Sessões do Claude em cada cliente.** O Morrow lê as sessões do Claude Code deste computador e mostra, no cartão de cada cliente em Hoje, o que está **esperando você** (uma pergunta, um plano para aprovar, uma resposta que termina em pergunta), o que está **trabalhando** e o que parou há pouco. Clique numa sessão para ver a pasta, a branch, o seu último pedido, onde o Claude parou e os pull requests dela.
- **Conexões → Sessões do Claude** na barra lateral, com um número das sessões esperando você. Ali você liga a integração e diz ao Morrow qual pasta é de qual cliente (uma pasta vale para as subpastas e os worktrees).
- **Escritório** (Ctrl+Shift+O): um andar em pixel art com uma sala por cliente e um boneco por sessão do Claude. Quem está trabalhando digita na mesa com um balão dizendo o que faz (editando um arquivo, rodando um comando, pesquisando na web) e os ajudantes ao lado; quem espera você fica de pé com um “!”; quem parou há pouco descansa no sofá. Clique num boneco para abrir a sessão. Respeita a redução de movimento.
- Nota **“Onde parei”** opcional por sessão, sempre atualizada em `<área>/Claude/`. Ela tem só os campos que o Morrow extrai, nunca a conversa.
- Nas áreas com a IA ligada, as sessões entram no contexto da daily e das perguntas.
- Privado: desligado até você ligar, só leitura, nada sai do computador, e senhas, tokens, chaves e strings de conexão que aparecem nas conversas ficam escondidos. Desligar apaga o que o Morrow guardou das sessões.

## 0.17.0 · December 2, 2026

### New
- **Your Claude fills in Morrow.** A local MCP server lets Claude look things up in your notes and, when something worth keeping comes up, create tasks, reminders and notes, write in the daily note, complete tasks and edit passages. It works even with Morrow closed, opens no port and never deletes, moves or renames notes.
- **Connections → Claude** in the sidebar: connect Claude Code with one click, or copy the configuration for Claude Desktop, Cursor and other apps.
- Access per area: **Off**, **Read only** or **Read and write**. All areas start off. What Claude reads goes to Anthropic, so check the client's contract (NDA) before sharing an area.
- The same screen lists what Claude changed, with the previous text when it edits.

### Fixes
- A note changed outside the editor (by Claude, a sync app or another editor) while you type in it now keeps both changes. Before, saving erased the outside one. If both touch the same passage, yours stays and the app tells you.

### Novidades
- **O seu Claude preenche o Morrow.** Um servidor MCP local deixa o Claude consultar as suas notas e, quando aparece algo que vale guardar, criar tarefas, lembretes e notas, escrever no diário, concluir tarefas e editar trechos. Funciona mesmo com o Morrow fechado, não abre porta nenhuma e nunca apaga, move ou renomeia notas.
- **Conexões → Claude** na barra lateral: conecte o Claude Code com um clique ou copie a configuração para o Claude Desktop, o Cursor e outros apps.
- Acesso por área: **Desligada**, **Só ler** ou **Ler e escrever**. Todas começam desligadas. O que o Claude lê vai para a Anthropic, então confira o contrato do cliente (NDA) antes de liberar uma área.
- A mesma tela lista o que o Claude mudou, com o texto de antes quando ele edita.

### Correções
- Uma nota que muda fora do editor (pelo Claude, por um app de sincronização ou por outro editor) enquanto você digita nela agora fica com as duas mudanças. Antes, salvar apagava a de fora. Se as duas mexem no mesmo trecho, fica a sua e o app avisa.

## 0.16.0 · December 2, 2026

### New
- **Ready for contributions.** The code is now organized by where it runs: `src/main` (the app process, one module per topic), `src/core` (pure logic, with tests), `src/integrations` (Jira, Linear, GitHub, Sentry, Datadog, Granola, ChatGPT) and `src/renderer` (the window, split into editor, views, dialogs, connections, Assistant and theme). The map is in `docs/architecture.md`.
- Contribution guide in Portuguese and English, PR template, issue forms, security policy and code of conduct.
- Automatic checks on every change: tests (`npm test`) and a check that every text has an English translation and every name in the code is imported (`npm run check`).
- The app works exactly as before: same screens, notes, settings and data folders.

### Novidades
- **Pronto para receber contribuições.** O código agora está organizado por onde roda: `src/main` (o processo do app, um módulo por assunto), `src/core` (lógica pura, com testes), `src/integrations` (Jira, Linear, GitHub, Sentry, Datadog, Granola, ChatGPT) e `src/renderer` (a janela, dividida em editor, telas, caixas de diálogo, conexões, Assistente e tema). O mapa está em `docs/architecture.md`.
- Guia de contribuição em português e inglês, modelo de PR, formulários de issue, política de segurança e código de conduta.
- Checagens automáticas em toda mudança: testes (`npm test`) e a conferência de que todo texto tem tradução para o inglês e todo nome no código tem import (`npm run check`).
- O app funciona exatamente como antes: mesmas telas, notas, configurações e pastas de dados.

## 0.15.3 · December 2, 2026

### New
- **Check for updates** button in About Morrow, also in **Help → Check for updates** and in the tray menu. It tells you if you're already on the latest version, or opens the new version's notes; nothing is downloaded until you click "Download and install".

### Novidades
- Botão **Procurar atualizações** em Sobre o Morrow, também em **Ajuda → Procurar atualizações** e no menu da bandeja. Ele avisa se você já está na versão mais nova ou abre as novidades da versão nova; nada é baixado até você clicar em "Baixar e instalar".

## 0.15.2 · December 2, 2026

### Fixes
- The update dialog showed the notes of the new version in English even when the app was in Portuguese. Release notes now come in both languages, and the dialog shows the part in the app's language.

### Correções
- A caixa de atualização mostrava as novidades da versão nova em inglês mesmo com o app em português. As notas de cada versão agora vêm nos dois idiomas, e a caixa mostra a parte no idioma do app.

## 0.15.1 · December 2, 2026

### Fixes
- In About Morrow, "Project on GitHub" opens the README in the app's language: Portuguese on the project page, English in `README.en.md`.

### Correções
- Em Sobre o Morrow, "Projeto no GitHub" abre o README no idioma do app: em português na página do projeto, em inglês no `README.en.md`.

## 0.15.0 · December 2, 2026

### New
- **Morrow in English.** The whole app is now available in English and Portuguese (Brazil): screens, dialogs, the Today screen, calendar, reminders, connections, the Assistant, the tray and app menus, Windows notifications and error messages.
- The language follows Windows (Portuguese for `pt-*`, English otherwise). Switch it in **Theme and language** (the theme button in the sidebar footer) or in **View → Language**; the choice is saved and the window reloads in the new language.
- Dates, times and numbers follow the chosen language.
- Reminders accept English repeat words after 🔁 (`every day`, `every weekday`, `every week`, `every month`, `every year`) as well as the Portuguese ones. New reminders are written in the app's language; existing notes keep working as they are.
- In English, the Assistant answers in English, and new notes the app creates (Granola meetings, "Where I left off" issue notes, daily notes, a new notes folder) use English headings.
- README in English, with the Portuguese version in `README.pt-BR.md`; design system and contributor docs are now in English.

### Novidades
- **Morrow em inglês.** O app inteiro agora existe em inglês e em português: telas, caixas de diálogo, a tela Hoje, calendário, lembretes, conexões, o Assistente, os menus da bandeja e do app, as notificações do Windows e as mensagens de erro.
- O idioma segue o do Windows (português para `pt-*`, inglês para os outros). Para trocar, use **Tema e idioma** (o botão de tema no rodapé da barra lateral) ou **Exibir → Idioma**; a escolha fica salva e a janela recarrega no idioma novo.
- Datas, horas e números seguem o idioma escolhido.
- Os lembretes aceitam a repetição em inglês depois do 🔁 (`every day`, `every weekday`, `every week`, `every month`, `every year`), além das palavras em português. Lembrete novo é escrito no idioma do app; as notas que já existem continuam funcionando como estão.
- Em inglês, o Assistente responde em inglês, e as notas que o app cria (reuniões do Granola, notas "Onde parei", nota do dia, pasta de notas nova) saem com títulos em inglês.
- README e documentação do Design System em inglês, com o README em português ao lado.

## 0.14.1 · 1 de dezembro de 2026

### Correções
- O seletor de modelo do Assistente podia mostrar só o modelo em uso (por exemplo, `gpt-6.2-sol`) quando a lista de modelos da OpenAI não carregava a tempo. Agora o Morrow guarda a última lista recebida e mostra todos os modelos da sua conta logo ao abrir.
- Se a lista não puder ser atualizada, aparece o motivo e um botão "Tentar de novo", em vez de o erro ficar escondido.

## 0.14.0 · 1 de dezembro de 2026

### Novidades
- **Identidade visual nova**: logo, ícone e paleta oficiais do Morrow (Noite, Creme, Lilás e Roxo) no app, no instalador, na bandeja e nas notificações.
- **Morrow escuro** refeito com a paleta da marca e **Morrow claro** com tons de creme próprios. As 16 paletas de editores continuam disponíveis.
- **Fonte Inter** na interface e **JetBrains Mono** no código, instaladas junto com o app (nada é baixado da internet).
- Logo nas telas de boas-vindas e "Nenhuma nota aberta", e a janela **Sobre o Morrow** (bandeja e menu Ajuda) com a versão instalada.
- Botões, campos, diálogos, selos de status e calendário padronizados, com foco visível pelo teclado e contraste AA nos temas Morrow.
- Animações curtas ao abrir diálogos e concluir tarefas, que somem quando o Windows pede menos movimento.
- Esc fecha qualquer diálogo.

### Correções
- O frontmatter (o bloco entre `---` no topo da nota, como nas atas do Granola) aparecia no editor como títulos enormes. Agora é um bloco discreto em fonte mono, e o arquivo não muda.
- Lembretes, repetições e o aviso de lembrete usavam emoji como ícone; agora usam ícones do app.

## 0.13.0 · 1 de dezembro de 2026

### Novidades
- **Atualização só com a sua permissão.** O Morrow apenas confere se há versão nova e mostra "Nova versão x.y" no rodapé. Ao clicar, você vê o que mudou e escolhe "Baixar e instalar" ou "Agora não"; nada é baixado antes disso.
- O menu da bandeja abre o aviso da versão nova.

### Correções
- O Morrow baixava a versão nova sozinho e mostrava "Baixando…" sem você ter pedido.

## 0.12.1 · 1 de dezembro de 2026

### Novidades
- Versão para testar a atualização automática: quem está na 0.12.0 deve ver "Atualizar para 0.12.1" no rodapé da barra lateral. O app em si não mudou.

## 0.12.0 · 1 de dezembro de 2026

### Novidades
- **Atualiza sozinho.** O Morrow confere se há versão nova ao abrir e a cada 4 horas, baixa em segundo plano e mostra "Atualizar para x.y" no rodapé. Um clique reinicia já na versão nova; se você não clicar, ela é instalada quando o app fecha.
- **Bandeja:** "Procurar atualizações" e, quando há uma pronta, "Reiniciar e atualizar".
- **README:** seção nova "Assistente com o seu ChatGPT e o Codex", com prints.

### Correções
- Um círculo vazio aparecia no rodapé da barra lateral mesmo sem atualização.
- A contagem de notas do rodapé quebrava em duas linhas quando aparecia o aviso de atualização.

## 0.11.0 · 1 de dezembro de 2026

### Novidades
- **Galeria de temas** no ícone de tema do rodapé da barra lateral: uma miniatura de cada tema, prévia no app inteiro ao passar o mouse e escolha com um clique.
- **16 paletas oficiais de editores de código**, além do Morrow (segue o Windows), Morrow claro e Morrow escuro:
  - Escuros: One Dark Pro, Dracula, GitHub Dark, Tokyo Night, Catppuccin Mocha, Nord, Gruvbox Dark, Solarized Dark, Monokai, Rosé Pine e Night Owl.
  - Claros: GitHub Light, Catppuccin Latte, Solarized Light, Rosé Pine Dawn, Gruvbox Light e Nord Light.
- Cada tema muda fundo, barra lateral, cartões, texto, bordas, destaque, seleção e as cores de sintaxe dos blocos de código. As cores de status (atrasado, aprovado, aviso) e a cor de cada cliente continuam iguais.
- A janela já abre com o fundo do tema escolhido, sem piscar.

## 0.10.0 · 1 de dezembro de 2026

### Novidades
- **Assistente com o seu plano do ChatGPT.** "Continuar com o ChatGPT" usa o login oficial da OpenAI para apps de código aberto: sem chave de API, o consumo sai do seu plano (Plus ou Pro). Na primeira vez, aparece o aviso "Você está usando o seu plano do ChatGPT".
- **Daily por cliente:** botão no card de cada cliente na tela Hoje. Sai por regras, sem IA ("Ontem, Hoje e Bloqueios" com reuniões, notas, lembretes, issues, PRs e alertas); com o ChatGPT, "Escrever com o ChatGPT" vira texto pronto para falar ou colar.
- **Perguntar sobre um cliente:** o ChatGPT responde só com as notas, atas e pendências daquela área e lista as notas que foram enviadas.
- **IA liberada área por área**, todas desligadas por padrão, com aviso de NDA.
- **Limite do plano pelo Codex:** a janela de 5 horas e a semanal, lidas do Codex instalado pelo modo oficial `codex app-server`, sem tocar nas credenciais dele.
- **Assistente fixo no rodapé da barra lateral**, com um anel de uso em volta do logo da OpenAI (verde, amarelo a partir de 70% e vermelho a partir de 90%) e o tempo até renovar.
- **Seção "Conexões"** na barra lateral: Reuniões, Issues e PRs e Produção mostram os logos do que está ligado e um contador do que pede ação, no lugar do "conectar" repetido.
- Escolha do modelo do ChatGPT no Assistente.

### Correções
- O tempo para renovar podia aparecer como "1 h 60 min".
- O nome do cliente quebrava em duas linhas no card da tela Hoje por causa dos botões novos.
- As notas usadas numa pergunta anterior continuavam aparecendo depois de um erro.

## 0.9.0 · 1 de dezembro de 2026

### Novidades
- **Alertas de produção por cliente**, no item "Produção" da barra lateral, com o Sentry e o Datadog pelos conectores oficiais e login no site deles.
- **Datadog:** escolha da região da conta (US1, US3, US5, EU, AP1, AP2); monitores em alerta ou aviso, sem os silenciados, e incidentes em andamento.
- **Sentry:** escolha da organização quando a conta enxerga mais de uma; erros sem resolver atribuídos a você e os novos das últimas 24 horas.
- **Filtro por conta** com a busca da própria ferramenta (por exemplo, `team:pagamentos` no Datadog ou `project:api` no Sentry).
- Seção **Produção** no topo do card de cada cliente na tela Hoje.
- **Alerta novo vira notificação do Windows**; os alertas são conferidos a cada 5 minutos, e clicar na notificação abre o alerta.

## 0.8.0 · 1 de dezembro de 2026

### Novidades
- **Pull requests do GitHub por cliente**, no item "Issues e PRs", com login por código (como o `gh auth login`): o Morrow mostra e copia o código, você cola no github.com e autoriza.
- Na tela Hoje, a seção **Pull requests** traz primeiro o que pede ação: "pede o seu review", "CI falhou", "pediram mudanças", "conflito" e "aprovado".
- **O PR aparece na linha da issue** que ele resolve, pela chave no branch ou no título (por exemplo, `feat/TSF-123-...`).
- Uma conexão por área; quem usa uma conta do GitHub para mais de um cliente marca as organizações de cada área (o Morrow já sugere pelo nome).
- Aviso quando uma organização com SSO ainda não liberou o app.

## 0.7.0 · 1 de dezembro de 2026

### Novidades
- **Reuniões do Granola** pelo conector oficial, com login no site do Granola: cada reunião vira uma nota em `Reuniões/` da área certa, com o resumo, e os próximos passos viram tarefas na tela Hoje.
- O Morrow **descobre o cliente** pelo domínio do e-mail dos participantes, pela pasta da reunião no Granola ou pelo nome do cliente no título. O que ele não reconhece vai para **"Reuniões a classificar"**, e ao mover a nota para a pasta certa ele aprende o cliente.
- **Issues do Jira e do Linear** por cliente, no item "Issues e PRs", com várias contas (por exemplo, dois Jiras de empresas diferentes): issues atribuídas a você na tela Hoje, atrasadas primeiro, e prazos no calendário e no resumo da manhã.
- Nota **"Onde parei"** por issue, em `Cliente/Issues/`.
- Conta da Atlassian com mais de um site: o Morrow pergunta qual site é de qual área.
- Só leitura: o Morrow nunca muda nada no Granola, no Jira ou no Linear.

## 0.5.0 · 1 de dezembro de 2026

### Novidades
- **Imagem (emblema) por área**, como o logo da empresa: escolher, arrastar, trocar ou tirar na caixa da área.
- O emblema aparece na barra de áreas, no cabeçalho, na árvore de pastas e nos cards da tela Hoje.
- As imagens são reduzidas a 256 px e guardadas em `.morrow/icons` dentro da pasta de notas; imagens sem uso são apagadas.

## 0.4.0 · 1 de dezembro de 2026

### Novidades
- **O app passou a se chamar Morrow**: "Organização do presente e planejamento do amanhã", com foco em dev PJ com vários clientes. Nome, título da janela, bandeja e notificações mudaram.
- Na primeira abertura, o Morrow traz as configurações e o estado dos lembretes da versão antiga (Notas).
- As áreas passam a ser guardadas em `.morrow/areas.json`; a pasta antiga `.notas/` continua sendo lida.
- README novo, com prints das telas.

## 0.3.0 · 1 de dezembro de 2026

### Novidades
- **Áreas por empresa:** pastas principais com nome e cor, numa barra lateral para alternar (Alt+1 a Alt+9). A árvore, a busca, o calendário e a tela Hoje passam a mostrar só a área escolhida.
- **Tela Hoje:** atrasados, lembretes do dia, tarefas abertas sem data, próximos dias e notas recentes, separados por área.
- **Começar o dia:** cria a nota do dia já com o resumo.
- **Resumo da manhã** por notificação às 08:00.
- Links `[[ ]]` com nomes repetidos preferem a nota da mesma área.

## 0.2.0 · 1 de dezembro de 2026

### Novidades
- **Lembretes:** qualquer tarefa com data, como `- [ ] Pagar a luz (@2026-12-05 10:00)`, vira lembrete. É a mesma sintaxe do plugin Reminder do Obsidian.
- **Repetição** com 🔁: todo dia, dias úteis, toda semana, todo mês e todo ano.
- **Notificação do Windows** na hora marcada, com "Concluir" e "Adiar".
- **Calendário** com os atrasados, as repetições e a nota do dia.
- Ícone na bandeja, atalho global **Ctrl+Alt+L** para criar lembrete de qualquer programa e opção de abrir com o Windows.
- Etiquetas de lembrete no editor e na leitura.

## 0.1.0 · 30 de novembro de 2026

### Novidades
- Primeira versão, ainda com o nome **Notas**: bloco de notas de Markdown para Windows, com as notas em arquivos `.md` numa pasta sua.
- Editor (CodeMirror 6) e modo leitura, árvore de pastas e busca em todas as notas.
- Links do Obsidian (`[[Nota]]` e `![[imagem.png]]`) e imagens coladas direto na nota.
- Tema claro e escuro.
- Instalador gerado pelo GitHub Actions a cada versão.
