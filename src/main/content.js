'use strict';
// Content pieces (src/core/content.js) for the window: list them, create one from a template in the
// area's Content folder, and change its stage, format or publish date.
const { ipcMain } = require('electron');
const path = require('path');
const fsp = require('fs').promises;
const { ctx } = require('./context');
const { guard, cleanName, uniquePath } = require('./vault');
const content = require('../core/content');
const { t } = require('../core/i18n');

const okDate = d => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
const okTime = h => (h && /^\d{2}:\d{2}$/.test(h) ? h : null);

ipcMain.handle('content:list', () => (ctx.reminders && ctx.root ? ctx.reminders.content() : []));

// { folder (the area's), title, format, stage, date, time } -> path of the new note
ipcMain.handle('content:create', async (e, opts = {}) => {
  if (!ctx.root) throw new Error(t('Nenhuma pasta aberta'));
  const area = (ctx.areas || []).find(a => a.folder === opts.folder);
  if (!area) throw new Error(t('Essa área não existe mais'));
  const title = String(opts.title || '').trim();
  if (!title) throw new Error(t('Dê um nome para a peça'));
  const dir = guard(path.join(ctx.root, area.folder, t('Conteúdo')));
  await fsp.mkdir(dir, { recursive: true });
  const p = uniquePath(dir, cleanName(title), '.md');
  const text = content.newPiece({
    title,
    format: content.FORMATS.includes(opts.format) ? opts.format : null,
    stage: content.STAGES.includes(opts.stage) ? opts.stage : 'idea',
    date: okDate(opts.date),
    time: okDate(opts.date) ? okTime(opts.time) : null,
  });
  await fsp.writeFile(p, text, { encoding: 'utf8', flag: 'wx' });
  if (ctx.reminders) await ctx.reminders.scanFile(p);
  return p;
});

// patch: { stage?, format?, publish?: { date, time } | null, video?: link | null }
ipcMain.handle('content:set', async (e, file, patch = {}) => {
  const p = guard(file);
  const clean = {};
  if ('stage' in patch && content.STAGES.includes(patch.stage)) clean.stage = patch.stage;
  if ('format' in patch) clean.format = content.FORMATS.includes(patch.format) ? patch.format : null;
  if ('publish' in patch) clean.publish = patch.publish && okDate(patch.publish.date) ? { date: patch.publish.date, time: okTime(patch.publish.time) } : null;
  if ('video' in patch) clean.video = /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\/\S+$/.test(patch.video || '') ? patch.video : null;
  const text = await fsp.readFile(p, 'utf8');
  const next = content.setContent(text, clean);
  if (next !== text) await fsp.writeFile(p, next, 'utf8');
  if (ctx.reminders) await ctx.reminders.scanFile(p);
  return true;
});
