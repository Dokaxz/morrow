'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
const on = (ch, cb) => {
  const h = (e, ...a) => cb(...a);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('notas', {
  init: () => invoke('app:init'),
  pickRoot: () => invoke('root:pick'),
  setRoot: p => invoke('root:set', p),
  defaultRoot: () => invoke('root:default'),
  tree: () => invoke('tree:get'),
  read: p => invoke('file:read', p),
  write: (p, c) => invoke('file:write', p, c),
  writeSync: (p, c) => ipcRenderer.sendSync('file:writeSync', p, c),
  createFile: (d, n, c) => invoke('file:create', d, n, c),
  createDir: (d, n) => invoke('dir:create', d, n),
  rename: (p, n) => invoke('path:rename', p, n),
  move: (p, d) => invoke('path:move', p, d),
  duplicate: p => invoke('path:duplicate', p),
  trash: p => invoke('path:trash', p),
  reveal: p => invoke('path:reveal', p),
  openPath: p => invoke('path:open', p),
  openLink: u => invoke('link:open', u),
  openOutside: p => invoke('file:openOutside', p),
  search: q => invoke('search', q),
  findFile: (n, from) => invoke('file:find', n, from),
  saveImage: (note, ext, bytes) => invoke('image:save', note, ext, bytes),
  contextMenu: items => invoke('menu:context', items),
  setConfig: (k, v) => invoke('config:set', k, v),
  confirm: (msg, detail, ok) => invoke('dialog:confirm', msg, detail, ok),
  pathForFile: f => { try { return webUtils.getPathForFile(f); } catch { return ''; } },
  editLine: (p, line, expected, text) => invoke('file:editLine', p, line, expected, text),
  appendLine: (p, text, header) => invoke('file:appendLine', p, text, header),
  reminders: () => invoke('reminders:list'),
  snooze: (key, minutes) => invoke('reminders:snooze', key, minutes),
  dismiss: key => invoke('reminders:dismiss', key),
  getAreas: () => invoke('areas:get'),
  setAreas: list => invoke('areas:set', list),
  pickAreaImage: () => invoke('areas:pickImage'),
  importAreaImage: p => invoke('areas:importImage', p),
  tasks: () => invoke('tasks:list'),
  recent: () => invoke('notes:recent'),
  getSettings: () => invoke('settings:get'),
  setSetting: (k, v) => invoke('settings:set', k, v),
  onFsChanged: cb => on('fs:changed', cb),
  onRootChanged: cb => on('root:changed', cb),
  onRemindersChanged: cb => on('reminders:changed', cb),
  onReminderFired: cb => on('reminders:fired', cb),
  onReminderAdvance: cb => on('reminders:advance', cb),
  onCommand: cb => on('cmd', cb),
});
