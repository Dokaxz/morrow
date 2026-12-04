'use strict';
// Skill factory, the text side (no file system, so the window can use it too).
// A skill is a folder with a SKILL.md: a YAML header with name and description, then Markdown
// instructions. Claude Code and Codex read the same format; only the folder they read differs.
const { t } = require('./i18n');

const NAME_MAX = 64;
const DESC_MAX = 1024;
const BODY_LINES_MAX = 500;
const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// passwords, tokens and keys that must never end up in a skill (it is a plain file the agents read)
const SECRET_RES = [
  /\bsk-(?:proj-|ant-[a-z0-9]+-)?[A-Za-z0-9_-]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  // "senha: abc12345", "api_key=..." with a literal value (not $VAR, <placeholder> or {var})
  /\b(?:password|senha|passwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret)\s*[:=]\s*["']?(?![$<{%(])[^\s"'`]{8,}/i,
];
const hasSecret = text => SECRET_RES.some(re => re.test(String(text || '')));

// "Daily da Bolt: PRs & issues" -> "daily-da-bolt-prs-issues"
function slugify(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, NAME_MAX).replace(/-+$/, '');
}

// what the model sends may come inside a ``` block or with a sentence before it
function cleanOutput(text) {
  let s = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  const fence = s.match(/```[a-z]*\n(---\n[\s\S]*?)\n```/i);
  if (fence) s = fence[1].trim();
  const i = s.indexOf('---\n');
  if (i > 0 && /^---\n[\s\S]*?\nname:/m.test(s.slice(i))) s = s.slice(i);
  return s;
}

function unquote(v) {
  const s = v.trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) { try { return JSON.parse(s); } catch { return s.slice(1, -1); } }
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) return s.slice(1, -1).replace(/''/g, "'");
  return s;
}

// the header fields we care about: plain, quoted and block (> >- | |-) values
function parseHeader(head) {
  const fields = {};
  const lines = head.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    const [, key, rest] = m;
    const block = rest.match(/^([>|])([+-]?)\s*$/);
    if (block) {
      const parts = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === '')) parts.push(lines[++i].trim());
      while (parts.length && parts[parts.length - 1] === '') parts.pop();
      fields[key] = block[1] === '>' ? parts.join(' ').replace(/\s+/g, ' ').trim() : parts.join('\n');
    } else if (rest.trim() === '') {
      // nested map (metadata: ...) or empty value: skip its indented lines
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) i++;
      fields[key] = '';
    } else fields[key] = unquote(rest);
  }
  return fields;
}

// SKILL.md text -> { ok, name, description, body, fields } or { ok: false }
function parseSkill(text) {
  const s = cleanOutput(text);
  const m = s.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/);
  if (!m) return { ok: false, text: s, name: '', description: '', body: s, fields: {} };
  const fields = parseHeader(m[1]);
  return { ok: true, text: s, name: String(fields.name || '').trim(), description: String(fields.description || '').trim(), body: m[2].replace(/^\n+/, '').replace(/\s+$/, ''), fields };
}

// what goes in the header: plain when YAML reads it back the same, quoted otherwise
function yamlValue(v) {
  const s = String(v).replace(/\s+/g, ' ').trim();
  const plain = /^[^\s"'#&*!|>%@`{}[\],?:-][^#]*$/.test(s) && !/:\s|\s#|:$/.test(s) && !/^(true|false|null|yes|no|on|off|~|[\d.+-]+)$/i.test(s);
  return plain ? s : JSON.stringify(s);
}
function buildSkill({ name, description, body }) {
  return `---\nname: ${name}\ndescription: ${yamlValue(description)}\n---\n\n${String(body || '').trim()}\n`;
}

// a rough count: the description stays loaded in every conversation of the agent
const tokens = s => Math.ceil(String(s || '').length / 4);

// problems before installing: errors stop the install, warnings only show
function checkSkill(parsed, { taken = [] } = {}) {
  const out = [];
  const err = (code, msg) => out.push({ level: 'error', code, msg });
  const warn = (code, msg) => out.push({ level: 'warn', code, msg });
  if (!parsed.ok) {
    err('header', t('O arquivo precisa começar com o cabeçalho: uma linha ---, name, description e outra linha ---.'));
    return out;
  }
  const { name, description, body } = parsed;
  if (!name) err('name', t('Falta o nome (name) no cabeçalho.'));
  else if (!NAME_RE.test(name)) err('name', t('O nome usa só letras minúsculas sem acento, números e hífens. Ex.: daily-da-bolt'));
  else if (name.length > NAME_MAX) err('name', t('O nome passa de {n} caracteres.', { n: NAME_MAX }));
  else if (/claude|anthropic/.test(name)) warn('name', t('Evite “claude” e “anthropic” no nome: a Anthropic reserva essas palavras.'));
  if (name && taken.includes(name)) warn('taken', t('Já existe uma skill “{name}”. Instalar substitui a que está lá.', { name }));
  if (!description) err('description', t('Falta a descrição (description) no cabeçalho. É por ela que o agente decide quando usar a skill.'));
  else if (description.length > DESC_MAX) err('description', t('A descrição passa de {n} caracteres.', { n: DESC_MAX }));
  else if (description.length < 60) warn('description', t('A descrição está curta. Diga o que a skill faz e quando usar, com frases que você falaria.'));
  if (!body.trim()) err('body', t('Faltam as instruções depois do cabeçalho.'));
  else if (body.split('\n').length > BODY_LINES_MAX) warn('long', t('As instruções passam de {n} linhas. Skills curtas funcionam melhor.', { n: BODY_LINES_MAX }));
  if (hasSecret(parsed.text)) err('secret', t('Parece haver uma senha, token ou chave no texto. Tire antes de instalar e diga onde ela fica guardada.'));
  return out;
}

// ---------- what the ChatGPT gets ----------
const LANG_NAME = { 'pt-BR': 'Brazilian Portuguese', en: 'English' };
const RULES = [
  'You write Agent Skills: a SKILL.md file that Claude Code and OpenAI Codex load on demand.',
  'Output ONLY the file content, starting with the line ---. No code fences, no comments before or after.',
  '',
  'Format:',
  '---',
  'name: <kebab-case: lowercase ASCII letters, digits and hyphens, at most 64 characters, specific to the job>',
  'description: <one line, at most 600 characters: what the skill does and when to use it, ending with the phrases the person would actually say to trigger it, in quotes. Third person.>',
  '---',
  '# <Title>',
  '<instructions>',
  '',
  'How to write the instructions:',
  '- The reader is a capable coding agent that does not know this person, their clients or their conventions. Include only what it would not know: names, paths, commands, conventions, decisions and pitfalls taken from the request and the context.',
  '- Never invent facts that are not in the request or the context. When something essential is missing, add a step that asks the person instead of guessing.',
  '- Numbered steps for the workflow, imperative voice, each step concrete (which file, command or check). Add a short "Done when" list and a "Do not" list when they help.',
  '- Keep it under 200 lines. Concrete examples beat long explanations.',
  '- Never include passwords, tokens, API keys, document numbers or other secrets, even if they appear in the context; say where the person keeps them instead.',
  '- Text only: no scripts and no other files. When a step needs a command, write the command inline.',
  '- It must work in both Claude Code and Codex: describe generic actions (read a file, run a command, search the code) instead of tool names of one agent.',
];
function rules(lang) {
  return [...RULES, `- Write the description and the instructions in ${LANG_NAME[lang] || 'English'}. The name stays ASCII without accents.`].join('\n');
}

// a new skill from what the person wants and the context the window gathered
function generationPrompt({ problem, context = '', lang = 'pt-BR', taken = [] }) {
  const avoid = taken.length ? `\n- Do not use these names, they already exist: ${taken.slice(0, 80).join(', ')}.` : '';
  return {
    instructions: rules(lang) + avoid,
    input: `## What the person wants the skill to do\n${String(problem || '').trim()}\n\n## Context\n${String(context || '').trim() || '(none)'}`,
  };
}

// the same skill, changed as asked
function refinePrompt({ current, request, lang = 'pt-BR' }) {
  return {
    instructions: `${rules(lang)}\n\nYou get the current SKILL.md and a change request. Return the whole updated file in the same format, changing only what the request needs. Keep the name unless the request asks to change it.`,
    input: `## Current SKILL.md\n${String(current || '').trim()}\n\n## Change request\n${String(request || '').trim()}`,
  };
}

module.exports = {
  NAME_MAX, DESC_MAX, NAME_RE, slugify, cleanOutput, parseSkill, buildSkill, checkSkill, hasSecret, tokens,
  generationPrompt, refinePrompt,
};
