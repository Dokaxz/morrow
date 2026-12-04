'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { agentDirs, listSkills, readSkill, installSkill, removeSkill, skillDir } = require('../../src/core/skill-store');

function sandbox() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-skills-'));
  fs.mkdirSync(path.join(home, '.claude'));
  return { home, dirs: agentDirs(home, {}) };
}
const skill = (name, desc = 'Faz uma coisa útil quando o Lucas pede, com as frases que ele diria.') => `---\nname: ${name}\ndescription: ${desc}\n---\n\n# ${name}\n\n1. passo\n`;
const toTrash = bin => async p => { bin.push(p); fs.rmSync(p, { recursive: true, force: true }); };

test('the folders: Claude Code under ~/.claude, Codex under ~/.agents; available only if the agent is there', () => {
  const { home, dirs } = sandbox();
  assert.equal(dirs.claude.dir, path.join(home, '.claude', 'skills'));
  assert.equal(dirs.claude.available, true);
  assert.equal(dirs.codex.dir, path.join(home, '.agents', 'skills'));
  assert.equal(dirs.codex.available, false);
  assert.equal(agentDirs(home, { CLAUDE_CONFIG_DIR: path.join(home, 'cfg') }).claude.dir, path.join(home, 'cfg', 'skills'));
});

test('install, list, read and remove a skill', async () => {
  const { dirs } = sandbox();
  const r = await installSkill(dirs, 'claude', skill('daily-da-bolt'));
  assert.equal(r.ok, true);
  assert.equal(fs.readFileSync(r.file, 'utf8'), skill('daily-da-bolt'));
  await installSkill(dirs, 'codex', skill('outra'));
  const list = listSkills(dirs);
  assert.deepEqual(list.map(s => `${s.agent}/${s.folder}`), ['claude/daily-da-bolt', 'codex/outra']);
  assert.ok(list[0].tokens > 0);
  assert.match(readSkill(dirs, 'codex', 'outra'), /name: outra/);
  const bin = [];
  await removeSkill(dirs, 'claude', 'daily-da-bolt', toTrash(bin));
  assert.equal(bin.length, 1);
  assert.deepEqual(listSkills(dirs).map(s => s.folder), ['outra']);
});

test('an existing skill is only replaced when asked, and the old file goes to the trash', async () => {
  const { dirs } = sandbox();
  await installSkill(dirs, 'claude', skill('abc'));
  const again = await installSkill(dirs, 'claude', skill('abc', 'Outra descrição, maior e diferente da primeira versão da skill.'));
  assert.equal(again.exists, true);
  assert.match(readSkill(dirs, 'claude', 'abc'), /Faz uma coisa/);
  const bin = [];
  const r = await installSkill(dirs, 'claude', skill('abc', 'Outra descrição, maior e diferente da primeira versão da skill.'), { overwrite: true, trash: toTrash(bin) });
  assert.equal(r.ok, true);
  assert.equal(bin.length, 1);
  assert.match(readSkill(dirs, 'claude', 'abc'), /Outra descrição/);
});

test('names that would leave the skills folder are refused', async () => {
  const { dirs } = sandbox();
  await assert.rejects(installSkill(dirs, 'claude', skill('../fora')));
  assert.throws(() => skillDir(dirs, 'claude', '..'));
  assert.throws(() => skillDir(dirs, 'claude', 'a/b'));
  assert.throws(() => skillDir(dirs, 'gemini', 'abc'));
});
