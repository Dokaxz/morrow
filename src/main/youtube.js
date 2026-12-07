'use strict';
// YouTube, read-only and without sign-in (src/core/youtube.js): finds the channel from what the
// person typed and reads the latest public videos of a content area's channel, with their views.
const { ipcMain } = require('electron');
const { ctx } = require('./context');
const yt = require('../core/youtube');
const { t } = require('../core/i18n');

// MORROW_YOUTUBE_BASE is only used by the local tests (fake server)
const BASE = process.env.MORROW_YOUTUBE_BASE || 'https://www.youtube.com';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8' };
const FRESH = 30 * 60 * 1000;

async function get(p) {
  let res;
  try { res = await fetch(BASE + p, { headers: HEADERS, signal: AbortSignal.timeout(15000) }); } catch { throw new Error(t('Não deu para falar com o YouTube. Confira a internet.')); }
  return { status: res.status, text: await res.text().catch(() => '') };
}

async function feed(id) {
  const r = await get(`/feeds/videos.xml?channel_id=${encodeURIComponent(id)}`);
  if (r.status === 404) throw new Error(t('O YouTube não achou esse canal.'));
  if (r.status !== 200) throw new Error(t('O YouTube respondeu {status}', { status: r.status }));
  return yt.parseFeed(r.text);
}

// what the person typed (link, @handle, channel id) -> { id, name, input }
ipcMain.handle('youtube:resolve', async (e, input) => {
  const want = yt.parseChannelInput(input);
  if (!want) throw new Error(t('Não entendi o canal. Cole o link do canal ou o @ dele, como @meucanal.'));
  let id = want.id;
  if (!id) {
    const page = await get(want.path);
    if (page.status === 404) throw new Error(t('O YouTube não achou o canal {name}.', { name: want.path.slice(1) }));
    id = yt.channelIdFromHtml(page.text);
    if (!id) throw new Error(t('Não achei o canal nessa página. Cole o link que tem /channel/ no endereço.'));
  }
  const f = await feed(id);
  return { id, name: f.channel.title || want.path || id, input: String(input).trim().slice(0, 200) };
});

// the latest public videos of the area's channel: { channel, videos, at, error } (kept 30 min)
const cache = new Map();
ipcMain.handle('youtube:videos', async (e, folder, opts = {}) => {
  const area = (ctx.areas || []).find(a => a.folder === folder);
  const id = area && area.channel && area.channel.id;
  if (!id) return null;
  const hit = cache.get(id);
  if (hit && !opts.force && Date.now() - hit.t < FRESH) return hit.value;
  let value;
  try {
    const f = await feed(id);
    value = { channel: { ...f.channel, id }, videos: f.videos, at: new Date().toISOString(), error: null };
  } catch (err) {
    value = { channel: hit ? hit.value.channel : { id, title: area.channel.name }, videos: hit ? hit.value.videos : [], at: hit ? hit.value.at : null, error: err.message };
  }
  cache.set(id, { t: value.error ? 0 : Date.now(), value });
  return value;
});
