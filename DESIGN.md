# Morrow Design

This is Morrow's visual guide. It applies to any interface change, whether made by a person or by an AI agent (Claude Code, Codex and others). The details live in [`docs/design-system/`](docs/design-system/README.md).

> **Summary for the impatient:** use the tokens from [`src/renderer/styles/tokens.css`](src/renderer/styles/tokens.css), never loose colors or sizes; purple only for emphasis; status always with text or an icon, not just color; visible focus; no long animations; the logo is never redrawn.

## 1. Philosophy

Morrow is a work tool that stays open all day. The interface has to be **calm, dense and quick to read**:

- **Functional minimalism.** Every element has a job. If it doesn't help decide what to do, it goes.
- **The day in a few seconds.** What is urgent (overdue, production alert, a PR that needs you) comes first and stands out by color **and** by position, text or icon.
- **The client is the reference.** Each area has the color the user picked; the Morrow brand doesn't compete with it.
- **Dark as the main expression**, light with its own identity (cream), and every third-party palette keeps working.
- **Software, not a landing page.** No flashy gradients, glass, neon, heavy shadows or cards inside cards without a reason.

## 2. Identity

The official brand comes from the `Morrow_Kit_Roxo_Creme` kit, kept in [`docs/brand/`](docs/brand/). It is the **source of truth**: logo, symbol, icons, palette and guide.

- **Logo:** symbol in cream, lilac and purple + the "Morrow" lettering in cream, on a dark background. For light backgrounds, use the variant with the lettering and the first stripe in graphite.
- **Tagline:** "Organize hoje. Planeje amanhã." (in English: "Organize today. Plan tomorrow.")
- **Supporting typeface:** Inter.

### Logo rules

| Do | Don't |
| :--- | :--- |
| Use the PNGs from `assets/brand/` (generated from the kit by `npm run icon`). | Redraw it, redraw something "similar", change colors or apply effects. |
| `logo-dark.png` on dark backgrounds, `logo-light.png` on light backgrounds (the `.brand-dark` and `.brand-light` classes switch on their own). | Use the kit's SVGs in the interface: they are approximate tracings. |
| Full logo only on the welcome screen and in About; symbol on the empty screen. | Repeat the logo in bars, headers and cards. |
| Clear space around it, original proportions. | Stretch, crop or use the marketing pieces as backgrounds. |

## 3. Palette

| Name | Hex | Role |
| :--- | :--- | :--- |
| Night (Noite) | `#0D0C14` | Darkest background (sidebar in the dark theme) |
| Cream (Creme) | `#FAF1E9` | Headings on dark; base of the light theme |
| Lilac (Lilás) | `#B190E9` | Emphasis on dark: links, active icon, focus |
| Purple (Roxo) | `#895EEE` | Brand color; base of the primary button |
| Gray (Cinza) | `#A8A3B5` | Secondary text on dark |
| Border (Borda) | `#302B3C` | Strong lines on dark |

Status colors (independent of theme and brand): **danger/overdue** red, **success** green, **warning** amber, **info** blue. Each one has `-text` (for text), `-solid` (full background) and `-soft` (light background).

**Purple is seasoning.** It shows up on the screen's primary button, the selected item, links and focus. Calendar chips, counters, card borders and badges are neutral or use the status/client color.

## 4. Tokens

Everything is in [`src/renderer/styles/tokens.css`](src/renderer/styles/tokens.css), in three layers:

1. **Local fonts** (Inter and JetBrains Mono in `assets/fonts/`, no CDN).
2. **Primitives** (`--night-*`, `--cream-*`, `--purple-*`, `--red-*`…, spacing, radius, font and timing scales). Don't use them directly in components.
3. **Semantic tokens**, the ones components use:

| Group | Tokens |
| :--- | :--- |
| Surfaces | `--bg` (main area/editor), `--side` (sidebars), `--panel` (cards, rows), `--raised` (dialogs, menus), `--sunken` |
| Text | `--text-strong` (headings), `--text`, `--muted`, `--faint` (metadata), `--disabled` |
| Lines | `--border`, `--border-strong`, `--divider`, `--control-border` (fields, 3:1) |
| States | `--hover`, `--pressed`, `--active`/`--selected`, `--selection`, `--focus`, `--ring` |
| Accent | `--accent` (text/icon), `--accent-2` (strokes), `--accent-solid` + `--accent-text` (primary button) |
| Status | `--danger`, `--success`, `--warning`, `--info`, `--overdue` with `-solid` and `-soft`; `--on-solid`, `--on-warning` |
| Code | `--code`, `--code-bg`, `--syn-*` |
| Elevation | `--shadow-1` (selection), `--shadow-2` (toast, popover), `--shadow-3` (dialog), `--overlay` |
| Scales | `--sp-*` (4 px), `--r-*` (radii), `--fs-*` (sizes), `--fw-*`, `--ctrl-*` (heights), `--icon-*`, `--dur-*`, `--ease-*` |

The Morrow light and dark themes come from `light-dark()`; the mode comes from `data-theme` (or from Windows). Third-party palettes (`src/renderer/theme/themes.js`) override only surfaces, text, accent and syntax. Full table in [`docs/design-system/design-tokens.md`](docs/design-system/design-tokens.md).

## 5. Typography

| Use | Token | Size / weight |
| :--- | :--- | :--- |
| Page title (Today) | `--fs-2xl` | 24 px, 700, `-0.02em` |
| Section title, calendar month | `--fs-xl` | 18 px, 600 |
| Card and dialog title | `--fs-lg` | 15 px, 600 |
| Interface | `--fs-md` | 13.5 px, 400–500 |
| Secondary, small button | `--fs-sm` | 12.5 px |
| Metadata | `--fs-xs` | 11.5 px |
| Section label (UPPERCASE) | `--fs-2xs` | 10.5 px, 700, `--tracking-caps` |
| Editor and reading | `--editor-size` | 16 px, `--lh-prose` 1.7 |
| Code, keys (PAY-123), shortcuts | `--font-mono` | JetBrains Mono |

Numbers that change or line up (times, counters, dates) use `font-variant-numeric: tabular-nums`.

## 6. Spacing and shape

- **4 px** grid (`--sp-1` = 4, `--sp-2` = 8, `--sp-3` = 12, `--sp-4` = 16…).
- Radii: 4 (badges), 6 (list items, icons), 8 (buttons, fields, rows), 10–12 (cards and dialogs). Nothing above 12, except pills.
- Control heights: 26 (small), 32 (default), 36 (large, dialog field).
- Top bar 44 px, status bar 24 px, areas bar 52 px.

## 7. Iconography

- **Stroke SVG** icons (24×24, `stroke-width` 1.8, round caps), via the `svg()` helper in `src/renderer/lib/icons.js`. It is the same language as Lucide; don't add a library.
- Sizes: 14 (inline), 16 (default), 18 (dialog header).
- Inherited color (`currentColor`): `--muted` at rest, `--text` on hover, `--accent` when active.
- **No emoji as icons** in the interface. (🔁 still applies inside Markdown, because it is part of the recurrence syntax.)
- Service logos (Jira, GitHub, Sentry…) stay as they are, in `assets/integrations/`. Don't replace them with the Morrow brand.

## 8. Components

Patterns in [`docs/design-system/components.md`](docs/design-system/components.md). The essentials:

- **Button:** `.btn` (neutral), `.btn.primary` (one per screen or dialog), `.btn.small`, `.icon-btn`.
- **Fields:** `--bg` background, `--control-border` border, focus with `--focus` + `--active` halo.
- **Dialog:** `.dialog` inside `#overlay` via `overlay()`; `h2` title, actions on the right in `.actions`.
- **Item row:** `.rem` (reminder, task, issue, PR, alert). Overdue/alert = colored left border + text, not just color.
- **Status badge:** `.iss-st` with `.doing`, `.pr-ask`, `.pr-bad`, `.pr-good`, `.al-alert`, `.al-warn`.
- **Section label:** `.sec` (UPPERCASE, `--faint`; `.late` in red).
- **Client card:** `.day-card` with the area color on top (`--c`).

## 9. UX guidelines

- Urgent first: production → overdue → today → issues/PRs → tasks → next days.
- One primary button per context. Everything else is neutral.
- Empty states say what to do ("No note open" + buttons), without a big illustration.
- Errors say what happened and the next step, in `--danger`, close to where it happened.
- Loading: `.spin`/`.cs-spin` plus text; no flashing skeletons.
- Keep every keyboard shortcut (list in the README).
- Never change the format of the user's Markdown to fix appearance (for example, the frontmatter is only decorated in the editor).

## 10. Motion

Short and functional: `--dur-1` 90 ms (color, hover), `--dur-2` 140 ms (press, selection), `--dur-3` 220 ms (dialog, toast), `--dur-4` 420 ms (progress rings), `--ease-out` curve. With `prefers-reduced-motion`, durations go to zero. See [`docs/design-system/accessibility-and-motion.md`](docs/design-system/accessibility-and-motion.md).

## 11. Anti-patterns

- A literal color (`#e5484d`, `rgba(...)`) in a component. Use the token; if it's missing, create it in `tokens.css` and document it.
- Purple everywhere: chips, borders, counters, card backgrounds.
- Status by color alone (no text, icon or position).
- Gradient, glass, glow, big shadow on an ordinary element.
- Logo repeated, redrawn or as an approximate SVG.
- Emoji as an interface icon.
- Font or image loaded from a CDN.
- Animation over ~250 ms in a common interaction, or one that ignores `prefers-reduced-motion`.
- Touching `appId`, data paths, file association or updates to "make it look nicer".

## 12. Checklist for a new screen

1. Only semantic tokens (`--bg`, `--text`, `--accent`, `--danger`…), nothing literal.
2. Works in Morrow dark, Morrow light and at least one third-party palette (Dracula, GitHub Light).
3. Text ≥ 4.5:1, field borders and icons ≥ 3:1.
4. Keyboard navigable, with visible focus, `title`/`aria-label` on icon-only buttons.
5. Status with text or an icon besides color.
6. Transitions with `--dur-*`; nothing that blinks or loops.
7. A real screenshot of the screen in both themes before calling it done.

## 13. Where everything lives

| What | Where |
| :--- | :--- |
| Tokens | `src/renderer/styles/tokens.css` |
| Components | `src/renderer/styles/app.css` (no literal colors) |
| Third-party palettes | `src/renderer/theme/themes.js` |
| Editor theme (CodeMirror) | `src/renderer/editor/editor.js` (`highlight`, `theme`) |
| Original brand kit | `docs/brand/` (logos, icons, guide, social preview) |
| Assets used by the app | `assets/brand/`, `assets/fonts/`, `assets/integrations/` |
| App icon | `build/icon.png` (window, tray, notification) and `build/icon.ico` (exe, installer) |
| Generate brand assets | `npm run icon` (`scripts/brand-assets.js`) |
| Copy fonts | `npm run fonts` (`scripts/copy-fonts.mjs`) |
