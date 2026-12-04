# Architecture

Morrow is an Electron app with no UI framework. The code is split by **where it runs** (main process,
window) and by **what it depends on** (pure logic, network). Everything lives under `src/`.

```
src/
├─ main/            Electron main process (Node, CommonJS). Loaded as is, not bundled.
├─ core/            Pure logic: no Electron, no network. Used by main, integrations and the window. Tested in test/core.
├─ mcp/             MCP server: Claude reads and fills in the notes. No Electron, no network. Bundled to dist/mcp.js.
├─ integrations/    Network and sign-in (MCP, OAuth, GitHub, ChatGPT). Bundled to dist/integrations.js.
└─ renderer/        The window (ES modules). Bundled to dist/renderer.js; index.html and styles/ load as they are.
test/core, test/mcp Tests for src/core and src/mcp (node:test).
scripts/            build, i18n and import checks, release notes, brand assets, fonts.
assets/             Fonts, brand images, integration logos (shipped with the app).
build/              Installer and window icons.
docs/               Screenshots, brand kit, design system and this file.
```

`npm run build` (`scripts/build.mjs`, esbuild) writes `dist/renderer.js`, `dist/integrations.js` and `dist/mcp.js`.
The installer ships `src/main`, `src/core`, `src/renderer/index.html`, `src/renderer/styles`, `dist`,
`assets` and `build/icon.png` (see `build.files` in `package.json`).

## How the pieces talk

```
 window (src/renderer)  ──window.notas.*──▶  preload.js  ──ipcRenderer──▶  main process (src/main)
        ▲                                                                          │
        └───────────────── webContents.send('…') (status, changes, commands) ◀─────┘
                                                                                   │
                                     src/integrations (dist/integrations.js) ◀─────┤
                                     src/core (pure logic) ◀───────────────────────┘
```

- The window never touches the disk or the network: it calls `window.notas.*` (`src/main/preload.js`),
  and every path it sends goes through `guard()` in `src/main/vault.js` (must be inside the notes folder).
- Each main-process module registers its own `ipcMain.handle(...)` handlers.
- `src/core` is shared code: `reminders/parse.js` runs in the main process and in the window.

## src/main — main process

| File | What it does |
| --- | --- |
| `index.js` | Startup: single instance, loads config and language, starts everything, creates tray and window |
| `context.js` | Shared state (`ctx.win`, `ctx.root`, `ctx.config`, `ctx.areas`, `ctx.reminders`, integrations) and constants |
| `config.js` | `config.json` in the app data folder; migration from the old "Notas" name |
| `language.js` | App language (auto / pt-BR / en), Chromium locale, `i18n:lang` for the window |
| `vault.js` | The notes folder: path checks (`guard`), file tree, watcher, opening a folder |
| `files.js` | File IPC: read, write, create, rename, move, trash, search, pasted images |
| `areas.js` | Areas (one per client) and their images, in `.morrow/areas.json` |
| `reminders.js` | Reminder notifications, repeating reminders, morning summary |
| `claude.js` | Claude (MCP): access per area, adding the server to Claude Code (and pointing it to the open folder), what Claude changed |
| `integrations.js` | Creates Granola, issues/PRs/alerts and the ChatGPT Assistant; sync timers and IPC |
| `updater.js` | Updates from GitHub (only downloads when the person asks) |
| `window.js` | The window, close-to-tray, text context menu, `command()` to the window |
| `tray.js`, `menu.js` | Tray icon menu, app menu (View → Language, Help) |
| `settings.js` | Settings IPC, confirm dialogs, native context menus |
| `smoke.js` | Local test script (`NOTAS_SMOKE`) |
| `welcome.js` | First note of a new notes folder |
| `preload.js` | `window.notas`: the only bridge between the window and the main process |

## src/core — pure logic

| File | What it does |
| --- | --- |
| `reminders/parse.js` | Reads `- [ ] text (@YYYY-MM-DD HH:mm) 🔁 every day` lines and tasks; next occurrences |
| `reminders/scheduler.js` | Reminder index of the notes folder and the clock that fires them |
| `i18n/index.js`, `i18n/locales/en.js` | `t()`, `tn()`, `tv()`, dates; English strings keyed by the Portuguese text |
| `issues.js`, `alerts.js`, `github.js`, `granola.js` | Parse what Jira/Linear, Sentry/Datadog, GitHub and Granola return; build notes |
| `claude-sessions.js` | Reads Claude Code session files (`~/.claude/projects/*/*.jsonl`) from a byte offset, folds the few fields it uses, hides secrets, maps working folders to areas, builds the "Where I left off" note |
| `codex-sessions.js` | Reads Codex conversations (`~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`, or `.jsonl.zst` once compressed) into the same state, so the summary, notes and folder rules are shared |
| `vault-files.js` | Which files are notes, names, walking the notes folder, reading `areas.json` (main process and MCP server) |
| `merge.js` | A note changed in the editor and on disk at the same time |
| `updates.js` | Release notes shown in the update dialog, version comparison |

## src/integrations — network

`index.js` exports `createGranola`, `createIssues`, `createAI`. `mcp-connection.js` is the MCP client with
OAuth (Granola, Jira, Linear, Sentry, Datadog); `github.js` is GitHub's device sign-in; `ai.js` is the
ChatGPT plan sign-in and the Responses API; `codex-limits.js` reads the plan limits through Codex;
`claude-sessions.js` follows the Claude Code and Codex sessions on this computer (folder watchers + a check every
minute, offsets cached in `.morrow/claude-sessions-cache.json`, folder → area rules in `.morrow/claude-sessions.json`;
each agent off until turned on, `config.claudeSessions` and `config.codexSessions`). Codex titles come from its
SQLite index (`~/.codex/state_N.sqlite`, read-only through `node:sqlite`) when it can be read.
How a session record becomes a state and a character in the Office, step by step and with a live room:
[`docs/explainers/office.html`](explainers/office.html) ([Portuguese](explainers/escritorio.html); open it in a browser).
Integrations are **read-only**. Credentials are encrypted with `safeStorage`.

## src/mcp — Claude reads and fills in the notes

`index.js` registers the MCP tools over stdio; `vault.js` does the work. The MCP client (Claude Code, Claude
Desktop…) starts it with Morrow's own executable: `ELECTRON_RUN_AS_NODE=1 Morrow.exe dist/mcp.js --root <notes folder> --data <userData>`,
so it works with the app closed. Registrations from before `--root` pass only `--data` (the folder then comes from
`config.root`); on opening a folder the app re-registers its own server for it. Rules:

- What Claude may see lives in the notes folder, not in the app data folder: `.morrow/claude.json` (`areas[area]` is `read` or
  `write`, **off by default**, read again on every call). The Store (MSIX) build of Claude gives the server its own copy of
  `%APPDATA%`, so `config.json` there can be stale; `--data` is only used for the language. `src/core/claude-access.js`
  holds this and moves the old `config.claudeAreas` and `claude-log.jsonl` (including copies under
  `%LOCALAPPDATA%Packages*LocalCacheRoaming`) into the folder the first time it is opened.
- Every path goes through `resolve()` in `vault.js`: inside the notes folder (links resolved), not hidden, a note, in a shared area.
- It never deletes, moves or renames. Changes are made one at a time (`claude.lock`) and logged in `.morrow/claude-log.jsonl`, in the notes folder.
- The window picks the changes up from the folder watcher; `absorbExternal()` (`editor/save.js`) merges them into a note being typed in.

## src/renderer — the window

`index.js` imports every part in order (`lib/lang.js` first: it sets the language before any text is
built) and then starts the app.

| Folder | What is there |
| --- | --- |
| `lib/` | `dom` (`api`, `$`, `esc`, `toast`), `lang`, `icons` (`svg()` and shared icons), `paths`, `state` (`S`) |
| `editor/` | CodeMirror editor, Markdown rendering, saving, reading mode, edit/side-by-side/read modes |
| `notes/` | Opening notes, new/rename/trash, the notes folder, the daily note |
| `views/` | Today, calendar, the Office (pixel-art scene of the Claude Code and Codex sessions, canvas), the Agent sessions page (`agents.js`), file tree, area bar, switching views |
| `reminders/` | Reminder data from the main process; completing, editing, deleting lines |
| `areas/` | Area selection and saving |
| `dialogs/` | `overlay()` and every dialog: quick open/search, reminder, area, about, update… |
| `connections/` | Meetings (Granola), Issues and PRs, Production alerts, Claude (MCP), Claude Code and Codex sessions |
| `assistant/` | The ChatGPT Assistant: state and usage, context sent to the AI, daily, ask, settings |
| `theme/` | Themes (`themes.js`) and the Theme and language dialog |
| `shell/` | Layout, keyboard shortcuts, toolbar buttons, commands from the main process |
| `styles/` | `tokens.css` (Design System) and `app.css` (components) |

Rules for modules in the window:

- Code that runs **while modules load** may only use `lib/` (and its own module). Everything else is
  used inside functions, so the import order between feature modules doesn't matter.
- Shared state goes in `S` (`lib/state.js`); don't export a `let` that other modules assign.
- `npm run check` fails if a module uses a name without importing it (`scripts/check-free-names.mjs`).

## Checks

| Command | What it checks |
| --- | --- |
| `npm run build` | Bundles the window, the integrations and the MCP server |
| `npm test` | Tests in `test/core` and `test/mcp` |
| `npm run check` | Every UI string has an English translation; every name is imported or declared |

CI runs all three on every PR (job `build`, required on `main`).
