'use strict';
// The project board: the area's checkboxes ("[ ]" to do, "[/]" doing, "[x]" done) and the issues of
// the GitHub repositories linked to the area. Moving a task card rewrites its checkbox in the note.
const { ipcMain } = require('electron');
const path = require('path');
const { ctx } = require('./context');

// { tasks, github: { items, at, error, needsGithub, account } | null, repos }
ipcMain.handle('board:project', async (e, folder, opts = {}) => {
  if (!ctx.root || !ctx.reminders) return { tasks: [], github: null, repos: [] };
  const area = (ctx.areas || []).find(a => a.folder === folder);
  if (!area) return { tasks: [], github: null, repos: [] };
  // repeating reminders are routines, not project work: they stay off the board
  const tasks = ctx.reminders.checks(path.join(ctx.root, area.folder)).filter(c => !c.recur);
  const repos = Array.isArray(area.repos) ? area.repos : [];
  let github = null;
  if (repos.length && ctx.issues) github = await ctx.issues.boardIssues(area.folder, repos, { force: !!opts.force });
  return { tasks, github, repos };
});

// moves a GitHub issue of the board (only when the account allows it): { item, stuck }
ipcMain.handle('board:move-issue', async (e, folder, id, to) => {
  const area = (ctx.areas || []).find(a => a.folder === folder);
  if (!area || !ctx.issues) throw new Error('área?');
  return ctx.issues.moveIssue(area.folder, area.repos || [], id, to);
});
