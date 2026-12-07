<div align="center">

<img src="docs/brand/marketing/github_social_preview_1200x630.png" alt="Morrow — Your day, in focus. Markdown notes, tasks and reminders per client. Open source, Windows." width="100%">

# Morrow

### Organize today. Plan tomorrow.

[Português](README.md) · **English**

Inspired by Obsidian and simplified to what matters day to day when you work for several clients: Markdown notes, tasks, reminders that show up at the right time and a screen that shows your day split by company. If you want, it also brings in each client's Granola meetings, Jira and Linear issues, GitHub PRs and Sentry and Datadog production alerts. And if you work with Claude Code or Codex, it shows every session at work in a pixel-art office.<br>
**Free, open source, no account and no cloud. For Windows.**

[![Latest version](https://img.shields.io/github/v/release/lucasfbb/morrow?label=version&color=895eee)](https://github.com/lucasfbb/morrow/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/lucasfbb/morrow/total?label=downloads&color=30a46c)](https://github.com/lucasfbb/morrow/releases)
[![MIT License](https://img.shields.io/github/license/lucasfbb/morrow?label=license&color=f76b15)](LICENSE)
![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20and%2011-0090ff)

<a href="https://github.com/lucasfbb/morrow/releases/latest"><img src="https://img.shields.io/badge/%E2%AC%87%20Download%20for%20Windows-free-895eee?style=for-the-badge" alt="Download for Windows" height="44"></a>

[Features](#what-it-does) · [What's new](CHANGELOG.md) · [ChatGPT and Codex](#-assistant-with-your-chatgpt-and-codex) · [Agent Office](#-the-office-for-your-claude-code-and-codex-sessions) · [For freelance devs](#for-freelance-devs-with-several-clients) · [FAQ](#faq) · [Build](#build-from-source)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hoje-escuro.png">
  <img src="docs/hoje.png" alt="Today screen: overdue items, today's reminders and open tasks split by client" width="100%">
</picture>

<sub><i>The Today screen, which opens on its own in the morning. Fictional clients.</i></sub>

<sub><i>The screenshots show the Portuguese interface. Morrow is also available in English: it follows your system language, and you can switch it in the Theme and language dialog (theme button in the sidebar footer) or under View → Language.</i></sub>

</div>

<br>

## Why another notes app?

Because when you work for several companies at once, things get lost along the way: the task agreed on a call, the "I'll look into it later", the day to issue the invoice. Notes apps keep everything but don't remind you of anything. Task apps remind you but live far from your notes. And powerful tools like Obsidian do all of this with plugins, as long as you build and maintain your own system.

**Morrow** brings the two together, around five ideas:

| | |
| :--- | :--- |
| 🗂️ **Each client in its own corner** | One area per company, with its own color and shortcut. Switch client, switch everything: notes, search, calendar and pending items. |
| ⏰ **It reminds you** | Wrote a task with a date in any note? It becomes a reminder, with a Windows notification at the set time. |
| 📄 **Your files are yours** | Everything is plain `.md` in a folder on your computer. Open it in VS Code, Obsidian, Git. Nothing goes to the cloud. |
| 🔌 **Pulls the rest into one place** | Granola meetings, Jira and Linear issues, GitHub PRs and Sentry and Datadog alerts show up on each client's card. Connect with a sign-in, no API key. And, if you want, your ChatGPT plan writes each client's daily. |
| 👾 **Your agents in plain sight** | Each Claude Code or Codex session becomes a little character working in the client's room. The ones that need you stand up and show a "!", so no session sits idle waiting for an answer again. |

<br>

## What it does

### ☀️ Your day on one screen

The **Today** screen opens on its own the first time you use the app each day, with one card per client: what is overdue, today's reminders, open tasks forgotten in your notes and what's coming in the next few days. At 08:00, a good-morning notification sums it all up ("Atlas Pagamentos: 2 today, 1 overdue").

**Start the day** creates the daily note already filled with today's and overdue reminders, ready for you to write in.

### 🗂️ A space per client

Click an area in the left bar (or **Alt+1**, **Alt+2**…) and the app shows only that company: the folder tree, search, calendar and the Today screen. It also reopens the last note you were using there, so you pick up where you left off.

<p align="center"><img src="docs/area.png" alt="Atlas Pagamentos area selected: only this client's notes and pending items" width="100%"></p>

### ⏰ Reminders that show up on time

**Ctrl+Alt+L from any program** opens the reminder box: type it, pick "In 1 hour" or "Tomorrow 09:00" and get back to what you were doing. At the set time a Windows notification arrives and stays on screen until you see it, with **Complete**, **Snooze 10 min** and **Snooze 1 h**.

You can also write it straight in a note. Any task with a date becomes a reminder:

```markdown
- [ ] Send the diagram to Bruno (@2026-12-02 14:00)
- [ ] Issue the invoice (@2026-12-05 10:00) 🔁 every month
```

<p align="center"><img src="docs/lembrete.png" alt="New reminder box with time shortcuts and client picker" width="100%"></p>

### 📅 Calendar

The whole month with each client's color, overdue items in red and upcoming recurrences already drawn. Click a day to see its list, and double-click to create a reminder on it.

<p align="center"><img src="docs/calendario.png" alt="Month calendar with reminders colored by client" width="100%"></p>

### 🎙️ Meetings, straight into the client's folder

Use [Granola](https://www.granola.ai) to take meeting notes? Click **Meetings** in the sidebar, then **Connect** on the Granola card, and sign in to your account. That's it. (Granola is the first source; the screen is ready for other meeting apps.)

- Each meeting becomes a note in the right area's `Reuniões/` (meetings) folder, with when, who, the summary and a link to Granola.
- Next steps become `- [ ]` tasks and show up on that client's Today screen.
- Morrow figures out the client on its own: from the participants' email domain, the meeting's folder in Granola or the client's name in the title.
- Whatever it doesn't recognize goes to **Reuniões a classificar** (meetings to sort). Drag the meeting into the client's folder and it learns: the next ones from that company arrive in the right place.
- Syncing is automatic, when the app opens and every 20 minutes, and it never duplicates a meeting.

It uses Granola's official connector (MCP), with sign-in on Granola's own site: your password never goes through Morrow, and the access is stored encrypted by Windows. On Granola's free plan, you get meetings from the last 30 days, without the transcript. Morrow is not affiliated with Granola.

### ✅ Issues (Jira, Linear) and PRs (GitHub), per client

Each client has its own Jira or Linear? Click **Issues and PRs** in the sidebar, choose which area the account belongs to and sign in on the Jira or Linear site. You can connect as many accounts as you want: two Jiras from different companies, a Linear from another, each in its own area.

- Issues assigned to you show up on that client's **Today** screen, with their current status. Overdue ones and those due today come first, in red.
- Issues with a due date show up in the **Calendar**, and the morning summary tells you what's due that day.
- One click creates the issue's **Where I left off** note (`Client/Issues/TSF-123 ….md`), so you can write down what's left before switching clients. Click again and it opens.
- If an Atlassian account sees more than one site, Morrow asks which site belongs to which client.

And **GitHub** pull requests, also per client:

- Your open PRs and the ones asking for your review show up on the Today screen, with what matters: *needs your review*, *CI failed*, *changes requested*, *conflict*, *approved*.
- A PR shows up on the row of the issue it resolves (from the key in the branch or title, like `feat/TSF-123-...`).
- Sign-in by code, like `gh auth login`: Morrow shows a code, you paste it on github.com and authorize. Use another GitHub account at another company? Connect again with it.
- If one account serves more than one client, tick each area's organizations (Morrow suggests them by name).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/issues-prs-escuro.png">
  <img src="docs/issues-prs.png" alt="A client's Today screen: Jira issues with due date and status, and GitHub pull requests with what needs action" width="100%">
</picture>

<p align="center"><img src="docs/conexoes.png" alt="Issues and PRs box: two Jira accounts, each in an area, and one Linear account" width="100%"></p>

Morrow only reads Jira, Linear and GitHub. The exception is the **Move issues on the board** option of a GitHub account, off until you turn it on: with it, dragging an issue on the project board closes it, reopens it or adds the "in progress" label. It uses the official connectors (MCP) from Atlassian and Linear and GitHub's sign-in by code, always on their sites, and the access is stored encrypted by Windows. Morrow is not affiliated with Atlassian, Linear or GitHub.

### 🚨 Production alerts, per client

Each company uses a different monitoring tool? Click **Production** in the sidebar, choose the area and sign in to **Sentry** or **Datadog**. You can have Sentry at one company and Datadog at another, or two of each.

- Alerts show up **at the top** of that client's card on the Today screen, before everything else: Datadog incidents and alerting monitors, Sentry errors assigned to you and new ones from the last 24 hours.
- **A new alert becomes a Windows notification** ("Nimbus Logística · Datadog: alerting"). Morrow checks every 5 minutes, and clicking the notification opens the alert.
- Monitors muted in Datadog are left out.
- Each account has a **filter** with the tool's own search syntax, so you only see what's yours: `team:pagamentos` in Datadog, `project:api environment:production` in Sentry.
- In Datadog, pick the account's region (US1, US5, EU...) before signing in. In Sentry, if the account sees more than one organization, Morrow asks which belongs to which area.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/producao-escuro.png">
  <img src="docs/producao.png" alt="Today screen with the Production section at the top of each client: Sentry errors and a Datadog incident and monitors" width="100%">
</picture>

<p align="center"><img src="docs/producao-conexoes.png" alt="Production box: one Sentry account and one Datadog account, each in an area, with a filter" width="100%"></p>

Read-only: Morrow never resolves, mutes or changes anything. It uses the official connectors (MCP) from Sentry and Datadog, with sign-in on their sites, and the access is stored encrypted by Windows. Morrow is not affiliated with Sentry or Datadog.

### ✨ Assistant with your ChatGPT and Codex

Morrow talks to the ChatGPT account you already pay for, with no API key, and shows your plan's limit all the time, straight from Codex.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assistente-escuro.png">
  <img src="docs/assistente.png" alt="Morrow Assistant: ChatGPT account connected, Plus plan usage in the 5-hour and weekly windows, model and enabled areas" width="100%">
</picture>

#### Daily and questions per client

Each client's card on the Today screen has two buttons:

- **Daily**: puts together that client's "Yesterday, Today and Blockers" from meetings, notes, reminders, issues, PRs and alerts. It works without AI, using rules. With ChatGPT connected, **Write with ChatGPT** turns it into text ready to say on the call or paste into Slack.
- **Ask**: "what did we agree on about the API deadline?". ChatGPT answers using only that area's notes, minutes and pending items, and tells you which note the answer came from.

#### Connecting ChatGPT

Click **Assistant**, in the sidebar footer, then **Continue with ChatGPT**. The browser opens, you sign in to your account and authorize. Morrow uses **OpenAI's official sign-in for open-source apps** ("Sign in with ChatGPT"): there is no API key, usage comes out of your plan (Plus or Pro) and you can track and limit Morrow's usage in ChatGPT's settings. You can pick the model in the Assistant itself.

#### Your plan's limit, through Codex

The Assistant block in the footer has a **ring with the OpenAI logo** that fills up with usage of your plan's **5-hour window**: green, yellow from 70% and red from 90%, with the time until it resets next to it. Inside the Assistant you also see the **weekly** window and the plan type.

These numbers come from **Codex** installed on your computer (the Codex app or the CLI). Morrow asks it through the official mode for other apps, `codex app-server` (`account/rateLimits/read`): Codex itself reads the limit, with its own sign-in, and Morrow never opens or copies Codex's credentials. Without Codex installed, the Assistant works just the same, only without the ring. On Plus, the 5-hour window is shared by Codex, ChatGPT and Morrow.

#### Privacy

Each area has to be enabled one by one, and all start disabled: only what belongs to that area goes to ChatGPT, and only when you ask. Check each client's contract (NDA) before turning it on. Morrow is not affiliated with OpenAI.

### 👾 The Office for your Claude Code and Codex sessions

Three agent sessions open across two clients, and one of them has been waiting twenty minutes for your answer. Usually you only find out when you go back to that window. In Morrow you see it right away: **each client becomes a room, each session becomes someone working in it, and the ones that need you stand up and show a "!"**.

<p align="center"><img src="docs/escritorio-en.gif" alt="Pixel-art office with four rooms, one per client: characters typing at desks with bubbles saying what they are doing, others standing with an exclamation mark waiting for an answer, a new session walking in through the door and another heading to the sofa; Codex sessions wear caps, it is night outside, the floor lamps are on and the office cat wanders around the busiest room" width="100%"></p>
<p align="center"><sub><i>The Office (Ctrl+Shift+O). Fictitious clients and sessions.</i></sub></p>

- **At a desk, typing:** the session is working, and the bubble says on what: *Editing checkout.ts*, *Running a command*, *Searching the web*. Subagents show up as tiny helpers beside it.
- **Standing, with a "!":** it is waiting for you. A question, a plan to approve or a reply that ends in a question. Hover to read it; the sidebar badge counts how many.
- **On the sofa:** it stopped a little while ago. New sessions walk in through the door; sessions that go away walk out of it.
- **One click** opens the session: folder, branch, your last request, where the agent left off and its pull requests.
- **Claude Code and Codex together:** the characters in a cap are Codex sessions. It works with the desktop app, the terminal and the VS Code extension of each, because Morrow reads the files they write on your computer.

The same sessions show on each client's card in **Today**, the ones waiting for you first. In areas where the AI is on, they go into the daily. And if you want, each session keeps a **Where I left off** note in the client's folder.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/claude-hoje-escuro.png">
  <img src="docs/claude-hoje.png" alt="Today screen with a Claude section in each client: sessions waiting for you on top, with their question, then the ones working or stopped" width="100%">
</picture>

To turn it on, click **Agent sessions** under Connections, turn on Claude Code, Codex or both, and tell Morrow which folder belongs to which client (a folder covers its subfolders and worktrees). Read-only and only on your computer: Morrow reads what Claude Code and Codex write, never changes anything and sends nothing out. Passwords, tokens and keys that show up in the conversations are hidden, and turning it off deletes what it kept.

Curious how it works inside? [A page with the animated room, one record at a time](https://lucasfbb.github.io/morrow/explainers/office.html) ([em português](https://lucasfbb.github.io/morrow/explainers/escritorio.html)).

### 🔌 Your Claude fills in Morrow

Morrow ships a local **MCP server**: Claude looks things up in your notes and, when something worth keeping comes up, writes it down on its own. "I told Ana I'd send the proposal on Thursday" becomes a reminder in the right client's area, without you opening the app. It works even with Morrow closed.

1. In the sidebar, click **Claude**, then **Connect**. Morrow adds itself to Claude Code. For Claude Desktop, Cursor and other apps, use **Copy the configuration**.
2. On the same screen, choose what it can do in each area: **Off**, **Read only** or **Read and write**. All areas start off.
3. Open a new conversation in Claude. The first time it uses each tool, Claude itself asks for your permission; choose to remember so it doesn't ask again.

It reads the notes, tasks, reminders and minutes of the areas you share, creates notes, tasks and reminders, writes in the daily note, completes tasks and edits passages. **It never deletes, moves or renames notes.** Everything it changed shows up on the same screen, with the previous text when it edits. What Claude reads goes to Anthropic: check the client's contract (NDA) before sharing the area.

### ✍️ An editor that stays out of the way

Markdown with color as you type, and the formatted reading view alongside, with synchronized scrolling. Checkboxes you tick with a click, colored code blocks, tables, images pasted with Ctrl+V and `[[links between notes]]` Obsidian style.

<p align="center"><img src="docs/editor.png" alt="Meeting note open side by side: Markdown on the left, formatted reading view on the right" width="100%"></p>

### And more

- **Tells you when there's a new version**: "New version x.y" shows up in the footer with what changed. It only downloads if you click "Download and install", and restarts right into the new version.
- **Themes**: besides light and dark, 16 well-known code editor palettes: One Dark Pro, Dracula, GitHub (light and dark), Tokyo Night, Catppuccin (Mocha and Latte), Nord, Gruvbox, Solarized, Monokai, Rosé Pine and Night Owl. Click the theme icon in the sidebar footer and hover to preview each one in the app.
- **Saves on its own** as you type. No Ctrl+S.
- **Ctrl+P** opens any note by name. **Ctrl+Shift+F** searches for text across all notes and opens right at the line.
- **Light, dark** or Windows-matching theme, and Portuguese and English spell checking.
- **In English or Portuguese**: the app follows the Windows language. To switch, use the **Theme and language** dialog (theme button in the sidebar footer) or **View → Language**.
- Stays in the **icon near the clock** to keep reminding you with the window closed, and can start with Windows.
- Opens an **Obsidian vault** directly, and Windows `.md` files through "Open with".
- Notices when another program changes a note and reloads it right away.

<br>

## For freelance devs with several clients

The app was born from this problem: working for three companies at the same time, each with its own Jira, its own meetings and its own environments. This is the way of using it that works best.

### 1. One area per client, plus a personal one

Create an area for each company with the **+** in the left bar, and a **Personal** area for life outside work and the freelance admin side: taxes, invoices and bills. If you already have a folder per client, right-click it → **Turn into area**. Each area can have an image, like the company logo, which shows in the bar instead of the initials: right-click the area → **Edit name, color and image…**.

```text
Notes/
├── Atlas Pagamentos/        ← area (blue)
│   ├── Lembretes.md         ← created by Ctrl+Alt+L with this area selected
│   ├── Diário/2026-12-01.md ← "Start the day"
│   ├── Projects/
│   ├── Reuniões/            ← Granola meetings
│   └── How to run the project.md
├── Nimbus Logística/        ← area (orange)
├── Vértice Saúde/           ← area (green)
└── Personal/                ← area (pink): invoices, taxes, bills
```

### 2. The routine

| When | What to do |
| :--- | :--- |
| **In the morning** | Open the Today screen (or click the 08:00 notification). Check production alerts, what's due for each client, issues with a due date and PRs asking for your review, and click **Start the day**. |
| **When switching clients** | **Alt+number**. The tree, search and calendar now show only that company. |
| **In the middle of something else** | **Ctrl+Alt+L**, type and pick the time. Ten seconds and you're back to what you were doing. |
| **In a meeting** | Write tasks as `- [ ] ...` in the note itself. They show up on that client's card on the Today screen. Use Granola? The minutes land in the client's folder on their own, with next steps as tasks. |
| **At the end of the day** | Write in the daily note where you left off with each client, or in each issue's **Where I left off** note. It's what helps the most when picking things back up. |

### 3. Templates to copy

<details>
<summary><b>Recurring freelance reminders</b> (paste into the <code>Lembretes.md</code> of the Personal area)</summary>

```markdown
- [ ] Issue the Atlas invoice (@2026-12-05 10:00) 🔁 every month
- [ ] Issue the Nimbus invoice (@2026-12-05 10:00) 🔁 every month
- [ ] Pay the monthly tax (@2026-12-20 09:00) 🔁 every month
- [ ] Send the hours report (@2026-12-29 17:00) 🔁 every month
- [ ] Renew the digital certificate (@2027-06-01) 🔁 every year
```
</details>

<details>
<summary><b>Meeting note</b></summary>

```markdown
# Sprint planning

**Who:** Ana (PO), Bruno, me

## Decided
- The new billing API ships behind a flag

## On me
- [ ] Estimate the webhook task
- [ ] Send the diagram to Bruno (@2026-12-02 14:00)

## Open questions
- Who approves the production deploy?
```
</details>

<details>
<summary><b>Where I left off</b> (to resume a task without rereading everything)</summary>

```markdown
# Payments webhook

**Card:** PAY-123 · **Branch:** feature/webhook-retry · **PR:** #45

## Where I left off
- Retry working in dev; the timeout test is missing

## Next step
- [ ] Write the timeout test
- [ ] Ask for review

## Context I'm going to forget
- The dev environment needs the VPN on
```
</details>

### 4. Care with client data

- **Don't keep passwords, tokens or keys in your notes.** They are plain text files that go along with any backup or sync. Use a password manager and write down only *where* the access is.
- **Check the contract before syncing the folder to a cloud.** Many clients have confidentiality clauses. The app itself sends nothing off your computer.
- **Integrations keep a local copy.** Granola minutes become notes, and the list of issues, PRs and alerts lives in `.morrow/issues.json`, inside the notes folder. If the folder goes to a cloud, that goes along. Sign-ins are kept outside it, encrypted by Windows.

<br>

## Install

1. Download `Morrow-Setup-x.y.z.exe` from the [releases page](https://github.com/lucasfbb/morrow/releases/latest).
2. Open the installer. Since it isn't digitally signed yet, Windows shows **"Windows protected your PC"**: click **More info → Run anyway**.
3. On first launch, choose the notes folder. It can be a new one ("Create a Morrow folder in your user folder", which is `C:\Users\<you>\Morrow`) or one you already use.
4. Optional: right-click the Morrow icon near the clock and turn on **Start with Windows**, so you don't miss any reminder.

To update, install the new version over the old one. Your notes and settings stay where they are.

<br>

## Quick guide

<details>
<summary><b>Keyboard shortcuts</b></summary>

| Shortcut | What it does |
| :--- | :--- |
| **Ctrl+Alt+L** | New reminder, **from any program** |
| Ctrl+Shift+H | Today screen |
| Ctrl+Shift+C | Calendar |
| Ctrl+Shift+O | Office (Claude Code and Codex sessions in pixel art) |
| Ctrl+Shift+L | New reminder (inside the app) |
| Alt+1…9 / Alt+0 | Switch client / see all |
| Ctrl+N / Ctrl+Shift+N | New note / new folder |
| Ctrl+P | Open note by name |
| Ctrl+Shift+F | Search all notes |
| Ctrl+F | Find and replace in the note |
| Ctrl+E / Ctrl+Shift+E | Toggle reading / side by side |
| Ctrl+B, Ctrl+I, Ctrl+K | Bold, italic, link |
| Ctrl+\ | Show or hide the sidebar |
| F2 | Rename the open note |
| Ctrl+O | Open another notes folder |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom |
</details>

<details>
<summary><b>How to write a reminder</b></summary>

Any task line with `(@date time)`, in any note:

```markdown
- [ ] Call the dentist (@2026-12-02 14:30)
- [ ] Renew the driver's license (@2026-12-07)
- [ ] Team daily (@2026-12-02 09:30) 🔁 every weekday
```

- Without a time, the reminder fires at **09:00**.
- Recurrences: `🔁 every day`, `🔁 every weekday`, `🔁 every week`, `🔁 every month`, `🔁 every year`. The Portuguese words work too, in either language: `🔁 todo dia`, `🔁 dias úteis`, `🔁 toda semana`, `🔁 todo mês`, `🔁 todo ano`. After the reminder fires, the line's date moves forward to the next time on its own.
- Ticking the checkbox (`- [x]`) completes the reminder.
- If the computer was off at the time, the reminder fires when the app opens, as long as it was within the last 24 hours. Older ones show up as overdue.
- Tasks **without** a date (`- [ ] ...`) show up on the Today screen as "open tasks", with a button to give them a date.
</details>

<details>
<summary><b>Where everything lives</b></summary>

- **Notes, tasks and reminders:** in your `.md` files, in the folder you chose.
- **Reminders created by the app:** in the chosen area's `Lembretes.md` (the file name is the same in both languages).
- **Daily notes:** in `Diário/YYYY-MM-DD.md` inside the area.
- **Pasted images:** in an `anexos/` folder next to the note.
- **Area list:** in `.morrow/areas.json`, inside the notes folder, so it goes along if you sync.
- **Area images:** in `.morrow/icons/`, downscaled to at most 256 px.
- **App preferences** (theme, language, window size, reminder state): in `%APPDATA%\Morrow`.
</details>

<br>

## FAQ

<details>
<summary><b>Is it really free?</b></summary>

Yes. It's open source under the MIT license: you can use, modify and distribute it. There's no account, no ads and no paid version.
</details>

<details>
<summary><b>Does my data go to any server?</b></summary>

Your notes don't. The app only reads and writes files in the folder you chose, and there is no Morrow server. If you want your notes on another computer, sync the folder with whatever service you prefer (OneDrive, Google Drive, Syncthing, Git).

The only internet traffic is with the integrations you connect yourself (Granola, Jira, Linear, GitHub, Sentry, Datadog): Morrow fetches your meetings, issues, PRs and alerts from them, directly from your computer, and never sends your notes to them.

The exception is the **Assistant**, if you connect ChatGPT: when you ask for a daily or ask a question in an area you enabled, that area's notes and pending items go to OpenAI to generate the answer. Areas that aren't enabled are never sent.

The same goes for **Claude**, if you connect it: it only reads the areas you share with it, and what it reads goes to Anthropic.
</details>

<details>
<summary><b>Does it work with my Obsidian vault?</b></summary>

It does. Choose the vault folder on first launch. `[[Note]]`, `[[Note|alias]]` and `![[image.png]]` links are understood, and the `.obsidian` and `.trash` folders are hidden. The reminder syntax is the same as Obsidian's [Reminder](https://github.com/uphy/obsidian-reminder) plugin, so reminders work in both.
</details>

<details>
<summary><b>Is there a mobile version?</b></summary>

Not yet. In the meantime, you can sync the notes folder and use Obsidian on your phone with the Reminder plugin: the same reminders show up there.
</details>

<details>
<summary><b>What about Mac or Linux?</b></summary>

Windows only for now. The app is built with Electron, so porting is possible, but it hasn't been done or tested yet.
</details>

<details>
<summary><b>Why does Windows say the app might be dangerous?</b></summary>

Because the installer isn't digitally signed, which costs money. All the code is here, and each version's installer is built by GitHub Actions from it (see `.github/workflows/release.yml`). If you prefer, build it yourself.
</details>

<br>

## Build from source

You need [Node.js](https://nodejs.org/) 20 or newer.

```powershell
git clone https://github.com/lucasfbb/morrow.git
cd morrow
npm install
npm start          # runs the app
npm run dist       # builds the installer in release/
```

<details>
<summary><b>How the code is organized</b></summary>

| Folder | Role |
| :--- | :--- |
| `src/main/` | Electron main process, one module per topic: notes folder, files, areas, reminders, integrations, updates, window, tray and menus. |
| `src/core/` | Pure logic, no Electron and no network: reminders, languages, reading the integrations' answers. Tested in `test/core/`. |
| `src/integrations/` | Network and sign-in: Granola, Jira, Linear, GitHub, Sentry, Datadog and ChatGPT. Read-only, except moving GitHub issues when the account allows it. |
| `src/renderer/` | The window: editor (CodeMirror 6), reading view (markdown-it + DOMPurify), Today, calendar, areas and dialogs, as modules. Styles are in `src/renderer/styles/`. |
| `scripts/` | Build (esbuild), checks (`npm run check`), release notes, brand assets (`npm run icon`) and fonts (`npm run fonts`). |

The full map, file by file, is in [`docs/architecture.md`](docs/architecture.md). `npm test` runs the tests and `npm run check` checks translations and imports.

**Test without clicking:** `NOTAS_USERDATA=<folder> NOTAS_SMOKE=<script.json> npx electron .` opens the window off-screen, runs the `{ "js": "...", "wait": 500, "shot": "print.png" }` steps and takes screenshots. It only works outside the installer. The screenshots in this README were made this way.
</details>

<br>

## Contributing

Issues and pull requests are welcome, in English or Portuguese. Before your first PR, read [**CONTRIBUTING.en.md**](CONTRIBUTING.en.md): how to run the app, the project rules and what to check before opening the PR. Found a problem or have an idea? [Open an issue](https://github.com/lucasfbb/morrow/issues/new/choose); for big changes, agree on it in the issue before starting. Security issues go privately, through [SECURITY.md](SECURITY.md).

Working on the interface? Follow [`DESIGN.md`](DESIGN.md): tokens, components, accessibility and logo usage. Using an AI agent (Claude Code, Codex)? [`AGENTS.md`](AGENTS.md) already points to it.

## License

Morrow is not affiliated with Obsidian; the Obsidian name appears only as a comparison.

[MIT](LICENSE). Use, modify and distribute freely.
