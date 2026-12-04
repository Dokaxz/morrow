'use strict';
// Skill factory, the file side: where Claude Code and Codex keep the person's skills, which are
// there, installing and removing. Each skill is <folder>/<name>/SKILL.md.
//   Claude Code: ~/.claude/skills (or $CLAUDE_CONFIG_DIR/skills)
//   Codex:       ~/.agents/skills (the user folder of the open Agent Skills format)
const fs = require('fs');
const path = require('path');
const { NAME_RE, parseSkill, tokens } = require('./skill-text');

const AGENTS = ['claude', 'codex'];

function agentDirs(home, env = process.env) {
  const claudeHome = env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  return {
    claude: { dir: path.join(claudeHome, 'skills'), available: fs.existsSync(claudeHome) },
    codex: { dir: path.join(home, '.agents', 'skills'), available: fs.existsSync(path.join(home, '.codex')) || fs.existsSync(path.join(home, '.agents')) },
  };
}

// <base>/<folder>, refusing anything that is not a plain folder name (no .., no slashes)
function skillDir(dirs, agent, folder) {
  if (!AGENTS.includes(agent)) throw new Error(`unknown agent ${agent}`);
  const f = String(folder || '');
  if (!/^[\w.@ -]{1,100}$/.test(f) || /^\.+$/.test(f)) throw new Error(`invalid skill folder ${f}`);
  return path.join(dirs[agent].dir, f);
}

function listSkills(dirs) {
  const out = [];
  for (const agent of AGENTS) {
    const base = dirs[agent] && dirs[agent].dir;
    let entries = [];
    try { entries = fs.readdirSync(base, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (!e.isDirectory() && !e.isSymbolicLink()) continue;
      const file = path.join(base, e.name, 'SKILL.md');
      let text, st;
      try { st = fs.statSync(file); text = fs.readFileSync(file, 'utf8'); } catch { continue; }
      const p = parseSkill(text);
      out.push({ agent, folder: e.name, name: p.name || e.name, description: p.description, file, mtime: st.mtimeMs, tokens: tokens(p.description) });
    }
  }
  return out.sort((a, b) => a.agent.localeCompare(b.agent) || a.folder.localeCompare(b.folder));
}

function readSkill(dirs, agent, name) {
  return fs.readFileSync(path.join(skillDir(dirs, agent, name), 'SKILL.md'), 'utf8');
}

// writes <name>/SKILL.md. An existing one is only replaced with overwrite (and goes to the trash first).
async function installSkill(dirs, agent, text, { overwrite = false, trash = null } = {}) {
  const p = parseSkill(text);
  if (!NAME_RE.test(p.name) || p.name.length > 64) throw new Error(`invalid skill name ${p.name}`);
  const dir = skillDir(dirs, agent, p.name);
  const file = path.join(dir, 'SKILL.md');
  if (fs.existsSync(file)) {
    if (!overwrite) return { ok: false, exists: true, file };
    if (trash) await trash(file); else fs.unlinkSync(file);
  }
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, p.text.endsWith('\n') ? p.text : p.text + '\n', 'utf8');
  fs.renameSync(tmp, file);
  return { ok: true, file, name: p.name };
}

// the whole skill folder goes to the trash (it can be brought back from there)
async function removeSkill(dirs, agent, name, trash) {
  const dir = skillDir(dirs, agent, name);
  if (!fs.existsSync(dir)) return { ok: true };
  await trash(dir);
  return { ok: true };
}

module.exports = { AGENTS, agentDirs, skillDir, listSkills, readSkill, installSkill, removeSkill };
