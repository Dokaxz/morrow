'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseContent, setContent, newPiece, parseWhen } = require('../../src/core/content');

const PT = `---
etapa: roteiro
formato: vídeo
publicar: 2026-12-12 18:00
---

# Como organizo 3 clientes

## Roteiro
`;

test('reads a piece written in Portuguese', () => {
  const p = parseContent(PT, 'C:\\notas\\Canal\\Conteúdo\\x.md');
  assert.equal(p.stage, 'script');
  assert.equal(p.format, 'video');
  assert.equal(p.date, '2026-12-12');
  assert.equal(p.time, '18:00');
  assert.equal(p.title, 'Como organizo 3 clientes');
  assert.equal(p.at, new Date(2026, 11, 12, 18, 0).getTime());
});

test('reads English words, accents and case loosely', () => {
  const p = parseContent('---\nStage: Editing\nformat: carousel\npublish: 2026-01-05\n---\nbody', '/n/Meu post.md');
  assert.equal(p.stage, 'editing');
  assert.equal(p.format, 'carousel');
  assert.equal(p.time, null);
  assert.equal(p.title, 'Meu post');
  assert.equal(parseContent('---\netapa: Gravacao\n---\n', '/a.md').stage, 'recording');
});

test('a note without a stage is not a piece', () => {
  assert.equal(parseContent('# Só uma nota\n', '/a.md'), null);
  assert.equal(parseContent('---\ntags: x\n---\n', '/a.md'), null);
  assert.equal(parseContent('---\netapa: qualquer\n---\n', '/a.md'), null);
});

test('changes the stage keeping the note language and the other lines', () => {
  const out = setContent(PT, { stage: 'published' }, 'en');
  assert.match(out, /^etapa: publicado$/m);
  assert.match(out, /^formato: vídeo$/m);
  assert.match(out, /## Roteiro/);
  assert.equal(parseContent(out, '/x.md').stage, 'published');
});

test('adds, changes and removes the publish date', () => {
  let out = setContent('---\nstage: idea\n---\n# X\n', { publish: { date: '2026-02-01', time: '10:30' } }, 'pt-BR');
  assert.match(out, /^publish: 2026-02-01 10:30$/m);
  out = setContent(out, { publish: null });
  assert.doesNotMatch(out, /publish/);
  assert.equal(parseContent(out, '/x.md').date, null);
});

test('keeps Windows line endings and creates the frontmatter when missing', () => {
  const crlf = setContent('---\r\netapa: ideia\r\n---\r\n# X\r\n', { stage: 'script' });
  assert.ok(crlf.includes('etapa: roteiro\r\n'));
  const fresh = setContent('# Só texto\n', { stage: 'idea' }, 'pt-BR');
  assert.ok(fresh.startsWith('---\netapa: ideia\n---\n# Só texto'));
});

test('new piece has the frontmatter and an outline', () => {
  const pt = newPiece({ title: 'Tour do Escritório', format: 'video', stage: 'idea', date: '2026-12-20', time: '18:00' }, 'pt-BR');
  const p = parseContent(pt, '/x.md');
  assert.deepEqual([p.stage, p.format, p.date, p.time, p.title], ['idea', 'video', '2026-12-20', '18:00', 'Tour do Escritório']);
  assert.match(pt, /^etapa: ideia$/m);
  assert.match(pt, /^## /m);
  const en = newPiece({ title: 'Post', format: 'carousel' }, 'en');
  assert.match(en, /^stage: idea$/m);
  assert.match(en, /^format: carousel$/m);
  assert.doesNotMatch(en, /publish/);
});

test('parseWhen', () => {
  assert.deepEqual(parseWhen('2026-03-04 9:05'), { date: '2026-03-04', time: '09:05' });
  assert.deepEqual(parseWhen('amanhã'), { date: null, time: null });
});
