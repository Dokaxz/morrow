'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { slugify, parseSkill, buildSkill, checkSkill, hasSecret, generationPrompt, refinePrompt, cleanOutput } = require('../../src/core/skill-text');

const GOOD = `---
name: daily-da-bolt
description: >-
  Monta a fala da daily da Bolt (Ontem, Hoje, Bloqueios) a partir dos PRs e
  das issues. Use quando o Lucas disser "minha daily da Bolt".
---

# Daily da Bolt

1. Liste os PRs abertos.
`;

test('slugify makes a skill name from free text', () => {
  assert.equal(slugify('Daily da Bolt: PRs & issues'), 'daily-da-bolt-prs-issues');
  assert.equal(slugify('  Revisão de código!  '), 'revisao-de-codigo');
  assert.ok(slugify('x'.repeat(100)).length <= 64);
});

test('parseSkill reads a folded description and the body', () => {
  const p = parseSkill(GOOD);
  assert.equal(p.ok, true);
  assert.equal(p.name, 'daily-da-bolt');
  assert.match(p.description, /^Monta a fala da daily da Bolt .* "minha daily da Bolt"\.$/);
  assert.match(p.body, /^# Daily da Bolt/);
});

test('parseSkill takes the file out of a code block and drops a sentence before it', () => {
  const p = parseSkill('Aqui está:\n```markdown\n' + GOOD + '```');
  assert.equal(p.ok, true);
  assert.equal(p.name, 'daily-da-bolt');
  assert.equal(cleanOutput('```\n---\nname: a\n---\nx\n```'), '---\nname: a\n---\nx');
});

test('parseSkill reads quoted values and CRLF files', () => {
  const p = parseSkill('---\r\nname: "abc"\r\ndescription: \'It\'\'s: fine\'\r\n---\r\nbody\r\n');
  assert.equal(p.name, 'abc');
  assert.equal(p.description, "It's: fine");
  assert.equal(p.body, 'body');
});

test('buildSkill writes a header that parseSkill reads back the same', () => {
  for (const description of ['Simple text without specials', 'Use quando: "minha daily" # hoje', '- starts with a dash', 'yes']) {
    const text = buildSkill({ name: 'abc', description, body: '# T\n\nstep' });
    const p = parseSkill(text);
    assert.equal(p.name, 'abc');
    assert.equal(p.description, description);
    assert.equal(p.body, '# T\n\nstep');
  }
});

test('checkSkill accepts a good skill and blocks a bad name, no header and missing parts', () => {
  assert.deepEqual(checkSkill(parseSkill(GOOD)).filter(x => x.level === 'error'), []);
  const codes = text => checkSkill(parseSkill(text)).filter(x => x.level === 'error').map(x => x.code);
  assert.deepEqual(codes('# só o corpo'), ['header']);
  assert.deepEqual(codes('---\nname: Daily Bolt\ndescription: x\n---\nbody'), ['name']);
  assert.deepEqual(codes('---\nname: ok\n---\n'), ['description', 'body']);
});

test('checkSkill warns about a taken name and a short description', () => {
  const w = checkSkill(parseSkill('---\nname: abc\ndescription: curta\n---\nbody'), { taken: ['abc'] }).map(x => x.code);
  assert.ok(w.includes('taken'));
  assert.ok(w.includes('description'));
});

test('secrets are caught, references to where they live are not', () => {
  assert.equal(hasSecret('token: ghp_' + 'a'.repeat(36)), true);
  assert.equal(hasSecret('senha: Bolt@2026!x'), true);
  assert.equal(hasSecret('OPENAI_API_KEY=sk-proj-' + 'b'.repeat(30)), true);
  assert.equal(hasSecret('api_key: $GITHUB_TOKEN'), false);
  assert.equal(hasSecret('o token fica no 1Password, em "Bolt / Datadog"'), false);
  const errs = checkSkill(parseSkill('---\nname: abc\ndescription: faz algo útil quando o Lucas pede, com frases que ele diria sempre\n---\nUse a chave AKIA' + 'A'.repeat(16)));
  assert.deepEqual(errs.map(x => x.code), ['secret']);
});

test('the prompts carry the request, the context, the language and the names to avoid', () => {
  const g = generationPrompt({ problem: 'daily da Bolt', context: 'Área: Bolt', lang: 'pt-BR', taken: ['morrow-daily'] });
  assert.match(g.instructions, /Brazilian Portuguese/);
  assert.match(g.instructions, /morrow-daily/);
  assert.match(g.input, /daily da Bolt[\s\S]*Área: Bolt/);
  assert.match(generationPrompt({ problem: 'x', lang: 'en' }).instructions, /in English/);
  assert.match(generationPrompt({ problem: 'x' }).input, /\(none\)/);
  const r = refinePrompt({ current: GOOD, request: 'mais curta' });
  assert.match(r.input, /daily-da-bolt[\s\S]*mais curta/);
});
