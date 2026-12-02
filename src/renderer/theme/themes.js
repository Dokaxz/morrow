// Temas do Morrow. Os três primeiros são os do app; os outros usam as paletas oficiais de temas
// conhecidos (todos com licença MIT ou paletas publicadas para uso livre). Cada tema define poucas
// cores; o resto (hover, seleção, fundo de código) é calculado a partir delas.
// Names, notes and groups stay in Portuguese as data (groups are lookup keys); the theme dialog shows t(value).
import { N_ } from '../../core/i18n/index.js';
//
// c: bg (área principal), side (barra lateral), panel (cartões e caixas), text, muted, faint,
//    border, accent, code (código inline) e a sintaxe do editor: kw, str, num, fn, ty.

export const THEMES = [
  { id: 'system', name: 'Morrow', note: N_('Segue o Windows'), type: 'auto', group: 'Morrow' },
  { id: 'light', name: N_('Morrow claro'), note: N_('Creme'), type: 'light', group: 'Morrow' },
  { id: 'dark', name: N_('Morrow escuro'), note: N_('Noite'), type: 'dark', group: 'Morrow' },

  // escuros
  { id: 'one-dark', name: 'One Dark Pro', type: 'dark', group: N_('Escuros'), by: 'Atom / binaryify',
    c: { bg: '#282c34', side: '#21252b', panel: '#2c313a', text: '#abb2bf', muted: '#8b929e', faint: '#5c6370', border: '#181a1f', accent: '#61afef', code: '#e06c75', kw: '#c678dd', str: '#98c379', num: '#d19a66', fn: '#61afef', ty: '#e5c07b' } },
  { id: 'dracula', name: 'Dracula', type: 'dark', group: N_('Escuros'), by: 'draculatheme.com',
    c: { bg: '#282a36', side: '#21222c', panel: '#343746', text: '#f8f8f2', muted: '#bfbfd2', faint: '#6272a4', border: '#191a21', accent: '#bd93f9', code: '#ff79c6', kw: '#ff79c6', str: '#f1fa8c', num: '#bd93f9', fn: '#50fa7b', ty: '#8be9fd' } },
  { id: 'github-dark', name: 'GitHub Dark', type: 'dark', group: N_('Escuros'), by: 'GitHub',
    c: { bg: '#0d1117', side: '#010409', panel: '#161b22', text: '#e6edf3', muted: '#9198a1', faint: '#656c76', border: '#30363d', accent: '#4493f8', code: '#ff7b72', kw: '#ff7b72', str: '#a5d6ff', num: '#79c0ff', fn: '#d2a8ff', ty: '#ffa657' } },
  { id: 'tokyo-night', name: 'Tokyo Night', type: 'dark', group: N_('Escuros'), by: 'enkia',
    c: { bg: '#1a1b26', side: '#16161e', panel: '#1f2335', text: '#c0caf5', muted: '#a9b1d6', faint: '#565f89', border: '#101014', accent: '#7aa2f7', code: '#f7768e', kw: '#bb9af7', str: '#9ece6a', num: '#ff9e64', fn: '#7aa2f7', ty: '#2ac3de' } },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', type: 'dark', group: N_('Escuros'), by: 'Catppuccin',
    c: { bg: '#1e1e2e', side: '#181825', panel: '#313244', text: '#cdd6f4', muted: '#a6adc8', faint: '#6c7086', border: '#11111b', accent: '#cba6f7', code: '#f38ba8', kw: '#cba6f7', str: '#a6e3a1', num: '#fab387', fn: '#89b4fa', ty: '#f9e2af' } },
  { id: 'nord', name: 'Nord', type: 'dark', group: N_('Escuros'), by: 'Arctic Ice Studio',
    c: { bg: '#2e3440', side: '#272c36', panel: '#3b4252', text: '#d8dee9', muted: '#b0b8c6', faint: '#616e88', border: '#3b4252', accent: '#88c0d0', code: '#bf616a', kw: '#81a1c1', str: '#a3be8c', num: '#b48ead', fn: '#88c0d0', ty: '#8fbcbb' } },
  { id: 'gruvbox-dark', name: 'Gruvbox Dark', type: 'dark', group: N_('Escuros'), by: 'morhetz',
    c: { bg: '#282828', side: '#1d2021', panel: '#32302f', text: '#ebdbb2', muted: '#bdae93', faint: '#928374', border: '#3c3836', accent: '#fabd2f', code: '#fb4934', kw: '#fb4934', str: '#b8bb26', num: '#d3869b', fn: '#8ec07c', ty: '#fabd2f' } },
  { id: 'solarized-dark', name: 'Solarized Dark', type: 'dark', group: N_('Escuros'), by: 'Ethan Schoonover',
    c: { bg: '#002b36', side: '#00252e', panel: '#073642', text: '#93a1a1', muted: '#839496', faint: '#586e75', border: '#0a3a46', accent: '#268bd2', code: '#d33682', kw: '#859900', str: '#2aa198', num: '#d33682', fn: '#268bd2', ty: '#b58900' } },
  { id: 'monokai', name: 'Monokai', type: 'dark', group: N_('Escuros'), by: 'Wimer Hazenberg',
    c: { bg: '#272822', side: '#1e1f1c', panel: '#31332b', text: '#f8f8f2', muted: '#cfcfc2', faint: '#75715e', border: '#1e1f1c', accent: '#a6e22e', code: '#f92672', kw: '#f92672', str: '#e6db74', num: '#ae81ff', fn: '#a6e22e', ty: '#66d9ef' } },
  { id: 'rose-pine', name: 'Rosé Pine', type: 'dark', group: N_('Escuros'), by: 'Rosé Pine',
    c: { bg: '#191724', side: '#1f1d2e', panel: '#26233a', text: '#e0def4', muted: '#908caa', faint: '#6e6a86', border: '#26233a', accent: '#c4a7e7', code: '#eb6f92', kw: '#31748f', str: '#f6c177', num: '#ebbcba', fn: '#9ccfd8', ty: '#c4a7e7' } },
  { id: 'night-owl', name: 'Night Owl', type: 'dark', group: N_('Escuros'), by: 'Sarah Drasner',
    c: { bg: '#011627', side: '#011221', panel: '#0b2942', text: '#d6deeb', muted: '#a8b4c6', faint: '#637777', border: '#122d42', accent: '#82aaff', code: '#f78c6c', kw: '#c792ea', str: '#ecc48d', num: '#f78c6c', fn: '#82aaff', ty: '#ffcb8b' } },

  // claros
  { id: 'github-light', name: 'GitHub Light', type: 'light', group: N_('Claros'), by: 'GitHub',
    c: { bg: '#ffffff', side: '#f6f8fa', panel: '#ffffff', text: '#1f2328', muted: '#59636e', faint: '#818b98', border: '#d1d9e0', accent: '#0969da', code: '#cf222e', kw: '#cf222e', str: '#0a3069', num: '#0550ae', fn: '#8250df', ty: '#953800' } },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte', type: 'light', group: N_('Claros'), by: 'Catppuccin',
    c: { bg: '#eff1f5', side: '#e6e9ef', panel: '#ffffff', text: '#4c4f69', muted: '#6c6f85', faint: '#9ca0b0', border: '#ccd0da', accent: '#8839ef', code: '#d20f39', kw: '#8839ef', str: '#40a02b', num: '#fe640b', fn: '#1e66f5', ty: '#df8e1d' } },
  { id: 'solarized-light', name: 'Solarized Light', type: 'light', group: N_('Claros'), by: 'Ethan Schoonover',
    c: { bg: '#fdf6e3', side: '#eee8d5', panel: '#fffbef', text: '#586e75', muted: '#657b83', faint: '#93a1a1', border: '#e4dcc4', accent: '#268bd2', code: '#d33682', kw: '#859900', str: '#2aa198', num: '#d33682', fn: '#268bd2', ty: '#b58900' } },
  { id: 'rose-pine-dawn', name: 'Rosé Pine Dawn', type: 'light', group: N_('Claros'), by: 'Rosé Pine',
    c: { bg: '#faf4ed', side: '#f2e9e1', panel: '#fffaf3', text: '#575279', muted: '#797593', faint: '#9893a5', border: '#dfdad9', accent: '#907aa9', code: '#b4637a', kw: '#286983', str: '#ea9d34', num: '#d7827e', fn: '#56949f', ty: '#907aa9' } },
  { id: 'gruvbox-light', name: 'Gruvbox Light', type: 'light', group: N_('Claros'), by: 'morhetz',
    c: { bg: '#fbf1c7', side: '#f2e5bc', panel: '#f9f5d7', text: '#3c3836', muted: '#665c54', faint: '#928374', border: '#d5c4a1', accent: '#af3a03', code: '#9d0006', kw: '#9d0006', str: '#79740e', num: '#8f3f71', fn: '#427b58', ty: '#b57614' } },
  { id: 'nord-light', name: 'Nord Light', type: 'light', group: N_('Claros'), by: 'Arctic Ice Studio',
    c: { bg: '#eceff4', side: '#e5e9f0', panel: '#ffffff', text: '#2e3440', muted: '#4c566a', faint: '#8892a6', border: '#d8dee9', accent: '#5e81ac', code: '#bf616a', kw: '#5e81ac', str: '#7a9a5e', num: '#a36f9a', fn: '#3b7a8f', ty: '#b9862b' } },
];

const hex = h => { const v = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)); };
const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r}, ${g}, ${b}, ${a})`; };
const lum = h => { const [r, g, b] = hex(h).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export const themeById = id => THEMES.find(t => t.id === id) || THEMES[0];

// variáveis CSS do tema (os três do Morrow usam as de styles/tokens.css)
export function themeVars(t) {
  if (!t.c) return null;
  const c = t.c;
  const dark = t.type === 'dark';
  // Só superfícies, texto, destaque e sintaxe. Status (perigo, sucesso, aviso), espaçamentos,
  // tipografia e movimento continuam vindo de styles/tokens.css, pelo data-theme (claro/escuro).
  return {
    '--bg': c.bg, '--side': c.side, '--panel': c.panel, '--raised': c.panel, '--sunken': c.side,
    '--text': c.text, '--text-strong': c.text, '--muted': c.muted, '--faint': c.faint, '--disabled': c.faint,
    '--border': c.border, '--border-strong': c.border, '--divider': c.border, '--control-border': c.faint,
    '--accent': c.accent, '--accent-2': c.accent, '--accent-solid': c.accent, '--accent-solid-hover': c.accent, '--focus': c.accent,
    '--accent-text': lum(c.accent) > 0.45 ? '#15151a' : '#ffffff',
    '--hover': rgba(c.text, dark ? 0.06 : 0.05),
    '--pressed': rgba(c.text, dark ? 0.1 : 0.09),
    '--active': rgba(c.accent, dark ? 0.2 : 0.14),
    '--selection': rgba(c.accent, dark ? 0.32 : 0.24),
    '--scrollbar': rgba(c.text, dark ? 0.18 : 0.2),
    '--scrollbar-hover': rgba(c.text, dark ? 0.3 : 0.34),
    '--code': c.code,
    '--code-bg': rgba(c.text, dark ? 0.08 : 0.06),
    '--syn-keyword': c.kw, '--syn-string': c.str, '--syn-number': c.num, '--syn-func': c.fn, '--syn-type': c.ty,
  };
}
