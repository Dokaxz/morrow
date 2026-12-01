'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, nativeTheme, screen, session } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;

if (!app.isPackaged && process.env.NOTAS_USERDATA) app.setPath('userData', process.env.NOTAS_USERDATA);
app.setAppUserModelId('local.notas.md');

const NOTE_EXT = new Set(['.md', '.markdown', '.mdx', '.txt']);
const IGNORED = new Set(['node_modules', '.git', '.obsidian', '.trash']);
const BLOCKED_OPEN = new Set(['.exe', '.bat', '.cmd', '.com', '.ps1', '.vbs', '.js', '.jse', '.wsf', '.msi', '.lnk', '.scr', '.reg', '.hta']);
const isHidden = name => name.startsWith('.') || IGNORED.has(name);

let win = null;
let root = null;
let config = {};
let watcher = null;
let nameIndex = null;

// ---------- config ----------
const configPath = () => path.join(app.getPath('userData'), 'config.json');
function loadConfig() {
  try { config = JSON.parse(fs.readFileSync(configPath(), 'utf8')) || {}; } catch { config = {}; }
}
let configTimer = null;
function saveConfig() { clearTimeout(configTimer); configTimer = setTimeout(saveConfigNow, 300); }
function saveConfigNow() {
  clearTimeout(configTimer);
  try {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(config, null, 2));
  } catch (e) { console.error('config', e); }
}

// ---------- paths ----------
function isInside(p, dir) {
  const rel = path.relative(dir, p);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
function guard(p) {
  if (!root || typeof p !== 'string') throw new Error('Nenhuma pasta aberta');
  const abs = path.resolve(p);
  if (!isInside(abs, root)) throw new Error('Caminho fora da pasta de notas');
  return abs;
}
function cleanName(name) {
  const n = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '').trim();
  if (!n) throw new Error('Nome inválido');
  return n;
}
function uniquePath(dir, base, ext) {
  let p = path.join(dir, base + ext);
  let i = 2;
  while (fs.existsSync(p)) p = path.join(dir, `${base} ${i++}${ext}`);
  return p;
}
const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true, sensitivity: 'base' });

// Pastas sem nenhuma nota mas com outros arquivos (imagens, anexos) ficam fora da árvore.
// Pastas totalmente vazias aparecem, porque acabaram de ser criadas para receber notas.
async function readTree(dir) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const dirs = [], files = [];
  for (const e of entries) {
    if (isHidden(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      let children = [];
      try { children = await readTree(full); } catch { /* sem permissão */ }
      if (!children.length && !children.empty) continue;
      dirs.push({ type: 'dir', name: e.name, path: full, children });
    } else if (e.isFile() && NOTE_EXT.has(path.extname(e.name).toLowerCase())) {
      files.push({ type: 'file', name: e.name, path: full });
    }
  }
  const out = [...dirs.sort(byName), ...files.sort(byName)];
  out.empty = entries.every(e => isHidden(e.name));
  return out;
}

async function collectFiles(dir, out, onlyNotes) {
  let entries;
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (isHidden(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await collectFiles(full, out, onlyNotes);
    else if (e.isFile() && (!onlyNotes || NOTE_EXT.has(path.extname(e.name).toLowerCase()))) out.push(full);
  }
  return out;
}

function fileFromArgv(argv) {
  for (const a of argv.slice(1)) {
    if (!a || a.startsWith('-')) continue;
    try {
      const p = path.resolve(a);
      if (NOTE_EXT.has(path.extname(p).toLowerCase()) && fs.statSync(p).isFile()) return p;
    } catch { /* ignora */ }
  }
  return null;
}

// ---------- pasta de notas ----------
function setRoot(p) {
  root = path.resolve(p);
  nameIndex = null;
  config.root = root;
  config.recentRoots = [root, ...(config.recentRoots || []).filter(r => r.toLowerCase() !== root.toLowerCase())].slice(0, 8);
  saveConfig();
  startWatch();
}

function startWatch() {
  if (watcher) { try { watcher.close(); } catch {} watcher = null; }
  const pending = new Set();
  let structural = false;
  let timer = null;
  try {
    watcher = fs.watch(root, { recursive: true }, (evt, filename) => {
      if (!filename) return;
      if (filename.split(/[\\/]/).some(isHidden)) return;
      if (evt === 'rename') { structural = true; nameIndex = null; }
      pending.add(path.join(root, filename));
      clearTimeout(timer);
      timer = setTimeout(() => {
        const files = [...pending];
        const s = structural;
        pending.clear();
        structural = false;
        if (win && !win.isDestroyed()) win.webContents.send('fs:changed', files, s);
      }, 200);
    });
    watcher.on('error', () => {});
  } catch (e) { console.error('watch', e); }
}

async function rootPayload(preferFile) {
  if (!root) return { root: null, tree: [], file: null, config };
  let tree;
  try { tree = await readTree(root); } catch {
    root = null;
    return { root: null, tree: [], file: null, config };
  }
  let file = preferFile || (config.lastFiles || {})[root.toLowerCase()] || null;
  if (file && !(fs.existsSync(file) && isInside(file, root))) file = null;
  return { root, tree, file, config };
}

async function openOutside(file) {
  if (!root || !isInside(file, root)) setRoot(path.dirname(file));
  const payload = await rootPayload(file);
  if (win && !win.isDestroyed()) win.webContents.send('root:changed', payload);
}

const WELCOME_MD = `# Bem-vindo às Notas

Tudo aqui é arquivo \`.md\` comum, nesta pasta. Dá para abrir em qualquer outro editor.

## Atalhos

| Atalho | O que faz |
| --- | --- |
| Ctrl+N | Nova nota |
| Ctrl+P | Abrir nota pelo nome |
| Ctrl+Shift+F | Buscar em todas as notas |
| Ctrl+E | Alterna entre editar e ler |
| Ctrl+Shift+E | Editor e leitura lado a lado |
| Ctrl+\\\\ | Mostra ou esconde a barra lateral |
| Ctrl+B / Ctrl+I / Ctrl+K | Negrito, itálico, link |
| F2 | Renomear a nota aberta |

## Coisas que funcionam

- [x] Salva sozinho enquanto você escreve
- [ ] Clique numa caixinha no modo leitura para marcar
- Cole uma imagem (Ctrl+V) e ela vai para a pasta \`anexos\`
- Links do jeito do Obsidian também: [[Bem-vindo]]

\`\`\`js
console.log('bloco de código com cor');
\`\`\`

> Clique com o botão direito na barra lateral para criar, renomear, mover para a Lixeira.
`;

// ---------- IPC ----------
let pendingFile = fileFromArgv(process.argv);

ipcMain.handle('app:init', async () => {
  const f = pendingFile;
  pendingFile = null;
  if (f && (!root || !isInside(f, root))) setRoot(path.dirname(f));
  return rootPayload(f);
});

ipcMain.handle('root:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Escolha a pasta das notas', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  setRoot(r.filePaths[0]);
  return rootPayload();
});

ipcMain.handle('root:set', async (e, p) => {
  if (!fs.existsSync(p)) throw new Error('Essa pasta não existe mais');
  setRoot(p);
  return rootPayload();
});

ipcMain.handle('root:default', async () => {
  const p = path.join(app.getPath('documents'), 'Notas');
  await fsp.mkdir(p, { recursive: true });
  const welcome = path.join(p, 'Bem-vindo.md');
  if (!fs.existsSync(welcome)) await fsp.writeFile(welcome, WELCOME_MD, 'utf8');
  setRoot(p);
  return rootPayload(welcome);
});

ipcMain.handle('tree:get', async () => (root ? readTree(root) : []));

ipcMain.handle('file:read', async (e, p) => fsp.readFile(guard(p), 'utf8'));

ipcMain.handle('file:write', async (e, p, content) => {
  await fsp.writeFile(guard(p), String(content), 'utf8');
  return true;
});

ipcMain.on('file:writeSync', (e, p, content) => {
  try { fs.writeFileSync(guard(p), String(content), 'utf8'); e.returnValue = true; } catch { e.returnValue = false; }
});

ipcMain.handle('file:create', async (e, dir, name, content) => {
  dir = guard(dir);
  let n = cleanName(name);
  let ext = path.extname(n).toLowerCase();
  if (NOTE_EXT.has(ext)) n = n.slice(0, -ext.length); else ext = '.md';
  const p = uniquePath(dir, n, ext);
  await fsp.writeFile(p, content || '', { encoding: 'utf8', flag: 'wx' });
  return p;
});

ipcMain.handle('dir:create', async (e, dir, name) => {
  dir = guard(dir);
  const p = uniquePath(dir, cleanName(name), '');
  await fsp.mkdir(p);
  return p;
});

ipcMain.handle('path:rename', async (e, p, newName) => {
  const src = guard(p);
  if (src === root) throw new Error('Não dá para renomear a pasta principal por aqui');
  const st = await fsp.stat(src);
  let n = cleanName(newName);
  if (st.isFile() && !NOTE_EXT.has(path.extname(n).toLowerCase())) n += path.extname(src);
  const dest = path.join(path.dirname(src), n);
  if (dest === src) return src;
  if (fs.existsSync(dest) && dest.toLowerCase() !== src.toLowerCase()) throw new Error('Já existe um item com esse nome');
  await fsp.rename(src, dest);
  return dest;
});

ipcMain.handle('path:move', async (e, p, destDir) => {
  const src = guard(p);
  const dir = guard(destDir);
  if (src === root) throw new Error('Não dá para mover a pasta principal');
  if (isInside(dir, src)) throw new Error('Não dá para mover uma pasta para dentro dela mesma');
  const dest = path.join(dir, path.basename(src));
  if (dest.toLowerCase() === src.toLowerCase()) return src;
  if (fs.existsSync(dest)) throw new Error('Já existe um item com esse nome lá');
  await fsp.rename(src, dest);
  return dest;
});

ipcMain.handle('path:duplicate', async (e, p) => {
  const src = guard(p);
  const ext = path.extname(src);
  const dest = uniquePath(path.dirname(src), path.basename(src, ext) + ' (cópia)', ext);
  await fsp.copyFile(src, dest, fs.constants.COPYFILE_EXCL);
  return dest;
});

ipcMain.handle('path:trash', async (e, p) => {
  const src = guard(p);
  if (src === root) throw new Error('Não dá para apagar a pasta principal');
  await shell.trashItem(src);
  return true;
});

ipcMain.handle('path:reveal', async (e, p) => {
  const abs = guard(p || root);
  if (abs === root) await shell.openPath(root); else shell.showItemInFolder(abs);
});

ipcMain.handle('path:open', async (e, p) => {
  const abs = guard(p);
  if (BLOCKED_OPEN.has(path.extname(abs).toLowerCase())) throw new Error('Por segurança, esse tipo de arquivo não abre por link');
  if (!fs.existsSync(abs)) throw new Error('Arquivo não encontrado');
  const err = await shell.openPath(abs);
  if (err) throw new Error(err);
});

ipcMain.handle('link:open', async (e, url) => {
  if (/^(https?:|mailto:)/i.test(String(url))) await shell.openExternal(url);
});

ipcMain.handle('file:openOutside', async (e, p) => openOutside(path.resolve(p)));

ipcMain.handle('search', async (e, query) => {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !root) return [];
  const files = await collectFiles(root, [], true);
  const results = [];
  for (const f of files) {
    const rel = path.relative(root, f);
    let text;
    try { text = await fsp.readFile(f, 'utf8'); } catch { continue; }
    const hits = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length && hits.length < 6; i++) {
      if (lines[i].toLowerCase().includes(q)) hits.push({ line: i, text: lines[i].trim().slice(0, 240) });
    }
    if (hits.length || rel.toLowerCase().includes(q)) results.push({ path: f, rel, hits });
    if (results.length >= 80) break;
  }
  results.sort((a, b) => (b.rel.toLowerCase().includes(q) - a.rel.toLowerCase().includes(q)) || b.hits.length - a.hits.length);
  return results;
});

ipcMain.handle('file:find', async (e, name, fromDir) => {
  if (!root) return null;
  if (!nameIndex) {
    nameIndex = new Map();
    for (const f of await collectFiles(root, [], false)) {
      const k = path.basename(f).toLowerCase();
      if (!nameIndex.has(k)) nameIndex.set(k, []);
      nameIndex.get(k).push(f);
    }
  }
  const list = nameIndex.get(path.basename(String(name)).toLowerCase()) || [];
  if (!list.length) return null;
  const near = fromDir && list.find(f => isInside(f, fromDir));
  return near || [...list].sort((a, b) => a.length - b.length)[0];
});

ipcMain.handle('image:save', async (e, notePath, ext, bytes) => {
  const note = guard(notePath);
  const safeExt = ['png', 'jpg', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext) ? ext : 'png';
  const dir = path.join(path.dirname(note), 'anexos');
  await fsp.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const p = uniquePath(dir, `imagem-${stamp}`, '.' + safeExt);
  await fsp.writeFile(p, Buffer.from(bytes));
  return 'anexos/' + path.basename(p);
});

ipcMain.handle('menu:context', (e, items) => new Promise(resolve => {
  let chosen = null;
  const template = items.map(it => (it === '-' ? { type: 'separator' } : { label: it.label, enabled: it.enabled !== false, click: () => { chosen = it.id; } }));
  Menu.buildFromTemplate(template).popup({
    window: BrowserWindow.fromWebContents(e.sender),
    callback: () => setTimeout(() => resolve(chosen), 0),
  });
}));

ipcMain.handle('config:set', (e, key, value) => {
  config[key] = value;
  saveConfig();
});

ipcMain.handle('dialog:confirm', async (e, message, detail, okLabel) => {
  const r = await dialog.showMessageBox(win, {
    type: 'question', message, detail: detail || '', buttons: [okLabel || 'OK', 'Cancelar'], defaultId: 0, cancelId: 1, noLink: true,
  });
  return r.response === 0;
});

// ---------- janela ----------
function visibleBounds(b) {
  if (!b || b.x == null) return b;
  const ok = screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 80;
  });
  return ok ? b : { width: b.width, height: b.height };
}

function createWindow() {
  const theme = config.theme || 'system';
  const dark = theme === 'dark' || (theme === 'system' && nativeTheme.shouldUseDarkColors);
  win = new BrowserWindow({
    ...(visibleBounds(config.bounds) || { width: 1200, height: 800 }),
    minWidth: 560,
    minHeight: 360,
    show: false,
    title: 'Notas',
    backgroundColor: dark ? '#1b1b1f' : '#fbfaf8',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
      backgroundThrottling: !process.env.NOTAS_SMOKE,
    },
  });
  if (config.maximized) win.maximize();
  win.once('ready-to-show', () => { if (!process.env.NOTAS_SMOKE) win.show(); });
  win.loadFile(path.join(__dirname, 'index.html'));

  win.on('close', () => {
    config.maximized = win.isMaximized();
    if (!win.isMaximized() && !win.isMinimized()) config.bounds = win.getBounds();
    saveConfigNow();
  });
  win.on('closed', () => { win = null; });

  const wc = win.webContents;
  wc.on('will-navigate', e => e.preventDefault());
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('context-menu', (e, params) => {
    const t = [];
    if (params.misspelledWord) {
      for (const s of params.dictionarySuggestions.slice(0, 6)) t.push({ label: s, click: () => wc.replaceMisspelling(s) });
      if (!params.dictionarySuggestions.length) t.push({ label: 'Sem sugestões', enabled: false });
      t.push({ label: 'Adicionar ao dicionário', click: () => wc.session.addWordToSpellCheckerDictionary(params.misspelledWord) });
      t.push({ type: 'separator' });
    }
    if (params.isEditable) {
      t.push({ role: 'cut', label: 'Recortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Colar' },
        { type: 'separator' }, { role: 'selectAll', label: 'Selecionar tudo' });
    } else if (params.selectionText) {
      t.push({ role: 'copy', label: 'Copiar' });
    }
    if (t.length) Menu.buildFromTemplate(t).popup({ window: win });
  });

  if (!app.isPackaged && process.env.NOTAS_SMOKE) runSmoke(wc);
}

// Roteiro de teste local: NOTAS_SMOKE=arquivo.json com [{ js, wait, shot }]
function runSmoke(wc) {
  wc.on('console-message', (...args) => {
    const ev = args[0];
    const msg = ev && ev.message !== undefined ? ev.message : args[2];
    console.log('[renderer]', msg);
  });
  wc.once('did-finish-load', async () => {
    const steps = JSON.parse(fs.readFileSync(process.env.NOTAS_SMOKE, 'utf8'));
    await new Promise(r => setTimeout(r, 900));
    for (const s of steps) {
      try {
        if (s.js) {
          const out = await wc.executeJavaScript(s.js, true);
          if (out !== undefined) console.log('[smoke]', JSON.stringify(out));
        }
        if (s.wait) await new Promise(r => setTimeout(r, s.wait));
        if (s.shot) {
          const img = await wc.capturePage();
          fs.writeFileSync(s.shot, img.toPNG());
          console.log('[smoke] shot', s.shot);
        }
      } catch (err) { console.log('[smoke] erro', err.message); }
    }
    app.quit();
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const f = fileFromArgv(argv);
    if (f) openOutside(f);
  });

  app.whenReady().then(() => {
    loadConfig();
    if (config.root && fs.existsSync(config.root)) setRoot(config.root);
    try { session.defaultSession.setSpellCheckerLanguages(['pt-BR', 'en-US']); } catch { /* idioma indisponível */ }
    Menu.setApplicationMenu(Menu.buildFromTemplate([{
      label: 'Exibir',
      submenu: [
        { role: 'zoomIn', label: 'Aumentar zoom', accelerator: 'CmdOrCtrl+=' },
        { role: 'zoomOut', label: 'Diminuir zoom' },
        { role: 'resetZoom', label: 'Zoom normal' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Tela cheia' },
        { role: 'toggleDevTools', label: 'Ferramentas de desenvolvedor' },
        ...(app.isPackaged ? [] : [{ role: 'reload', label: 'Recarregar' }]),
      ],
    }]));
    createWindow();
  });

  app.on('window-all-closed', () => {
    if (watcher) try { watcher.close(); } catch {}
    saveConfigNow();
    app.quit();
  });
}
