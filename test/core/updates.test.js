'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { releaseNotesText, isNewer } = require('../../src/core/updates');

// release notes as GitHub sends them to the app (HTML), with both languages like the CHANGELOG
const NOTES = '<h2>How to install</h2><p>Download it.</p><h2>Para instalar</h2><p>Baixe.</p>'
  + '<h3>New</h3><ul><li>English item</li></ul><h3>Fixes</h3><ul><li>English fix</li></ul>'
  + '<h3>Novidades</h3><ul><li>Item em português</li></ul><h3>Correções</h3><ul><li>Correção</li></ul>'
  + '<p><strong>Full Changelog</strong>: https://github.com/lucasfbb/morrow/compare/v1...v2</p>';

test('in English the dialog shows only the English part', () => {
  const text = releaseNotesText(NOTES, 'en');
  assert.match(text, /^### New/);
  assert.match(text, /English fix/);
  assert.doesNotMatch(text, /Novidades|português|How to install|Full Changelog/);
});

test('in Portuguese the dialog shows only the Portuguese part', () => {
  const text = releaseNotesText(NOTES, 'pt-BR');
  assert.match(text, /^### Novidades/);
  assert.match(text, /Correção/);
  assert.doesNotMatch(text, /English|Para instalar|Full Changelog/);
});

test('old releases with only one language show that language', () => {
  const onlyPt = '<h3>Novidades</h3><ul><li>Só português</li></ul>';
  const onlyEn = '<h3>Fixes</h3><ul><li>Only English</li></ul>';
  assert.match(releaseNotesText(onlyPt, 'en'), /Só português/);
  assert.match(releaseNotesText(onlyEn, 'pt-BR'), /Only English/);
});

test('isNewer compares versions number by number', () => {
  assert.equal(isNewer('0.16.0', '0.15.3'), true);
  assert.equal(isNewer('0.15.10', '0.15.9'), true);
  assert.equal(isNewer('0.15.3', '0.15.3'), false);
  assert.equal(isNewer('0.15.2', '0.15.3'), false);
  assert.equal(isNewer(null, '0.15.3'), false);
});
