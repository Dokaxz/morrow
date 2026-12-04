'use strict';
// Skill factory: lists, installs and removes the person's Claude Code and Codex skills.
// The skill text is written by the ChatGPT in the window (ai:ask); here only files are touched, and
// only inside the two skills folders (src/core/skill-store.js). Removing and replacing go to the trash.
const { app, ipcMain, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../core/skill-store');
const { parseSkill, checkSkill } = require('../core/skill-text');

// local tests: a fake home with its own .claude and .agents
const home = () => (!app.isPackaged && process.env.MORROW_SKILLS_HOME) || os.homedir();
const dirs = () => store.agentDirs(home(), !app.isPackaged && process.env.MORROW_SKILLS_HOME ? {} : process.env);

// which skills were made here (shown with a mark in the list): userData/skills-made.json
const madeFile = () => path.join(app.getPath('userData'), 'skills-made.json');
function readMade() { try { return JSON.parse(fs.readFileSync(madeFile(), 'utf8')) || {}; } catch { return {}; } }
function writeMade(m) { try { fs.writeFileSync(madeFile(), JSON.stringify(m, null, 2)); } catch (e) { console.error('skills made', e); } }

const trash = p => shell.trashItem(p);
const fail = err => ({ ok: false, error: String((err && err.message) || err) });

function status() {
  const d = dirs();
  const made = readMade();
  return {
    agents: Object.fromEntries(store.AGENTS.map(a => [a, { dir: d[a].dir, available: d[a].available }])),
    skills: store.listSkills(d).map(s => ({ ...s, made: !!made[`${s.agent}:${s.folder}`] })),
  };
}

ipcMain.handle('skills:status', () => { try { return { ok: true, ...status() }; } catch (err) { return fail(err); } });
ipcMain.handle('skills:read', (e, agent, folder) => { try { return { ok: true, text: store.readSkill(dirs(), String(agent), String(folder)) }; } catch (err) { return fail(err); } });
// agents: ['claude', 'codex']; without overwrite, the ones that already have it come back in exists
ipcMain.handle('skills:install', async (e, agents, text, opts = {}) => {
  try {
    const list = [...new Set((agents || []).map(String))].filter(a => store.AGENTS.includes(a));
    if (!list.length) throw new Error('no agent');
    const p = parseSkill(String(text || ''));
    const errors = checkSkill(p).filter(x => x.level === 'error');
    if (errors.length) return { ok: false, error: errors[0].msg };
    const d = dirs();
    if (!opts.overwrite) {
      const exists = list.filter(a => fs.existsSync(path.join(store.skillDir(d, a, p.name), 'SKILL.md')));
      if (exists.length) return { ok: false, exists };
    }
    const files = [];
    for (const a of list) files.push((await store.installSkill(d, a, p.text, { overwrite: !!opts.overwrite, trash })).file);
    const made = readMade();
    for (const a of list) made[`${a}:${p.name}`] = { at: new Date().toISOString(), area: opts.area || null };
    writeMade(made);
    return { ok: true, name: p.name, files, ...status() };
  } catch (err) { return fail(err); }
});
ipcMain.handle('skills:remove', async (e, agent, folder) => {
  try {
    await store.removeSkill(dirs(), String(agent), String(folder), trash);
    const made = readMade();
    delete made[`${agent}:${folder}`];
    writeMade(made);
    return { ok: true, ...status() };
  } catch (err) { return fail(err); }
});
ipcMain.handle('skills:reveal', (e, agent, folder) => {
  try { shell.showItemInFolder(path.join(store.skillDir(dirs(), String(agent), String(folder)), 'SKILL.md')); return { ok: true }; } catch (err) { return fail(err); }
});
