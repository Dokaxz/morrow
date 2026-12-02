# Accessibility and motion

Target: **WCAG 2.2 AA**.

## Measured contrast (text on surface)

Ratios computed with the WCAG formula. Minimum: 4.5 for regular text, 3 for field borders and icons.

### Morrow dark

| Text | `--bg` | `--side` | `--panel` | `--raised` |
| :--- | ---: | ---: | ---: | ---: |
| `--text` | 15.1 | 15.7 | 14.3 | 13.5 |
| `--muted` | 7.6 | 7.9 | 7.2 | 6.8 |
| `--faint` | 5.2 | 5.4 | 4.9 | 4.6 |
| `--accent` | 7.2 | 7.4 | 6.7 | 6.4 |
| `--danger` | 6.8 | 7.0 | 6.4 | 6.0 |
| `--success` | 8.4 | 8.8 | 8.0 | 7.5 |
| `--warning` | 10.2 | 10.6 | 9.6 | 9.1 |
| `--info` | 8.6 | 8.9 | 8.1 | 7.6 |

### Morrow light

| Text | `--bg` | `--side` | `--panel` | `--raised` |
| :--- | ---: | ---: | ---: | ---: |
| `--text` | 16.4 | 14.9 | 17.5 | 17.5 |
| `--muted` | 6.6 | 6.0 | 7.0 | 7.0 |
| `--faint` | 5.0 | 4.6 | 5.3 | 5.3 |
| `--accent` | 6.0 | 5.5 | 6.4 | 6.4 |
| `--danger` | 5.2 | 4.7 | 5.6 | 5.6 |
| `--success` | 5.0 | 4.6 | 5.3 | 5.3 |
| `--warning` | 5.1 | 4.6 | 5.4 | 5.4 |
| `--info` | 5.0 | 4.6 | 5.4 | 5.4 |

### Other pairs

| Pair | Dark | Light |
| :--- | ---: | ---: |
| Primary button text (`--accent-text` on `--accent-solid`) | 5.3 | 6.4 |
| Red counter (white on `--danger-solid`) | 5.2 | 5.2 |
| Warning counter (`--on-warning` on `--warning-solid`) | 8.0 | 8.0 |
| Field border (`--control-border` on `--panel`) | 3.3 | 3.3 |
| Focus outline (`--focus` on `--bg`) | 7.2 | 6.0 |

Don't put text on `--success-solid` or `--info-solid` (3.2:1): use the `-soft` versions with `--success`/`--info` text.

Third-party palettes follow each project's official colors; their contrast is whatever the authors defined.

## Focus and keyboard

- `:focus-visible` with a 2 px `--focus` outline on buttons, links, theme cards and checkboxes. Fields use a `--focus` border + halo.
- Actions that appear on hover (edit, delete on a `.rem`) also appear with `:focus-within`.
- Dialogs return focus when they close (`overlay()`); Esc closes them.
- Every existing shortcut stays (table in the README). A visual change never removes a shortcut.
- Icon-only buttons: always a `title`; an `aria-label` when the `title` isn't enough (for example, a task checkbox: "Complete: task name").

## Don't rely on color alone

- Overdue: color + left border + highlighted date + "OVERDUE" section.
- Issue/PR/alert status: always with text in the badge.
- Connected: green dot + the text "connected".
- Today in the calendar: filled circle on the number, not just the text color.

## Small text and scaling

- Smallest text: 10.5 px, only for uppercase labels (weight 700) and counters.
- The app respects zoom (Ctrl+= / Ctrl+-) and Windows scaling; sizes are in CSS px, which Electron multiplies by the scale factor.
- The minimum window width is 560 px; below 960 px the calendar stacks the day list under the month.

## Motion

| Token | Duration | Use |
| :--- | :--- | :--- |
| `--dur-1` | 90 ms | Color and background on hover |
| `--dur-2` | 140 ms | Press (`scale(.94–.985)`), selection, tree chevron |
| `--dur-3` | 220 ms | Dialog (`pop-in`), toast, welcome (`rise-in`), task check (`check-pop`) |
| `--dur-4` | 420 ms | Plan usage ring |

Curve: `--ease-out` (`cubic-bezier(.2, .8, .2, 1)`).

Rules:

- Only `opacity` and `transform` in animations; never animate `width`/`height`/`top`.
- Nothing loops, except loading indicators while loading.
- With `prefers-reduced-motion: reduce`, the duration tokens go to 0 and a global rule zeroes any remaining animations and transitions (loading indicators stay still).
