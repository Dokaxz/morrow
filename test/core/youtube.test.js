'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const yt = require('../../src/core/youtube');
const content = require('../../src/core/content');

const ID = 'UCabcdefghijklmnopqrstuv';
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <link rel="self" href="http://www.youtube.com/feeds/videos.xml?channel_id=${ID}"/>
 <yt:channelId>abcdefghijklmnopqrstuv</yt:channelId>
 <title>Dev &amp; PJ</title>
 <link rel="alternate" href="https://www.youtube.com/channel/${ID}"/>
 <entry>
  <yt:videoId>AAAAAAAAAAA</yt:videoId>
  <title>Quanto ganha um dev PJ em 2026?</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=AAAAAAAAAAA"/>
  <published>2026-12-05T21:00:00+00:00</published>
  <media:group>
   <media:thumbnail url="https://i1.ytimg.com/vi/AAAAAAAAAAA/hqdefault.jpg" width="480" height="360"/>
   <media:community><media:statistics views="1234"/></media:community>
  </media:group>
 </entry>
 <entry>
  <yt:videoId>BBBBBBBBBBB</yt:videoId>
  <title>Notion ou Morrow? &#x1F914;</title>
  <link rel="alternate" href="https://www.youtube.com/shorts/BBBBBBBBBBB"/>
  <published>2026-12-03T12:00:00+00:00</published>
  <media:group><media:community><media:statistics views="87"/></media:community></media:group>
 </entry>
</feed>`;

test('parseChannelInput takes a channel id, a link or an @handle', () => {
  assert.deepEqual(yt.parseChannelInput(ID), { id: ID });
  assert.deepEqual(yt.parseChannelInput(`https://www.youtube.com/channel/${ID}?si=x`), { id: ID });
  assert.deepEqual(yt.parseChannelInput('@lucas.dev'), { path: '/@lucas.dev' });
  assert.deepEqual(yt.parseChannelInput('https://youtube.com/@lucasdev/videos'), { path: '/@lucasdev' });
  assert.deepEqual(yt.parseChannelInput('m.youtube.com/c/OldName'), { path: '/c/OldName' });
  assert.equal(yt.parseChannelInput('https://youtu.be/AAAAAAAAAAA'), null);
  assert.equal(yt.parseChannelInput('meu canal'), null);
  assert.equal(yt.parseChannelInput(''), null);
});

test('channelIdFromHtml reads the canonical link of a channel page', () => {
  assert.equal(yt.channelIdFromHtml(`<html><link rel="canonical" href="https://www.youtube.com/channel/${ID}"></html>`), ID);
  assert.equal(yt.channelIdFromHtml(`{"externalId":"${ID}"}`), ID);
  assert.equal(yt.channelIdFromHtml('<html>nothing</html>'), null);
});

test('parseFeed reads the channel and its videos, with views and shorts', () => {
  const r = yt.parseFeed(FEED);
  assert.deepEqual(r.channel, { id: ID, title: 'Dev & PJ', url: `https://www.youtube.com/channel/${ID}` });
  assert.equal(r.videos.length, 2);
  assert.deepEqual(r.videos[0], { id: 'AAAAAAAAAAA', title: 'Quanto ganha um dev PJ em 2026?', url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA', published: '2026-12-05T21:00:00+00:00', views: 1234, thumb: 'https://i1.ytimg.com/vi/AAAAAAAAAAA/hqdefault.jpg', short: false });
  assert.equal(r.videos[1].title, 'Notion ou Morrow? 🤔');
  assert.equal(r.videos[1].short, true);
  assert.equal(r.videos[1].views, 87);
});

test('videoIdOf finds the id in the usual links', () => {
  assert.equal(yt.videoIdOf('https://www.youtube.com/watch?v=AAAAAAAAAAA&t=3'), 'AAAAAAAAAAA');
  assert.equal(yt.videoIdOf('https://youtu.be/BBBBBBBBBBB'), 'BBBBBBBBBBB');
  assert.equal(yt.videoIdOf('https://www.youtube.com/shorts/BBBBBBBBBBB'), 'BBBBBBBBBBB');
  assert.equal(yt.videoIdOf('https://example.com'), null);
});

test('matchPieces: the link a piece keeps first, then a title close enough; one video per piece', () => {
  const { videos } = yt.parseFeed(FEED);
  const pieces = [
    { file: 'a.md', title: 'Quanto ganha um dev PJ' },
    { file: 'b.md', title: 'Qualquer nome', video: 'https://youtu.be/BBBBBBBBBBB' },
    { file: 'c.md', title: 'Quanto ganha um dev PJ em 2026' },
    { file: 'd.md', title: 'Minha rotina' },
  ];
  const m = yt.matchPieces(pieces, videos);
  assert.equal(m.get('b.md').id, 'BBBBBBBBBBB');
  assert.equal(m.get('c.md').id, 'AAAAAAAAAAA'); // the closest title wins the video
  assert.equal(m.has('a.md'), false);
  assert.equal(m.has('d.md'), false);
});

test('titleScore ignores case, accents and punctuation', () => {
  assert.equal(yt.titleScore('Notion ou Morrow?', 'notion OU morrow'), 1);
  assert.ok(yt.titleScore('Primeira semana com cliente novo', 'Minha primeira semana com cliente novo') >= 0.75);
  assert.ok(yt.titleScore('Minha rotina de dev', 'Quanto ganha um dev PJ') < 0.5);
});

test('a piece keeps the link of its video in the frontmatter', () => {
  let text = '---\netapa: edição\nformato: vídeo\n---\n\n# Oi\n';
  text = content.setContent(text, { stage: 'published', video: 'https://youtu.be/AAAAAAAAAAA' });
  assert.match(text, /^vídeo: https:\/\/youtu\.be\/AAAAAAAAAAA$/m);
  assert.equal(content.parseContent(text, 'x.md').video, 'https://youtu.be/AAAAAAAAAAA');
  assert.equal(content.parseContent(text, 'x.md').stage, 'published');
  const en = content.setContent('---\nstage: editing\n---\n# Hi\n', { video: 'https://youtu.be/AAAAAAAAAAA' });
  assert.match(en, /^video: https/m);
});
