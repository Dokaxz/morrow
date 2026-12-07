'use strict';
// YouTube, read-only and without sign-in: the channel's public feed
// (youtube.com/feeds/videos.xml?channel_id=UC...) has its latest 15 public videos, with title, date
// and views. A handle (@name) is turned into the channel id by reading the channel page once.

const CHANNEL_ID = /^UC[\w-]{22}$/;

// what the person typed: a channel id, a /channel/ link, @handle, a youtube.com/@handle link, or an
// old /c/ or /user/ link. { id } | { path: '/@name' } | null
function parseChannelInput(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (CHANNEL_ID.test(s)) return { id: s };
  if (/^@[\w.-]{2,100}$/.test(s)) return { path: '/' + s };
  s = s.replace(/^(https?:\/\/)?(www\.|m\.)?/i, '');
  const m = s.match(/^youtube\.com(\/[^?#]*)/i);
  if (!m) return null;
  const p = m[1].replace(/\/+$/, '');
  const ch = p.match(/^\/channel\/(UC[\w-]{22})/);
  if (ch) return { id: ch[1] };
  const h = p.match(/^\/(@[\w.-]{2,100})/);
  if (h) return { path: '/' + h[1] };
  const old = p.match(/^\/(c|user)\/([\w.-]{1,100})/);
  if (old) return { path: `/${old[1]}/${old[2]}` };
  return null;
}

// the channel id in a channel page (the canonical link first; the page has other channels' ids too)
function channelIdFromHtml(html) {
  const s = String(html || '');
  const m = s.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)
    || s.match(/"externalId":"(UC[\w-]{22})"/)
    || s.match(/<meta itemprop="identifier" content="(UC[\w-]{22})"/);
  return m ? m[1] : null;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s => String(s || '').replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : all; }
  return ENT[e.toLowerCase()] ?? all;
});
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1].trim()) : null; };
const attr = (xml, name, a) => { const m = xml.match(new RegExp(`<${name}\\s[^>]*?${a}="([^"]*)"`)); return m ? decode(m[1]) : null; };

// { channel: { id, title, url }, videos: [{ id, title, url, published, views, thumb, short }] }
function parseFeed(xml) {
  const s = String(xml || '');
  const head = s.split('<entry>')[0];
  const id = tag(head, 'yt:channelId');
  const channel = { id: id ? (id.startsWith('UC') ? id : 'UC' + id) : null, title: tag(head, 'title') || '', url: attr(head, 'link rel="alternate"', 'href') || null };
  const videos = [];
  for (const m of s.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const vid = tag(e, 'yt:videoId');
    if (!vid) continue;
    const url = attr(e, 'link rel="alternate"', 'href') || `https://www.youtube.com/watch?v=${vid}`;
    const views = attr(e, 'media:statistics', 'views');
    videos.push({
      id: vid,
      title: tag(e, 'title') || '',
      url,
      published: tag(e, 'published'),
      views: views != null && views !== '' ? Number(views) : null,
      thumb: attr(e, 'media:thumbnail', 'url'),
      short: /\/shorts\//.test(url),
    });
  }
  return { channel, videos };
}

// the video id in a link a piece keeps ("video: https://youtu.be/abc")
function videoIdOf(link) {
  const s = String(link || '');
  const m = s.match(/(?:v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})/) || s.match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}

const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = s => new Set(fold(s).split(' ').filter(w => w.length > 2));
// how alike two titles are (0..1): the same words, ignoring case, accents and punctuation
function titleScore(a, b) {
  const fa = fold(a), fb = fold(b);
  if (!fa || !fb) return 0;
  if (fa === fb) return 1;
  const wa = words(a), wb = words(b);
  if (!wa.size || !wb.size) return 0;
  let both = 0;
  for (const w of wa) if (wb.has(w)) both++;
  return both / Math.max(wa.size, wb.size);
}

// pairs pieces with videos: first the link the piece keeps, then a title that matches well enough.
// Each video goes to one piece at most. -> Map(piece.file -> video)
function matchPieces(pieces, videos, min = 0.75) {
  const out = new Map();
  const used = new Set();
  const byId = new Map(videos.map(v => [v.id, v]));
  for (const p of pieces) {
    const id = videoIdOf(p.video);
    if (id && byId.has(id) && !used.has(id)) { out.set(p.file, byId.get(id)); used.add(id); }
  }
  const pairs = [];
  for (const p of pieces) {
    if (out.has(p.file) || videoIdOf(p.video)) continue;
    for (const v of videos) {
      if (used.has(v.id)) continue;
      const s = titleScore(p.title, v.title);
      if (s >= min) pairs.push({ p, v, s });
    }
  }
  pairs.sort((a, b) => b.s - a.s);
  for (const { p, v } of pairs) {
    if (out.has(p.file) || used.has(v.id)) continue;
    out.set(p.file, v);
    used.add(v.id);
  }
  return out;
}

module.exports = { CHANNEL_ID, parseChannelInput, channelIdFromHtml, parseFeed, videoIdOf, titleScore, matchPieces };
