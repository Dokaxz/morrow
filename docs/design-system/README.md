# Morrow Design System

The starting point is [`DESIGN.md`](../../DESIGN.md), at the repository root. The details live here:

| Document | Contents |
| :--- | :--- |
| [design-tokens.md](design-tokens.md) | Every token, its light and dark values, and how themes override them |
| [components.md](components.md) | Buttons, fields, dialogs, rows, badges, cards, empty, loading and error states |
| [accessibility-and-motion.md](accessibility-and-motion.md) | Measured contrast, focus, keyboard, reduced motion and durations |
| [brand.md](brand.md) | Logo, symbol, app icons, where each asset lives and the GitHub Social Preview |

## How the files connect

```text
docs/brand/            official kit (source of truth; not shipped in the installer)
  └─ npm run icon ──▶  assets/brand/*.png, build/icon.png, build/icon.ico
node_modules/@fontsource-variable/*
  └─ npm run fonts ─▶  assets/fonts/*.woff2
src/renderer/styles/tokens.css    fonts + primitives + semantic tokens (light-dark)
src/renderer/styles/app.css       components, tokens only
src/renderer/theme/themes.js      third-party palettes: override surfaces, text, accent and syntax
src/renderer/editor/editor.js     CodeMirror theme (uses the same tokens)
```

## To change something

- **A color:** change the primitive or semantic token in `src/renderer/styles/tokens.css`, check the contrast (table in accessibility-and-motion.md) and take a screenshot in both themes.
- **A component:** in `src/renderer/styles/app.css`, using only tokens. If you need a new, recurring value, create the token.
- **A third-party theme:** in `src/renderer/theme/themes.js`, with the project's official palette; `themeVars()` computes hover, selection and the rest.
- **The logo or the icon:** replace the original in `docs/brand/` and run `npm run icon`. Never edit the PNGs in `assets/brand/` by hand.
