<div align="center">

<img src="docs/brand/marketing/github_social_preview_1200x630.png" alt="Morrow — Seu dia, em foco. Notas em Markdown, tarefas e lembretes por cliente. Open source, Windows." width="100%">

# Morrow

### Organize hoje. Planeje amanhã.

**Português** · [English](README.en.md)

Inspirado no Obsidian e simplificado para o que importa no dia a dia de quem atende vários clientes: notas em Markdown, tarefas, lembretes que aparecem na hora certa e uma tela que mostra o seu dia separado por empresa. Se quiser, ela também traz as reuniões do Granola, as issues do Jira e do Linear, os PRs do GitHub e os alertas de produção do Sentry e do Datadog de cada cliente. E, se você trabalha com o Claude Code ou o Codex, mostra cada sessão trabalhando num escritório em pixel art.<br>
**Grátis, código aberto, sem conta e sem nuvem. Para Windows.**

[![Última versão](https://img.shields.io/github/v/release/lucasfbb/morrow?label=vers%C3%A3o&color=895eee)](https://github.com/lucasfbb/morrow/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/lucasfbb/morrow/total?label=downloads&color=30a46c)](https://github.com/lucasfbb/morrow/releases)
[![Licença MIT](https://img.shields.io/github/license/lucasfbb/morrow?label=licen%C3%A7a&color=f76b15)](LICENSE)
![Windows 10 e 11](https://img.shields.io/badge/Windows-10%20e%2011-0090ff)

<a href="https://github.com/lucasfbb/morrow/releases/latest"><img src="https://img.shields.io/badge/%E2%AC%87%20Baixar%20para%20Windows-gr%C3%A1tis-895eee?style=for-the-badge" alt="Baixar para Windows" height="44"></a>

[Recursos](#o-que-ele-faz) · [Novidades](CHANGELOG.md) · [ChatGPT e Codex](#-assistente-com-o-seu-chatgpt-e-o-codex) · [Escritório dos agentes](#-o-escritório-das-suas-sessões-do-claude-code-e-do-codex) · [Para devs PJ](#para-devs-pj-com-vários-clientes) · [Perguntas frequentes](#perguntas-frequentes) · [Compilar](#compilar-a-partir-do-código)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hoje-escuro.png">
  <img src="docs/hoje.png" alt="Tela Hoje: atrasados, lembretes do dia e tarefas abertas separados por cliente" width="100%">
</picture>

<sub><i>A tela Hoje, que abre sozinha de manhã. Clientes fictícios.</i></sub>

</div>

<br>

## Por que mais um app de notas?

Porque quem atende várias empresas ao mesmo tempo perde coisas no meio do caminho: a tarefa combinada numa call, o "depois eu vejo isso", o dia de emitir a nota fiscal. Os apps de notas guardam tudo, mas não te lembram de nada. Os apps de tarefas lembram, mas ficam longe das suas anotações. E ferramentas poderosas como o Obsidian fazem tudo isso com plugins, desde que você monte e mantenha o seu próprio sistema.

O **Morrow** junta as duas coisas, com cinco ideias:

| | |
| :--- | :--- |
| 🗂️ **Cada cliente no seu canto** | Uma área por empresa, com cor e atalho próprios. Trocou de cliente, trocou tudo: notas, busca, calendário e pendências. |
| ⏰ **Ele te avisa** | Escreveu uma tarefa com data em qualquer nota? Vira lembrete, com notificação do Windows na hora marcada. |
| 📄 **Seus arquivos são seus** | Tudo é `.md` puro numa pasta do seu computador. Abre no VS Code, no Obsidian, no Git. Nada vai para a nuvem. |
| 🔌 **Puxa o resto para o mesmo lugar** | Reuniões do Granola, issues do Jira e do Linear, PRs do GitHub e alertas do Sentry e do Datadog aparecem no card de cada cliente. Conecta com um login, sem chave de API. E, se quiser, o seu plano do ChatGPT escreve a daily de cada cliente. |
| 👾 **Os seus agentes à vista** | Cada sessão do Claude Code ou do Codex vira um bonequinho trabalhando na sala do cliente. Quem precisa de você levanta e mostra um "!", e você nunca mais deixa uma sessão parada esperando resposta. |

<br>

## O que ele faz

### ☀️ O seu dia numa tela

A tela **Hoje** abre sozinha na primeira vez que você usa o app no dia, com um card por cliente: o que está atrasado, os lembretes de hoje, as tarefas abertas esquecidas nas notas e o que vem nos próximos dias. Às 08:00, uma notificação de bom dia resume tudo ("Atlas Pagamentos: 2 hoje, 1 atrasado").

**Começar o dia** cria a nota do dia já com os lembretes de hoje e os atrasados, pronta para você anotar.

### 🗂️ Um espaço por cliente

Clique numa área na barra da esquerda (ou **Alt+1**, **Alt+2**…) e o app passa a mostrar só aquela empresa: a árvore de pastas, a busca, o calendário e a tela Hoje. Ele ainda reabre a última nota que você estava usando nela, para você retomar de onde parou.

<p align="center"><img src="docs/area.png" alt="Área Atlas Pagamentos selecionada: só as notas e pendências desse cliente" width="100%"></p>

### ⏰ Lembretes que aparecem na hora

**Ctrl+Alt+L de qualquer programa** abre a caixa de lembrete: escreva, escolha "Em 1 hora" ou "Amanhã 09:00" e volte ao que estava fazendo. Na hora marcada chega uma notificação do Windows, que fica na tela até você ver, com **Concluir**, **Adiar 10 min** e **Adiar 1 h**.

Também dá para escrever direto na nota. Qualquer tarefa com data vira lembrete:

```markdown
- [ ] Mandar o diagrama para o Bruno (@2026-12-02 14:00)
- [ ] Emitir nota fiscal (@2026-12-05 10:00) 🔁 todo mês
```

<p align="center"><img src="docs/lembrete.png" alt="Caixa de novo lembrete com atalhos de horário e escolha do cliente" width="100%"></p>

### 📅 Calendário

O mês inteiro com a cor de cada cliente, os atrasados em vermelho e as próximas repetições já desenhadas. Clique num dia para ver a lista, e clique duas vezes para criar um lembrete nele.

<p align="center"><img src="docs/calendario.png" alt="Calendário do mês com os lembretes coloridos por cliente" width="100%"></p>

### 🎙️ Reuniões, direto na pasta do cliente

Usa o [Granola](https://www.granola.ai) para anotar reuniões? Clique em **Reuniões** na barra lateral, depois em **Conectar** no card do Granola, e entre na sua conta. É só isso. (O Granola é a primeira fonte; a tela já está pronta para outros apps de reunião.)

- Cada reunião vira uma nota em `Reuniões/` da área certa, com quando, quem, o resumo e um link para o Granola.
- Os próximos passos viram tarefas `- [ ]` e aparecem na tela Hoje daquele cliente.
- O Morrow descobre o cliente sozinho: pelo domínio do e-mail dos participantes, pela pasta da reunião no Granola ou pelo nome do cliente no título.
- O que ele não reconhecer vai para **Reuniões a classificar**. Arraste a reunião para a pasta do cliente e ele aprende: as próximas daquela empresa já chegam no lugar certo.
- A sincronização é automática, ao abrir o app e a cada 20 minutos, e nunca duplica uma reunião.

Usa o conector oficial do Granola (MCP), com login no próprio site do Granola: a senha não passa pelo Morrow, e o acesso fica guardado criptografado pelo Windows. No plano gratuito do Granola, chegam as reuniões dos últimos 30 dias, sem a transcrição. Morrow não tem vínculo com o Granola.

### ✅ Issues (Jira, Linear) e PRs (GitHub), por cliente

Cada cliente tem o próprio Jira ou Linear? Clique em **Issues e PRs** na barra lateral, escolha de qual área é a conta e entre no site do Jira ou do Linear. Dá para conectar quantas contas quiser: dois Jiras de empresas diferentes, um Linear de outra, cada um na sua área.

- As issues atribuídas a você aparecem na tela **Hoje** daquele cliente, com o status de agora. As atrasadas e as que vencem hoje vêm primeiro, em vermelho.
- Issue com prazo aparece no **Calendário**, e o resumo da manhã avisa o que vence no dia.
- Um clique cria a nota **Onde parei** da issue (`Cliente/Issues/TSF-123 ….md`), para você anotar o que falta antes de trocar de cliente. No outro clique, ela abre de novo.
- Se uma conta da Atlassian enxerga mais de um site, o Morrow pergunta qual site é de qual cliente.

E os pull requests do **GitHub**, também por cliente:

- Os seus PRs abertos e os que pedem o seu review aparecem na tela Hoje, com o que importa: *pede o seu review*, *CI falhou*, *pediram mudanças*, *conflito*, *aprovado*.
- O PR aparece na linha da issue que ele resolve (pela chave no branch ou no título, como `feat/TSF-123-...`).
- Login por código, como o `gh auth login`: o Morrow mostra um código, você cola no github.com e autoriza. Usa outra conta do GitHub em outra empresa? Conecte de novo com ela.
- Se uma conta serve a mais de um cliente, marque as organizações de cada área (o Morrow já sugere pelo nome).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/issues-prs-escuro.png">
  <img src="docs/issues-prs.png" alt="Tela Hoje de um cliente: issues do Jira com prazo e status, e pull requests do GitHub com o que pede ação" width="100%">
</picture>

<p align="center"><img src="docs/conexoes.png" alt="Caixa Issues e PRs: duas contas do Jira, cada uma numa área, e uma do Linear" width="100%"></p>

O Morrow só lê o Jira, o Linear e o GitHub. A exceção é a opção **Mover issues no quadro** de uma conta do GitHub, desligada até você ligar: com ela, arrastar uma issue no quadro de projeto fecha, reabre ou põe a etiqueta "in progress" nela. Usa os conectores oficiais (MCP) da Atlassian e do Linear e o login por código do GitHub, sempre no site deles, e o acesso fica guardado criptografado pelo Windows. Morrow não tem vínculo com a Atlassian, o Linear nem o GitHub.

### 🚨 Alertas de produção, por cliente

Cada empresa usa uma ferramenta de monitoramento? Clique em **Produção** na barra lateral, escolha a área e entre no **Sentry** ou no **Datadog**. Dá para ter um Sentry numa empresa e um Datadog em outra, ou dois de cada.

- Os alertas aparecem **no topo** do card daquele cliente na tela Hoje, antes de tudo: incidentes e monitores em alerta do Datadog, erros do Sentry atribuídos a você e os novos das últimas 24 horas.
- **Alerta novo vira notificação do Windows** ("Nimbus Logística · Datadog: em alerta"). O Morrow confere a cada 5 minutos, e clicar na notificação abre o alerta.
- Monitores silenciados no Datadog ficam de fora.
- Cada conta tem um **filtro** com a busca da própria ferramenta, para ver só o que é seu: `team:pagamentos` no Datadog, `project:api environment:production` no Sentry.
- No Datadog, escolha a região da conta (US1, US5, EU...) antes de entrar. No Sentry, se a conta enxerga mais de uma organização, o Morrow pergunta qual é de qual área.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/producao-escuro.png">
  <img src="docs/producao.png" alt="Tela Hoje com a seção Produção no topo de cada cliente: erros do Sentry e incidente e monitores do Datadog" width="100%">
</picture>

<p align="center"><img src="docs/producao-conexoes.png" alt="Caixa Produção: uma conta do Sentry e uma do Datadog, cada uma numa área, com filtro" width="100%"></p>

Só leitura: o Morrow nunca resolve, silencia nem muda nada. Usa os conectores oficiais (MCP) do Sentry e do Datadog, com login no site deles, e o acesso fica guardado criptografado pelo Windows. Morrow não tem vínculo com o Sentry nem com o Datadog.

### ✨ Assistente com o seu ChatGPT e o Codex

O Morrow conversa com a conta do ChatGPT que você já paga, sem chave de API, e mostra o limite do seu plano o tempo todo, direto do Codex.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assistente-escuro.png">
  <img src="docs/assistente.png" alt="Assistente do Morrow: conta do ChatGPT conectada, uso do plano Plus na janela de 5 horas e semanal, modelo e áreas liberadas" width="100%">
</picture>

#### Daily e perguntas por cliente

No card de cada cliente na tela Hoje há dois botões:

- **Daily**: monta "Ontem, Hoje e Bloqueios" daquele cliente com as reuniões, notas, lembretes, issues, PRs e alertas. Funciona sem IA, por regras. Com o ChatGPT conectado, **Escrever com o ChatGPT** transforma isso num texto pronto para falar na call ou colar no Slack.
- **Perguntar**: "o que combinamos sobre o prazo da API?". O ChatGPT responde só com as notas, atas e pendências daquela área e diz de qual nota tirou a resposta.

#### Conectar o ChatGPT

Clique em **Assistente**, no rodapé da barra lateral, e em **Continuar com o ChatGPT**. O navegador abre, você entra na sua conta e autoriza. O Morrow usa o **login oficial da OpenAI para apps de código aberto** ("Sign in with ChatGPT"): não tem chave de API, o consumo sai do seu plano (Plus ou Pro) e você acompanha e limita o uso do Morrow nas configurações do ChatGPT. Dá para escolher o modelo no próprio Assistente.

#### O limite do plano, pelo Codex

O bloco do Assistente no rodapé tem um **anel com o logo da OpenAI** que enche conforme o uso da **janela de 5 horas** do seu plano: verde, amarelo a partir de 70% e vermelho a partir de 90%, com o tempo até renovar ao lado. Dentro do Assistente aparecem também a janela **semanal** e o tipo do plano.

Esses números vêm do **Codex** instalado no seu computador (o app do Codex ou a CLI). O Morrow pergunta a ele pelo modo oficial para outros apps, o `codex app-server` (`account/rateLimits/read`): quem lê o limite é o próprio Codex, com o login dele, e o Morrow nunca abre nem copia as credenciais do Codex. Sem o Codex instalado, o Assistente funciona do mesmo jeito, só sem o anel. No Plus, a janela de 5 horas é a mesma para o Codex, o ChatGPT e o Morrow.

#### Privacidade

Cada área precisa ser liberada uma a uma, e todas começam desligadas: só o que é daquela área vai para o ChatGPT, e só quando você pede. Confira o contrato de cada cliente (NDA) antes de ligar. Morrow não tem vínculo com a OpenAI.

### 👾 O Escritório das suas sessões do Claude Code e do Codex

Três sessões de agente abertas, em dois clientes, e uma delas parada há vinte minutos esperando você responder. Normalmente você só descobre quando volta naquela janela. No Morrow você vê na hora: **cada cliente vira uma sala, cada sessão vira alguém trabalhando nela, e quem precisa de você levanta e mostra um "!"**.

<p align="center"><img src="docs/escritorio.gif" alt="Escritório em pixel art com quatro salas, uma por cliente: bonecos digitando nas mesas com balões do que estão fazendo, outros de pé com um ponto de exclamação esperando resposta, uma sessão nova entrando pela porta e outra indo para o sofá; as sessões do Codex usam boné, é noite lá fora, os abajures estão acesos e o gato do escritório passeia pela sala mais movimentada" width="100%"></p>
<p align="center"><sub><i>O Escritório (Ctrl+Shift+O). Clientes e sessões fictícios.</i></sub></p>

- **Na mesa, digitando:** a sessão está trabalhando, e o balão diz no quê: *Editando checkout.ts*, *Rodando um comando*, *Pesquisando na web*. Os subagentes aparecem como ajudantes pequenininhos ao lado.
- **De pé, com "!":** está esperando você. Pode ser uma pergunta, um plano para aprovar ou uma resposta que termina em pergunta. Passe o mouse para ler, e o número na barra lateral conta quantas são.
- **No sofá:** parou há pouco. Sessão nova entra pela porta; sessão que some sai por ela.
- **Um clique** abre a sessão: a pasta, a branch, o seu último pedido, onde o agente parou e os pull requests.
- **Claude Code e Codex juntos:** os bonecos de boné são sessões do Codex. Vale para o app desktop, o terminal e a extensão do VS Code de cada um, porque o Morrow lê os arquivos que eles gravam no computador.

As mesmas sessões aparecem no cartão de cada cliente na tela **Hoje**, com as que esperam você em primeiro lugar. Nas áreas com a IA ligada, elas entram na daily. E, se quiser, cada sessão mantém uma nota **Onde parei** na pasta do cliente.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/claude-hoje-escuro.png">
  <img src="docs/claude-hoje.png" alt="Tela Hoje com a seção Claude em cada cliente: sessões esperando você no topo, com a pergunta, e as que estão trabalhando ou paradas" width="100%">
</picture>

Para ligar, clique em **Sessões dos agentes**, em Conexões, ligue o Claude Code, o Codex ou os dois, e diga qual pasta é de qual cliente (uma pasta vale para as subpastas e os worktrees). Só leitura e só no seu computador: o Morrow lê o que o Claude Code e o Codex gravam, nunca muda nada e não manda nada para fora. Senhas, tokens e chaves que aparecem nas conversas ficam escondidos, e desligar apaga o que ele guardou.

Curioso para ver como funciona por dentro? [Uma página com a sala animada, registro por registro](https://lucasfbb.github.io/morrow/explainers/escritorio.html) ([in English](https://lucasfbb.github.io/morrow/explainers/office.html)).

### 🔌 O seu Claude preenche o Morrow

O Morrow traz um **servidor MCP** local: o Claude consulta as suas notas e, quando aparece algo que vale guardar, anota sozinho. "Combinei com a Ana de mandar a proposta na quinta" vira um lembrete na área do cliente certo, sem você abrir o app. Funciona mesmo com o Morrow fechado.

1. Na barra lateral, clique em **Claude** e em **Conectar**. O Morrow se adiciona ao Claude Code. Para o Claude Desktop, o Cursor e outros apps, use **Copiar a configuração**.
2. Na mesma tela, escolha o que ele pode fazer em cada área: **Desligada**, **Só ler** ou **Ler e escrever**. Todas começam desligadas.
3. Abra uma conversa nova no Claude. Na primeira vez que ele usar cada ferramenta, o próprio Claude pede a sua permissão; escolha lembrar para ele não perguntar de novo.

Ele lê as notas, tarefas, lembretes e atas das áreas liberadas, cria notas, tarefas e lembretes, escreve no diário, conclui tarefas e edita trechos. **Nunca apaga, move ou renomeia notas.** Tudo o que ele mudou aparece na mesma tela, com o texto de antes quando ele edita. O que o Claude lê vai para a Anthropic: confira o contrato do cliente (NDA) antes de liberar a área.

### ✍️ Um editor que não atrapalha

Markdown com cor enquanto você escreve, e a leitura formatada ao lado, com a rolagem sincronizada. Caixinhas que se marcam com um clique, blocos de código com cor, tabelas, imagens coladas com Ctrl+V e links `[[entre notas]]` no estilo do Obsidian.

<p align="center"><img src="docs/editor.png" alt="Nota de reunião aberta lado a lado: Markdown à esquerda, leitura formatada à direita" width="100%"></p>

### E mais

- **Avisa quando há versão nova**: aparece "Nova versão x.y" no rodapé com o que mudou. Só baixa se você clicar em "Baixar e instalar", e reinicia já na versão nova.
- **Temas**: além do claro e do escuro, 16 paletas conhecidas de editores de código: One Dark Pro, Dracula, GitHub (claro e escuro), Tokyo Night, Catppuccin (Mocha e Latte), Nord, Gruvbox, Solarized, Monokai, Rosé Pine e Night Owl. Clique no ícone de tema no rodapé da barra lateral e passe o mouse para ver cada um no app.
- **Salva sozinho** enquanto você escreve. Nada de Ctrl+S.
- **Ctrl+P** abre qualquer nota pelo nome. **Ctrl+Shift+F** busca um texto em todas as notas e abre direto na linha.
- **Tema claro, escuro** ou igual ao Windows, e corretor ortográfico em português.
- **Em português ou inglês**: o app segue o idioma do Windows. Para trocar, use a caixa **Tema e idioma** (botão de tema no rodapé da barra lateral) ou **Exibir → Idioma**.
- Fica no **ícone perto do relógio** para continuar avisando com a janela fechada, e pode abrir junto com o Windows.
- Abre um **cofre do Obsidian** direto, e os `.md` do Windows pelo "Abrir com".
- Percebe quando outro programa muda uma nota e recarrega na hora.

<br>

## Para devs PJ com vários clientes

O app nasceu deste problema: trabalhar para três empresas ao mesmo tempo, cada uma com o próprio Jira, as próprias reuniões e os próprios ambientes. Este é o jeito de usar que mais funciona.

### 1. Uma área por cliente, mais uma pessoal

Crie uma área para cada empresa pelo **+** da barra à esquerda, e uma área **Pessoal** para a vida fora do trabalho e a parte de PJ: impostos, notas fiscais e contas. Se você já tem uma pasta por cliente, clique nela com o botão direito → **Transformar em área**. Cada área pode ter uma imagem, como o logo da empresa, que aparece na barra no lugar das iniciais: botão direito na área → **Editar nome, cor e imagem…**.

```text
Notas/
├── Atlas Pagamentos/        ← área (azul)
│   ├── Lembretes.md         ← criados pelo Ctrl+Alt+L com essa área escolhida
│   ├── Diário/2026-12-01.md ← "Começar o dia"
│   ├── Projetos/
│   ├── Reuniões/
│   └── Como rodar o projeto.md
├── Nimbus Logística/        ← área (laranja)
├── Vértice Saúde/           ← área (verde)
└── Pessoal/                 ← área (rosa): nota fiscal, DAS, contas
```

### 2. A rotina

| Quando | O que fazer |
| :--- | :--- |
| **De manhã** | Abra a tela Hoje (ou clique na notificação das 08:00). Veja os alertas de produção, o que venceu em cada cliente, as issues com prazo e os PRs que pedem o seu review, e clique em **Começar o dia**. |
| **Ao trocar de cliente** | **Alt+número**. A árvore, a busca e o calendário passam a mostrar só aquela empresa. |
| **No meio de outra coisa** | **Ctrl+Alt+L**, escreva e escolha o horário. Dez segundos e você volta ao que estava fazendo. |
| **Numa reunião** | Anote as tarefas como `- [ ] ...` na própria nota. Elas aparecem no card daquele cliente na tela Hoje. Usa o Granola? A ata chega sozinha na pasta do cliente, com os próximos passos como tarefas. |
| **No fim do dia** | Escreva na nota do dia onde parou em cada cliente, ou na nota **Onde parei** de cada issue. É o que mais ajuda a retomar depois. |

### 3. Modelos para copiar

<details>
<summary><b>Lembretes fixos de PJ</b> (cole no <code>Lembretes.md</code> da área Pessoal)</summary>

```markdown
- [ ] Emitir nota fiscal da Atlas (@2026-12-05 10:00) 🔁 todo mês
- [ ] Emitir nota fiscal da Nimbus (@2026-12-05 10:00) 🔁 todo mês
- [ ] Pagar o DAS (@2026-12-20 09:00) 🔁 todo mês
- [ ] Mandar relatório de horas (@2026-12-29 17:00) 🔁 todo mês
- [ ] Renovar o certificado digital (@2027-06-01) 🔁 todo ano
```
</details>

<details>
<summary><b>Nota de reunião</b></summary>

```markdown
# Planning da sprint

**Quem:** Ana (PO), Bruno, eu

## Decidido
- A API nova de cobrança sai atrás de uma flag

## Comigo
- [ ] Estimar a task do webhook
- [ ] Mandar o diagrama para o Bruno (@2026-12-02 14:00)

## Dúvidas em aberto
- Quem aprova o deploy em produção?
```
</details>

<details>
<summary><b>Onde parei</b> (para retomar uma task sem reler tudo)</summary>

```markdown
# Webhook de pagamentos

**Card:** PAY-123 · **Branch:** feature/webhook-retry · **PR:** #45

## Onde parei
- Retry funcionando em dev; falta o teste de timeout

## Próximo passo
- [ ] Escrever o teste de timeout
- [ ] Pedir review

## Contexto que eu vou esquecer
- O ambiente de dev precisa da VPN ligada
```
</details>

### 4. Cuidados com dados de cliente

- **Não guarde senhas, tokens nem chaves nas notas.** São arquivos de texto puro, que vão junto em qualquer backup ou sincronização. Use um gerenciador de senhas e anote só *onde* está o acesso.
- **Confira o contrato antes de sincronizar a pasta numa nuvem.** Muitos clientes têm cláusula de confidencialidade. O app em si não manda nada para fora do seu computador.
- **As integrações guardam uma cópia local.** As atas do Granola viram notas, e a lista de issues, PRs e alertas fica em `.morrow/issues.json`, dentro da pasta de notas. Se a pasta vai para alguma nuvem, isso vai junto. Os logins ficam fora dela, criptografados pelo Windows.

<br>

## Instalar

1. Baixe o `Morrow-Setup-x.y.z.exe` na [página de versões](https://github.com/lucasfbb/morrow/releases/latest).
2. Abra o instalador. Como ele ainda não tem assinatura digital, o Windows mostra **"O Windows protegeu o computador"**: clique em **Mais informações → Executar assim mesmo**.
3. Na primeira abertura, escolha a pasta das notas. Pode ser uma nova ("Criar a pasta Morrow na sua pasta de usuário", que fica em `C:\Users\<você>\Morrow`) ou uma que você já usa.
4. Opcional: clique no ícone do Morrow perto do relógio com o botão direito e ligue **Abrir junto com o Windows**, para não perder nenhum aviso.

Para atualizar, instale a versão nova por cima. As notas e as configurações continuam onde estão.

<br>

## Guia rápido

<details>
<summary><b>Atalhos de teclado</b></summary>

| Atalho | O que faz |
| :--- | :--- |
| **Ctrl+Alt+L** | Novo lembrete, **de qualquer programa** |
| Ctrl+Shift+H | Tela Hoje |
| Ctrl+Shift+C | Calendário |
| Ctrl+Shift+O | Escritório (sessões do Claude Code e do Codex em pixel art) |
| Ctrl+Shift+L | Novo lembrete (dentro do app) |
| Alt+1…9 / Alt+0 | Trocar de cliente / ver todos |
| Ctrl+N / Ctrl+Shift+N | Nova nota / nova pasta |
| Ctrl+P | Abrir nota pelo nome |
| Ctrl+Shift+F | Buscar em todas as notas |
| Ctrl+F | Procurar e substituir na nota |
| Ctrl+E / Ctrl+Shift+E | Alternar leitura / lado a lado |
| Ctrl+B, Ctrl+I, Ctrl+K | Negrito, itálico, link |
| Ctrl+\ | Mostrar ou esconder a barra lateral |
| F2 | Renomear a nota aberta |
| Ctrl+O | Abrir outra pasta de notas |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom |
</details>

<details>
<summary><b>Como escrever um lembrete</b></summary>

Qualquer linha de tarefa com `(@data hora)`, em qualquer nota:

```markdown
- [ ] Ligar pro dentista (@2026-12-02 14:30)
- [ ] Renovar a CNH (@2026-12-07)
- [ ] Daily do time (@2026-12-02 09:30) 🔁 dias úteis
```

- Sem hora, o aviso sai às **09:00**.
- Repetições: `🔁 todo dia`, `🔁 dias úteis`, `🔁 toda semana`, `🔁 todo mês`, `🔁 todo ano`. Depois de avisar, a data da linha avança sozinha para a próxima vez.
- Marcar a caixinha (`- [x]`) conclui o lembrete.
- Se o computador estava desligado na hora, o aviso sai quando o app abrir, desde que tenha sido nas últimas 24 horas. Os mais antigos aparecem como atrasados.
- Tarefas **sem** data (`- [ ] ...`) aparecem na tela Hoje como "tarefas abertas", com um botão para dar uma data.
</details>

<details>
<summary><b>Onde fica cada coisa</b></summary>

- **Notas, tarefas e lembretes:** nos seus arquivos `.md`, na pasta que você escolheu.
- **Lembretes criados pelo app:** no `Lembretes.md` da área escolhida.
- **Notas do dia:** em `Diário/AAAA-MM-DD.md` dentro da área.
- **Imagens coladas:** numa pasta `anexos/` ao lado da nota.
- **Lista de áreas:** em `.morrow/areas.json`, dentro da pasta de notas, para ir junto se você sincronizar.
- **Imagens das áreas:** em `.morrow/icons/`, reduzidas para no máximo 256 px.
- **Preferências do app** (tema, tamanho da janela, estado dos avisos): em `%APPDATA%\Morrow`.
</details>

<br>

## Perguntas frequentes

<details>
<summary><b>É grátis mesmo?</b></summary>

Sim. É código aberto sob a licença MIT: pode usar, modificar e distribuir. Não tem conta, anúncio nem versão paga.
</details>

<details>
<summary><b>Meus dados vão para algum servidor?</b></summary>

As suas notas, não. O app só lê e escreve arquivos na pasta que você escolheu, e não existe servidor do Morrow. Se quiser as notas em outro computador, sincronize a pasta com o serviço que preferir (OneDrive, Google Drive, Syncthing, Git).

A única conversa com a internet é com as integrações que você mesmo conectar (Granola, Jira, Linear, GitHub, Sentry, Datadog): o Morrow busca nelas as suas reuniões, issues, PRs e alertas, direto do seu computador, e nunca envia as suas notas para elas.

A exceção é o **Assistente**, se você conectar o ChatGPT: quando você pede uma daily ou faz uma pergunta numa área que você liberou, as notas e pendências daquela área vão para a OpenAI para gerar a resposta. Áreas não liberadas nunca são enviadas.

O mesmo vale para o **Claude**, se você conectar: ele só lê as áreas que você liberar para ele, e o que ele lê vai para a Anthropic.
</details>

<details>
<summary><b>Funciona com o meu cofre do Obsidian?</b></summary>

Funciona. Escolha a pasta do cofre na primeira abertura. Links `[[Nota]]`, `[[Nota|apelido]]` e `![[imagem.png]]` são entendidos, e as pastas `.obsidian` e `.trash` ficam escondidas. A sintaxe dos lembretes é a mesma do plugin [Reminder](https://github.com/uphy/obsidian-reminder) do Obsidian, então eles funcionam nos dois.
</details>

<details>
<summary><b>Tem versão para celular?</b></summary>

Ainda não. Enquanto isso, dá para sincronizar a pasta de notas e usar o Obsidian no celular com o plugin Reminder: os mesmos lembretes aparecem lá.
</details>

<details>
<summary><b>E para Mac ou Linux?</b></summary>

Por enquanto só Windows. O app é feito em Electron, então portar é possível, mas ainda não foi feito nem testado.
</details>

<details>
<summary><b>Por que o Windows diz que o app pode ser perigoso?</b></summary>

Porque o instalador não tem assinatura digital, que é paga. O código está todo aqui, e o instalador de cada versão é gerado pelo GitHub Actions a partir dele (veja `.github/workflows/release.yml`). Se preferir, compile você mesmo.
</details>

<br>

## Compilar a partir do código

Precisa do [Node.js](https://nodejs.org/) 20 ou mais novo.

```powershell
git clone https://github.com/lucasfbb/morrow.git
cd morrow
npm install
npm start          # roda o app
npm run dist       # gera o instalador em release/
```

<details>
<summary><b>Como o código está organizado</b></summary>

| Pasta | Papel |
| :--- | :--- |
| `src/main/` | Processo principal do Electron, um módulo por assunto: pasta de notas, arquivos, áreas, lembretes, integrações, atualização, janela, bandeja e menus. |
| `src/core/` | Lógica pura, sem Electron e sem rede: lembretes, idiomas, leitura das respostas das integrações. Tem testes em `test/core/`. |
| `src/integrations/` | Rede e login: Granola, Jira, Linear, GitHub, Sentry, Datadog e ChatGPT. Só leitura, menos mover issues do GitHub quando a conta deixa. |
| `src/renderer/` | A janela: editor (CodeMirror 6), leitura (markdown-it + DOMPurify), Hoje, calendário, áreas e diálogos, em módulos. Os estilos ficam em `src/renderer/styles/`. |
| `scripts/` | Build (esbuild), checagens (`npm run check`), notas de release, assets da marca (`npm run icon`) e fontes (`npm run fonts`). |

O mapa completo, arquivo por arquivo, está em [`docs/architecture.md`](docs/architecture.md). `npm test` roda os testes e `npm run check` confere traduções e imports.

**Teste sem clicar:** `NOTAS_USERDATA=<pasta> NOTAS_SMOKE=<roteiro.json> npx electron .` abre a janela fora da tela, executa os passos `{ "js": "...", "wait": 500, "shot": "print.png" }` e tira prints. Só funciona fora do instalador. Os prints deste README foram feitos assim.
</details>

<br>

## Contribuir

Issues e pull requests são bem-vindos, em português ou em inglês. Antes do primeiro PR, leia o [**CONTRIBUTING.md**](CONTRIBUTING.md): como rodar o app, as regras do projeto e o que conferir antes de abrir o PR. Encontrou um problema ou tem uma ideia? [Abra uma issue](https://github.com/lucasfbb/morrow/issues/new/choose); para mudanças grandes, combine na issue antes de começar. Falha de segurança vai em particular, pelo [SECURITY.md](SECURITY.md).

Mexendo na interface? Siga o [`DESIGN.md`](DESIGN.md): tokens, componentes, acessibilidade e uso do logo. Usa um agente de IA (Claude Code, Codex)? O [`AGENTS.md`](AGENTS.md) já aponta para ele.

## Licença

Morrow não tem vínculo com o Obsidian; o nome Obsidian aparece só como comparação.

[MIT](LICENSE). Use, modifique e distribua à vontade.
