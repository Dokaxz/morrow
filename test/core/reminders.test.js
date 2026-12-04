'use strict';
// node --test  (or npm test)
const test = require('node:test');
const assert = require('node:assert/strict');
const i18n = require('../../src/core/i18n');
const { parseLine, nextOccurrence, buildLine, ymd, hm } = require('../../src/core/reminders/parse.js');

test.afterEach(() => i18n.setLang('pt-BR'));

test('parseLine reads a reminder with a time', () => {
  const r = parseLine('- [ ] Ligar pro dentista (@2026-12-02 14:30)', 'Notas/Saúde.md', 4);
  assert.equal(r.title, 'Ligar pro dentista');
  assert.equal(r.date, '2026-12-02');
  assert.equal(r.time, '14:30');
  assert.equal(r.at, new Date(2026, 11, 2, 14, 30).getTime());
  assert.equal(r.done, false);
  assert.equal(r.recur, null);
  assert.equal(r.file, 'Notas/Saúde.md');
  assert.equal(r.line, 4);
});

test('parseLine without a time fires at 09:00', () => {
  const r = parseLine('- [ ] Pagar a conta (@2026-12-10)', 'a.md', 0);
  assert.equal(r.time, null);
  assert.equal(r.at, new Date(2026, 11, 10, 9, 0).getTime());
});

test('parseLine marks [x] and [X] tasks as done', () => {
  assert.equal(parseLine('- [x] Feito (@2026-12-02 08:00)', 'a.md', 0).done, true);
  assert.equal(parseLine('- [X] Feito (@2026-12-02 08:00)', 'a.md', 0).done, true);
});

test('parseLine accepts other list markers and a single-digit hour', () => {
  const r = parseLine('1. [ ] Reunião (@2026-12-02 8:05)', 'a.md', 0);
  assert.equal(r.title, 'Reunião');
  assert.equal(r.time, '08:05');
});

test('parseLine rejects invalid dates', () => {
  assert.equal(parseLine('- [ ] Nunca (@2026-02-30 10:00)', 'a.md', 0), null);
  assert.equal(parseLine('- [ ] Nunca (@2026-13-01)', 'a.md', 0), null);
});

test('parseLine ignores lines without (@...) or without a task box', () => {
  assert.equal(parseLine('- [ ] Só uma tarefa', 'a.md', 0), null);
  assert.equal(parseLine('Texto solto (@2026-12-02 10:00)', 'a.md', 0), null);
  assert.equal(parseLine('', 'a.md', 0), null);
});

test('parseLine cleans Markdown out of the title and falls back when it is empty', () => {
  const r = parseLine('- [ ] Ler **[[Plano|o plano]]** e [o link](https://x.y) (@2026-12-02 10:00)', 'a.md', 0);
  assert.equal(r.title, 'Ler o plano e o link');
  assert.equal(parseLine('- [ ] (@2026-12-02 10:00)', 'a.md', 0).title, '(sem título)');
});

test('parseLine reads the repeat in Portuguese and English', () => {
  const cases = {
    'todo dia': 'daily',
    'dias úteis': 'weekdays',
    'toda semana': 'weekly',
    'todo mês': 'monthly',
    'todo ano': 'yearly',
    'every day': 'daily',
    'every weekday': 'weekdays',
    'every week': 'weekly',
    'every month': 'monthly',
    'every year': 'yearly',
  };
  for (const [words, id] of Object.entries(cases)) {
    const r = parseLine(`- [ ] Tomar remédio (@2026-12-02 08:00) 🔁 ${words}`, 'a.md', 0);
    assert.equal(r.recur, id, words);
    assert.equal(r.title, 'Tomar remédio', words);
  }
});

test('parseLine leaves recur empty for an unknown repeat', () => {
  const r = parseLine('- [ ] Algo (@2026-12-02 08:00) 🔁 de vez em quando', 'a.md', 0);
  assert.equal(r.recur, null);
  assert.equal(r.title, 'Algo');
});

test('nextOccurrence on weekdays skips the weekend', () => {
  // 2026-12-04 is a Friday
  const fri = new Date(2026, 11, 4, 9, 0).getTime();
  const next = nextOccurrence('2026-12-04', '09:00', 'weekdays', fri);
  assert.equal(ymd(next), '2026-12-07');
  assert.equal(next.getDay(), 1);
  assert.equal(hm(next), '09:00');
});

test('nextOccurrence monthly on the 31st clamps to short months and comes back', () => {
  const jan31 = new Date(2026, 0, 31, 10, 0).getTime();
  const feb = nextOccurrence('2026-01-31', '10:00', 'monthly', jan31);
  assert.equal(ymd(feb), '2026-02-28');
  const mar = nextOccurrence('2026-01-31', '10:00', 'monthly', feb.getTime());
  assert.equal(ymd(mar), '2026-03-31');
});

test('nextOccurrence handles daily, weekly, yearly and no repeat', () => {
  const after = new Date(2026, 11, 2, 8, 0).getTime();
  assert.equal(ymd(nextOccurrence('2026-12-02', '08:00', 'daily', after)), '2026-12-03');
  assert.equal(ymd(nextOccurrence('2026-12-02', '08:00', 'weekly', after)), '2026-12-09');
  assert.equal(ymd(nextOccurrence('2024-02-29', '08:00', 'yearly', new Date(2024, 1, 29, 8, 0).getTime())), '2025-02-28');
  // without a repeat the date stays as it is, even in the past
  assert.equal(ymd(nextOccurrence('2026-12-02', '08:00', null, after)), '2026-12-02');
  // without a time it uses 09:00
  assert.equal(hm(nextOccurrence('2026-12-02', null, null, 0)), '09:00');
});

test('buildLine writes the line back in the reminder format', () => {
  assert.equal(
    buildLine({ text: 'Tomar remédio', date: '2026-12-02', time: '08:00', recur: 'daily' }),
    '- [ ] Tomar remédio (@2026-12-02 08:00) 🔁 todo dia',
  );
  assert.equal(buildLine({ text: 'Pagar a conta', date: '2026-12-10', done: true }), '- [x] Pagar a conta (@2026-12-10)');
});

test('buildLine drops an old date, repeat and line breaks from the text', () => {
  assert.equal(
    buildLine({ text: 'Ligar\npro dentista (@2026-01-01 10:00) 🔁 todo dia', date: '2026-12-02', time: '14:30' }),
    '- [ ] Ligar pro dentista (@2026-12-02 14:30)',
  );
  assert.equal(buildLine({ text: '   ', date: '2026-12-02' }), '- [ ] Lembrete (@2026-12-02)');
});

test('buildLine writes the repeat in the current language, and parseLine reads it back', () => {
  i18n.setLang('en');
  const line = buildLine({ text: 'Standup', date: '2026-12-07', time: '09:30', recur: 'weekdays' });
  assert.equal(line, '- [ ] Standup (@2026-12-07 09:30) 🔁 every weekday');
  const r = parseLine(line, 'a.md', 0);
  assert.equal(r.recur, 'weekdays');
  assert.equal(r.time, '09:30');
});
