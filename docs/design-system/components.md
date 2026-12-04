# Components

All of them are in [`src/renderer/styles/app.css`](../../src/renderer/styles/app.css), built by the modules in `src/renderer/` (HTML in template strings). There is no component framework: the pattern is **one class per role**, with modifiers.

## Buttons

| Class | When |
| :--- | :--- |
| `.btn` | Common action. `--panel` background, `--border-strong` border, height 32. |
| `.btn.primary` | The main action of the context. **One per screen or dialog.** `--accent-solid`. |
| `.btn.small` | Actions in card and calendar headers. Height 26. |
| `.btn[disabled]` | Opacity .55, no cursor. |
| `.icon-btn` | Icon only, 28×28. Always with a `title` (and an `aria-label` when the `title` doesn't describe it). |
| `.chip-btn` | Quick choice (In 15 min, Tomorrow 09:00). `.on` for the chosen one. |
| `.linkish` | Secondary action as text (Disconnect, Manage usage). |

Shortcuts inside a button use `<kbd>` (mono font, 2 px bottom border).

## Fields

- Text, date, time and `select` in dialogs: `--bg` background, `--control-border` border, `--r-md` radius, focus with a `--focus` border and a `0 0 0 3px var(--active)` halo.
- `.fields` lays out label + field in a grid; the label (`label`) is `--fs-xs`, weight 500, `--muted`.
- Checkbox and radio use `accent-color: var(--accent-solid)` and visible focus. The field sizing rules in `.dialog input` **exclude** checkbox and radio.
- The palette search (`.palette input`) has no border: the dialog itself is the field.

## Dialogs

```js
const box = document.createElement('div');
box.className = 'dialog meu-dialogo';
box.innerHTML = `<h2>Título</h2> ... <div class="actions"><button class="btn" data-act="close">Cancelar</button><button class="btn primary">Salvar</button></div>`;
const close = overlay(box, onClose);
```

- `overlay()` puts the dialog in `#overlay`, closes it on an outside click (mousedown) and returns focus.
- `--raised` background, `--border` border, radius 12, `--shadow-3`. Enters with `pop-in` (220 ms).
- `h2` header (15 px, 600). An icon in the title uses `--accent`.
- Supporting text: `.g-lead`. Note: `.g-note`/`.g-foot` (`--faint`). Error: `.g-error` (`--danger`).
- Actions: `.actions`, aligned right; legal text or a hint on the left in `.src-legal`.
- Long content goes in a `.dialog-body` between the header and `.actions` (it can carry its own class too, as in `src-list dialog-body`). The title and the footer stay put and only the body scrolls, with a stable scrollbar gutter and room below the last item. A dialog without a `.dialog-body` scrolls as a whole, with `.actions` pinned at the bottom. Nothing is ever cut off: dialogs stop `--sp-6` above the bottom of the window.
- Scroll edges: `overlay()` watches the scrolling and turns them into `--divider` lines: `.more-below` on the dialog while content continues under the footer, `.more-above` on a body scrolled away from the top. At the end of the scroll the footer line goes away.

## First-run tour

`src/renderer/shell/tour.js`: each step opens a screen (Today, Calendar, a note, Agent sessions, Office) or a dialog (new area, reminder, Open note, Meetings, Issues and PRs, Production, Claude, Assistant, Theme and language) and explains it. A `.tour` layer (`--z-tour`, above dialogs, below the toast) dims the window with `--overlay` through an SVG mask, leaving holes over the parts of the step (usually the sidebar item and the screen or dialog it opens), each with a `--focus` ring. The `.tour-pop` balloon (`--tour-w`, same surface as a dialog) points at one of them: to its right, else left, below or above, never covering another lit part; with no room, it goes to the window corner that hides the least (`placeBalloon()` in `src/core/tour.js`), and it is centered when nothing is lit.

- While touring (`body.touring`) dialogs sit at the right of the window, so the balloon fits beside them, and `#overlay` does not dim on its own.
- The tour only looks: what it opens is closed unchanged, and at the end (or on Esc) the window goes back to the note or screen that was open before.

- Footer: "Skip the tour" (`.linkish`) on the left, a progress bar, Back and the primary Next / Finish. "Step n of N" on top, as text.
- Keyboard: Esc skips, ← and → move, Tab stays inside the balloon, and app shortcuts wait until the tour closes.
- Shown once, after the notes folder is chosen (`onboardingDone` in `config.json`; people who used Morrow before the tour existed don't get it on their own). Help › See the tour again and the About dialog replay it.

## Lists and rows

`.rem` is the standard row for an actionable item: reminder, task, issue, PR, alert.

| Modifier | Effect |
| :--- | :--- |
| `.done` | Struck-through title, lower opacity |
| `.late` | `--overdue` left border + metadata in `--overdue` (color **and** shape) |
| `.issue`, `.pr`, `.alert` | Service logo on the left (`.iss-logo`) |
| `.alert.lv-alert` / `.lv-warn` | Red / amber left border |

Parts: `.rem-title` (500), `.rem-meta` (`--fs-xs`, `--faint`, tabular numbers), `.icon-btn` actions that appear on hover **and** on keyboard focus (`:focus-within`).

In the file tree, `.row` (28 px); `.active` uses `--active` and an `--accent` icon.

## Badges (status)

`.iss-st` + a modifier. Always with text (never just a colored dot):

| Modifier | Color | Example |
| :--- | :--- | :--- |
| (none) | neutral (`--hover`, `--muted`) | To Do |
| `.doing` | info | In progress, Code Review |
| `.pr-ask` | accent | needs your review |
| `.pr-bad` | danger | CI failed, changes requested |
| `.pr-good` | success | approved |
| `.al-alert`, `.al-error` | danger | alerting, SEV-2 incident |
| `.al-warn` | warning | warning |

Counters: `.cnt.hot` and `.cs-count.hot` (solid danger, white text), `.cnt.warn` and `.cs-warn` (amber, dark text).

## Cards

- `.day-card`: client card on the Today screen. `--side` background, `--border` border, **3 px bar on top in the client's color** (`--c`). `.rem` rows inside it use `--panel`.
- `.src-card`, `.conn`: integration connections (account, area, filter).
- `.meter`: plan usage meter (`.ring`/`.u-ring` with `ok`/`warn`/`bad`).
- Avoid cards inside cards beyond these two levels.

## Sections

`.sec` is the group label (PRODUCTION, OVERDUE, TODAY…): 10.5 px, 700, uppercase, `--faint`. `.sec.late` in `--overdue`. `.nav-sec` is the same pattern in the sidebar.

## Calendar

- `.cell` (day), `.today .num` (`--accent-solid` circle), `.sel` (`--accent-2` outline), `.out` (other month, opacity .5), `.weekend`.
- `.chip`: an event. Neutral background, **left border in the client's color**, time in bold `--text-strong`. `.late` with an `--overdue-soft` background; `.virtual` (future recurrence) dashed; `.done` struck through.

## States

| State | Pattern |
| :--- | :--- |
| Empty | Short sentence + action (`#empty`, `.none`). On the no-note-open screen, the brand symbol (`.brand-mark`). |
| Loading | `.spin` (dialogs) or `.cs-spin` (sidebar) + text ("Connecting…"). |
| Error | `.g-error` close to the action, saying what to do. File status: `#status.error`. |
| Unsaved | `#status.dirty` (amber). |
| Toast | `toast('text')`: `--raised` background, border, `--shadow-2`; disappears on its own. |
| Update | `.update-pill` in the footer; `.ready` turns into a primary button. |

## Brand in the interface

- `.brand-logo` (welcome, About) and `.brand-mark` (empty screen), always as a `.brand-dark` + `.brand-light` pair:

```html
<img class="brand-logo brand-dark" src="assets/brand/logo-dark.png" alt="Morrow">
<img class="brand-logo brand-light" src="assets/brand/logo-light.png" alt="Morrow">
```

## Editor (CodeMirror)

In `src/renderer/editor/editor.js`: `highlight` (headings in `--text-strong`, links `--accent`, code `--code`) and `theme` (cursor and selection, search with `--highlight`, search fields matching the app's). Decorations:

- `.cm-codeline`: code blocks with a `--code-bg` background and mono font.
- `.cm-frontmatter`: the YAML between `---` at the top of a note becomes a subtle mono block. **Appearance only**; the file doesn't change.
- `.cm-reminder`: `(@2026-12-05 10:00)` with a light highlight.
