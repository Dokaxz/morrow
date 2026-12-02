'use strict';
// node --test  (or npm test)
const test = require('node:test');
const assert = require('node:assert/strict');
const i18n = require('../../src/core/i18n');

test.afterEach(() => i18n.setLang('pt-BR'));

test('resolveLang follows the system when set to auto', () => {
  assert.equal(i18n.resolveLang('auto', ['pt-BR']), 'pt-BR');
  assert.equal(i18n.resolveLang('auto', ['pt-PT', 'en-US']), 'pt-BR');
  assert.equal(i18n.resolveLang('auto', ['en-US']), 'en');
  assert.equal(i18n.resolveLang('auto', ['es-ES']), 'en');
  assert.equal(i18n.resolveLang('auto', []), 'en');
});

test('a language picked by hand wins over the system', () => {
  assert.equal(i18n.resolveLang('en', ['pt-BR']), 'en');
  assert.equal(i18n.resolveLang('pt-BR', ['en-US']), 'pt-BR');
});

test('t() returns the Portuguese key in Portuguese and the translation in English', () => {
  i18n.setLang('pt-BR');
  assert.equal(i18n.t('Nova nota'), 'Nova nota');
  i18n.setLang('en');
  assert.equal(i18n.t('Nova nota'), 'New note');
});

test('t() fills placeholders and keeps unknown keys as they are', () => {
  i18n.setLang('en');
  assert.equal(i18n.t('Nota criada: {name}', { name: 'Plano' }), 'Note created: Plano');
  assert.equal(i18n.t('texto que não existe {x}', { x: 1 }), 'texto que não existe 1');
});

test('tn() picks singular or plural', () => {
  i18n.setLang('en');
  assert.equal(i18n.tn(1, '{n} nota', '{n} notas'), '1 note');
  assert.equal(i18n.tn(3, '{n} nota', '{n} notas'), '3 notes');
});

test('tv() translates stored Portuguese values, keeping the incident severity', () => {
  i18n.setLang('en');
  assert.equal(i18n.tv('aprovado'), 'approved');
  assert.equal(i18n.tv('incidente SEV-2'), 'incident SEV-2');
});

test('fmtDate() follows the language', () => {
  i18n.setLang('pt-BR');
  assert.equal(i18n.fmtDate('2026-12-03'), '03/12/2026');
  i18n.setLang('en');
  assert.equal(i18n.fmtDate('2026-12-03'), '12/03/2026');
});
