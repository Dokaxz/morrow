# Contributing to Morrow

[Português](CONTRIBUTING.md) · **English**

Thanks for wanting to help! Morrow is a small app with a single maintainer, so the rules below are there to get your PR merged quickly and without rework. Issues and PRs can be in English or Portuguese.

## Before you start

- **Small bug, wording, translation, docs:** open the PR right away.
- **New feature, screen change, new integration or new dependency:** open an [issue](https://github.com/lucasfbb/morrow/issues/new/choose) first and wait for a go-ahead, so nobody spends time on something that won't be merged.
- **Security issue:** don't open a public issue. See [SECURITY.md](SECURITY.md).
- Look for issues labeled `good first issue` if you want a place to start.

## Set up

You need Windows, [Node.js 22](https://nodejs.org) and Git.

```powershell
git clone https://github.com/<your-user>/morrow.git
cd morrow
npm ci
npm start        # builds src/ into dist/ and opens the app
```

- `npm run build` only builds; `npm run dist` makes the installer in `release/` (not needed to contribute).
- To keep your real notes separate, run with its own data folder: `$env:NOTAS_USERDATA="C:\temp\morrow-test"; npm start`.
- `$env:MORROW_LANG="en"` forces the app into English (outside the installer only).

## Where things are

| Folder | What is there |
| --- | --- |
| `src/main/` | Main process: one module per topic (notes folder, files, reminders, integrations, updates, window…) |
| `src/main/preload.js` | Bridge between the window and the main process (`window.notas`) |
| `src/core/` | Pure logic, no Electron: reminders `(@YYYY-MM-DD HH:mm)` and 🔁, languages, reading integration answers |
| `src/core/i18n/locales/en.js` | English translations (the key is the Portuguese text) |
| `src/integrations/` | Network and sign-in for the integrations (Jira, Linear, GitHub, Sentry, Datadog, Granola, ChatGPT) |
| `src/renderer/` | The window, as modules: `editor/`, `views/`, `dialogs/`, `connections/`, `assistant/`, `lib/`… |
| `src/renderer/styles/` | Design System: `tokens.css` and `app.css` |
| `src/mcp/` | MCP server: Claude reads and fills in the notes (areas off by default, never deletes) |
| `test/` | Tests for `src/core` and `src/mcp` (`npm test`) |

The full map, file by file, is in [docs/architecture.md](docs/architecture.md). The rules for anyone changing the code (people and AI agents) are in [AGENTS.md](AGENTS.md); the visual guide is in [DESIGN.md](DESIGN.md).

## Project rules

1. **Two languages.** Every user-facing text goes through `t('Portuguese text')` and gets its translation in `src/core/i18n/locales/en.js`. Plurals with `tn(n, '{n} nota', '{n} notas')`. Dates and numbers with `locale()`/`fmtDate()`, never a hard-coded `'pt-BR'`.
2. **Design System.** No literal colors or sizes in CSS or generated HTML: use the tokens from `src/renderer/styles/tokens.css`. Icons through the `svg()` helper, no emoji as icons and no new icon library.
3. **Don't change without agreeing first** (open an issue): `appId`, product name, data paths (`userData`, `.morrow/`), `.md` file association, the update mechanism, the format of the user's Markdown files, the reminder syntax, sign-in flows and where secrets are kept.
4. **No telemetry**, no account and no cloud. Morrow sends nothing anywhere unless the user asks.
5. **New dependencies** only with a strong reason, agreed in the issue. The app is small on purpose.
6. **Integrations are read-only.** Morrow never changes anything in Jira, Linear, GitHub, Sentry, Datadog or Granola.

## Before opening the PR

```powershell
npm run build
npm test          # tests for src/core and src/mcp
npm run check     # no missing translations, no name without an import
```

- Try the change in the app, **in Portuguese and in English** (Theme and language, in the sidebar footer).
- Changed the UI? Try it in Morrow dark and light, with keyboard focus, and add screenshots to the PR.
- CI runs these same checks on every PR; a PR is only merged with green CI.

## Commits and PRs

- Fork, create a branch from `main` (e.g. `fix/reminder-without-time`, `feat/export-pdf`) and open the PR against `main`.
- **One topic per PR.** Small PRs get reviewed the same day; PRs that mix several things stall.
- Commit messages and new code comments in **English**, short and in the imperative: `Fix reminder without time on the calendar`.
- Fill in the PR template: what changes for the user (one or two sentences), how you tested it, and screenshots.
- **Don't touch** `package.json` (version), `CHANGELOG.md`, tags or the release workflows: that's done when a version is released. Just describe the change in the PR and it goes into the CHANGELOG in English and Portuguese.
- PRs are squash-merged (one commit per PR) and the branch is deleted afterwards.

## Review

The maintainer reviews every PR. There may be change requests; reply in the PR's comments. PRs with no answer for 30 days may be closed (you can reopen them any time).

## License

By contributing, you agree that your code is licensed under the project's [MIT license](LICENSE). Be kind: the [Code of Conduct](CODE_OF_CONDUCT.md) applies.
