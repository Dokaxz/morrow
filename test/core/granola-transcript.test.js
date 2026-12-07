'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseTranscript, transcriptToMarkdown, meetingToNote } = require('../../src/core/granola.js');

test('parseTranscript reads JSON, XML and plain text pages', () => {
  assert.deepEqual(parseTranscript(JSON.stringify({ transcript: '[10:00:00] Lucas: oi', truncated: true, next_offset: 20 })), { text: '[10:00:00] Lucas: oi', nextOffset: 20, unavailable: null });
  assert.deepEqual(parseTranscript(JSON.stringify({ transcript: 'fim', truncated: false, next_offset: 99 })).nextOffset, null);
  assert.equal(parseTranscript(JSON.stringify({ transcript: null, transcript_unavailable: 'transcript_pending' })).unavailable, 'transcript_pending');
  assert.equal(parseTranscript(JSON.stringify({ meetings: [{ transcript: 'em lote' }] })).text, 'em lote');
  const x = parseTranscript('<transcript meeting_id="a" next_offset="40" truncated="true">\n[10:00:00] Ana: &quot;oi&quot;\n</transcript>');
  assert.deepEqual(x, { text: '[10:00:00] Ana: "oi"', nextOffset: 40, unavailable: null });
  assert.equal(parseTranscript('<transcript transcript_unavailable="no_transcript" />').unavailable, 'no_transcript');
  assert.deepEqual(parseTranscript('Lucas: texto corrido'), { text: 'Lucas: texto corrido', nextOffset: null, unavailable: null });
});

test('transcriptToMarkdown makes one paragraph per turn, with time and speaker', () => {
  const md = transcriptToMarkdown('[10:12:09] Lucas: oi\n\n[2026-12-08 09:05:00 -03:00] Speaker A: e aí: tudo?\n[10:13:00] sem nome\nlinha solta');
  assert.equal(md, '**10:12 · Lucas:** oi\n\n**09:05 · Speaker A:** e aí: tudo?\n\n**10:13:** sem nome\n\nlinha solta');
});

test('the note gets a Transcrição section after the summary only when there is one', () => {
  const m = { id: 'x', title: 'Daily', meetingAt: '2026-12-07T10:00:00-03:00', url: 'u', participants: [], folders: [], summary: '### Ponto\n\n- ok', privateNotes: '' };
  assert.doesNotMatch(meetingToNote(m, null).content, /Transcrição/);
  const note = meetingToNote(m, null, '[10:01:00] Lucas: bom dia').content;
  assert.ok(note.indexOf('## Resumo') < note.indexOf('## Transcrição'));
  assert.match(note, /## Transcrição\n\n\*\*10:01 · Lucas:\*\* bom dia\n/);
});
