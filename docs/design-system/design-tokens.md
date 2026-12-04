# Tokens

Source: [`src/renderer/styles/tokens.css`](../../src/renderer/styles/tokens.css). Loaded before `src/renderer/styles/app.css` in `src/renderer/index.html`.

## How the theme is chosen

- `:root` has `color-scheme: light dark`; `data-theme="light"` or `"dark"` pins one of them. Without `data-theme` (the "Morrow" theme, which follows Windows), the system preference applies.
- Each Morrow semantic token is `light-dark(light-value, dark-value)`.
- Third-party palettes (`src/renderer/theme/themes.js`) set `data-theme` by type (light/dark) and override, through inline style, surfaces, text, lines, accent, states and syntax (`themeVars()`). **Status, scales, typography and motion still come from here**, so overdue red is red in any theme.
- The window opens with the theme's background (`src/main/window.js`, `backgroundColor`): `#13111B` in dark, `#FBF7F2` in light.

## Primitives

### Brand (kit)

| Token | Value |
| :--- | :--- |
| `--morrow-bg` | `#0D0C14` |
| `--morrow-cream` | `#FAF1E9` |
| `--morrow-lilac` | `#B190E9` |
| `--morrow-purple` | `#895EEE` |
| `--morrow-muted` | `#A8A3B5` |
| `--morrow-border` | `#302B3C` |

### Color scales

| Family | Values |
| :--- | :--- |
| Night (Noite) | 1000 `#09080E` · 950 `#0D0C14` · 900 `#13111B` · 850 `#1A1724` · 800 `#1F1C2B` · 750 `#252131` · 700 `#2A2636` · 650 `#302B3C` · 600 `#3A3449` · 500 `#5A536B` · 400 `#6E687C` · 300 `#8A849A` · 200 `#A8A3B5` · 100 `#CFCAD8` |
| Cream (Creme) | 0 `#FFFFFF` · 25 `#FFFDFA` · 50 `#FBF7F2` · 100 `#FAF1E9` · 150 `#F3ECE3` · 200 `#EEE6DD` · 300 `#E6DDD2` · 400 `#D3C7B9` · 500 `#988C80` |
| Ink (Tinta) | 900 `#1B1824` · 700 `#3D3849` · 600 `#5C5669` · 500 `#6E687C` |
| Purple (Roxo) | 50 `#F4EFFD` · 100 `#EAE1FB` · 300 `#CDB8F4` · 400 `#B190E9` · 500 `#895EEE` · 600 `#7550E0` · 700 `#6A3FD4` · 800 `#5530B0` |
| Red | 400 `#FF6B70` · 500 `#E5484D` · 600 `#CE2C31` · 700 `#C62A30` |
| Green | 400 `#4CC38A` · 500 `#30A46C` · 700 `#1C7A4C` |
| Amber | 400 `#F1B53D` · 500 `#E5A33A` · 700 `#9A5B00` |
| Blue | 400 `#6CB4FF` · 500 `#0090FF` · 700 `#0B6BC4` |
| Third-party | `--brand-openai` `#10A37F` (only the ChatGPT logo background) · `--logo-plate` `#FFFFFF` (behind client and service logos) |

## Semantic tokens

| Token | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `--bg` | cream-50 | night-900 | Main area, editor, fields |
| `--side` | cream-150 | night-950 | Sidebar, areas bar, client card |
| `--panel` | white | night-850 | Rows and cards |
| `--raised` | white | night-800 | Dialogs, palette, toast |
| `--sunken` | cream-150 | night-1000 | Tracks, recessed areas |
| `--text-strong` | ink-900 | cream (brand) | Headings, selected item |
| `--text` | ink-900 | cream-200 | Text |
| `--muted` | ink-600 | gray (brand) | Secondary text |
| `--faint` | ink-500 | night-300 | Metadata, labels |
| `--disabled` | cream-500 | night-500 | Disabled (no contrast requirement) |
| `--border` | cream-300 | night-700 | Card borders |
| `--border-strong` | cream-400 | night-600 | Buttons, chips |
| `--divider` | cream-300 | night-750 | Region separators |
| `--control-border` | `#998B7C` | night-400 | Fields (≥ 3:1) |
| `--hover` / `--pressed` | ink 5% / 9% | cream 5.5% / 9% | Background on hover / press |
| `--active`, `--selected` | purple-700 10% | purple-500 18% | Selected item, light accent background |
| `--selection` | purple-700 20% | purple-500 34% | Text selection |
| `--accent` | purple-700 | lilac | Link, active icon, issue key |
| `--accent-2` | purple-500 | lilac | Strokes: quote, selected cell, resize |
| `--accent-solid` | purple-700 | purple-600 | Primary button, today |
| `--accent-solid-hover` | purple-800 | purple-500 | Primary button hover |
| `--accent-text` | white | white | Text on `--accent-solid` |
| `--focus` | purple-700 | lilac | Focus outline |
| `--danger` / `-solid` / `-soft` | red-700 / 600 / 10% | red-400 / 600 / 16% | Error, overdue, alert |
| `--success` / `-solid` / `-soft` | green-700 / 500 / 11% | green-400 / 500 / 17% | Connected, approved |
| `--warning` / `-solid` / `-soft` | amber-700 / 500 / 14% | amber-400 / 500 / 17% | Warning, unsaved |
| `--info` / `-solid` / `-soft` | blue-700 / 500 / 10% | blue-400 / 500 / 17% | In progress |
| `--overdue`, `--overdue-soft` | = danger | = danger | Overdue |
| `--on-solid` / `--on-warning` | white / ink-900 | same | Text on a status background |
| `--highlight` | yellow 38% | yellow 28% | `==mark==`, search result |
| `--code`, `--code-bg`, `--syn-*` | see file | see file | Inline code, blocks and syntax |
| `--shadow-1/2/3`, `--overlay` | light shadows | darker shadows | Elevation and dialog backdrop |
| `--scrollbar`, `--scrollbar-hover` | ink 20/34% | cream 16/28% | Scrollbar (shows on hover) |
| `--ring` | | | `0 0 0 2px var(--bg), 0 0 0 4px var(--focus)` |

Old aliases (`--ui`, `--prose`, `--mono`, `--shadow`) still work and point to the new ones.

## Scales

| Group | Tokens |
| :--- | :--- |
| Space | `--sp-0` 2 · `--sp-1` 4 · `--sp-1h` 6 · `--sp-2` 8 · `--sp-3` 12 · `--sp-4` 16 · `--sp-5` 20 · `--sp-6` 24 · `--sp-8` 32 |
| Radius | `--r-xs` 4 · `--r-sm` 6 · `--r-md` 8 · `--r-lg` 10 · `--r-xl` 12 · `--r-pill` 999 |
| Font size | `--fs-2xs` 10.5 · `--fs-xs` 11.5 · `--fs-sm` 12.5 · `--fs-md` 13.5 · `--fs-lg` 15 · `--fs-xl` 18 · `--fs-2xl` 24 |
| Weight | `--fw-regular` 400 · `--fw-medium` 500 · `--fw-semibold` 600 · `--fw-bold` 700 |
| Line height | `--lh-tight` 1.25 · `--lh-ui` 1.4 · `--lh-prose` 1.7 |
| Controls | `--ctrl-xs` 22 · `--ctrl-sm` 26 · `--ctrl-md` 32 · `--ctrl-lg` 36 |
| Icons | `--icon-sm` 14 · `--icon-md` 16 · `--icon-lg` 18 |
| Dimensions | `--rail-w` 52 · `--toolbar-h` 44 · `--statusbar-h` 24 · `--side-w` 260 (user-adjustable) · `--content-w` 760 · `--tour-w` 360 (first-run tour balloon) · `--editor-size` 16 |
| Time | `--dur-1` 90 ms · `--dur-2` 140 ms · `--dur-3` 220 ms · `--dur-4` 420 ms · `--ease-out` · `--ease-in-out` |
| Layers | `--z-rail` 3 · `--z-welcome` 20 · `--z-overlay` 30 · `--z-tour` 35 · `--z-toast` 40 |

## Client colors

Area colors (`AREA_COLORS` in `src/renderer/areas/areas.js`) belong to the user and are saved in `.morrow/areas.json`. They are not tokens and don't change with the theme. Use them only for identification: the bar on top of the card, a dot, the area button, the chip border in the calendar.

## Pixel art (Office)

The `--px-*` tokens in section 4 of `tokens.css` are the palette of the pixel-art scene in the Office view (`src/renderer/views/office.js`), read with `getComputedStyle` and drawn on a canvas. The scene is always at night, in both themes: it is a window into the office, not a surface of the interface, so these tokens are plain hex and don't use `light-dark()`. Don't use them outside the scene. Characters get skin, hair and shirt from the `--px-skin-*`, `--px-hair-*` and `--px-shirt-*` lists, picked by a hash of the session id so the same session always looks the same; each room's rug uses the area color.
