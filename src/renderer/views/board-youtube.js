// YouTube on the production board of a content area: the latest public videos of the area's channel
// (read-only, no sign-in). A piece that matches a video shows its views; one not marked published
// yet gets "Marcar publicado"; videos with no piece show in Published.
import { t, tn, locale } from '../../core/i18n/index.js';
import ytCore from '../../core/youtube.js';
import { api, errMsg, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { syncedAt, ICO_SYNC } from '../connections/issues.js';

export const ICO_YT = '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>';
const RECHECK = 60 * 1000; // main keeps the feed 30 min; the board asks again at most once a minute

// per area folder: { value, checked, channel } and the load under way
const store = new Map();
const loading = new Map();
let syncing = false;

export const hasChannel = area => !!(area && area.channel && area.channel.id);
export function youtubeData(area) {
  const s = hasChannel(area) && store.get(area.folder);
  return s && s.channel === area.channel.id ? s.value : null;
}

// loads the area's videos when they are missing or old; resolves true when something new arrived
export function loadYoutube(area, { force = false } = {}) {
  if (!hasChannel(area)) return Promise.resolve(false);
  const folder = area.folder;
  const channel = area.channel.id;
  const s = store.get(folder);
  if (!force && s && s.channel === channel && Date.now() - s.checked < RECHECK) return Promise.resolve(false);
  if (loading.has(folder)) return loading.get(folder);
  const p = (async () => {
    const before = s && s.channel === channel ? JSON.stringify(s.value) : null;
    try {
      const value = await api.youtubeVideos(folder, { force });
      store.set(folder, { value, checked: Date.now(), channel });
      return JSON.stringify(value) !== before;
    } catch (err) {
      toast(errMsg(err));
      store.set(folder, { value: s && s.channel === channel ? s.value : null, checked: Date.now(), channel });
      return false;
    } finally { loading.delete(folder); }
  })();
  loading.set(folder, p);
  return p;
}

export async function syncYoutube(area, redraw) {
  syncing = true;
  redraw();
  try { await loadYoutube(area, { force: true }); } finally { syncing = false; redraw(); }
}

export const viewsText = v => (v == null ? '' : tn(v, '{n} visualização', '{n} visualizações', { n: new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(v) }));
const day = iso => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleDateString(locale(), { day: '2-digit', month: 'short' }) : ''; };

// piece file -> video
export function matches(area, pieces) {
  const v = youtubeData(area);
  return v && v.videos.length ? ytCore.matchPieces(pieces, v.videos) : new Map();
}
export function unmatched(area, matched) {
  const v = youtubeData(area);
  if (!v) return [];
  const used = new Set([...matched.values()].map(x => x.id));
  return v.videos.filter(x => !used.has(x.id));
}

// the extra lines of a piece card that has a video
export function pieceVideoBits(p, video) {
  if (!video) return '';
  const mark = p.stage !== 'published' ? `<button class="bmark" data-mark-pub="${esc(video.id)}" title="${t('Saiu no YouTube: {title}', { title: esc(video.title) })}">${t('Marcar publicado')}</button>` : '';
  return viewsChip(video) + mark;
}

// the views in a few characters ("3,4 mil"), the whole text on hover
const compact = v => new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(v);
const viewsChip = video => (video.views != null ? `<span class="byt" title="${esc(viewsText(video.views))}">${svg(ICO_YT, 12)}${esc(compact(video.views))}</span>` : '');

export function videoCard(v) {
  const meta = [day(v.published), v.short ? 'Short' : ''].filter(Boolean).map(esc).join(' · ');
  return `<div class="bcard yt" tabindex="0" data-video="${esc(v.url)}" title="${t('Vídeo do canal sem peça no Morrow. Abrir no YouTube.')}">
    <span class="bcard-ico yt-ico">${svg(ICO_YT, 14)}</span>
    <div class="bcard-body"><b>${esc(v.title)}</b><span>${meta}</span>${viewsChip(v)}</div>
  </div>`;
}

export function youtubeLine(area) {
  if (!hasChannel(area)) {
    if (area.platform !== 'youtube') return '';
    return `<p class="board-gh muted">${svg(ICO_YT, 14)} ${t('Ligue o canal do YouTube à área para ver os vídeos e as visualizações aqui.')} <a data-edit-area="${esc(area.folder)}">${t('Editar a área')}</a></p>`;
  }
  const v = youtubeData(area);
  const name = esc((v && v.channel && v.channel.title) || area.channel.name);
  if (!v) return `<p class="board-gh"><span class="yt-ico">${svg(ICO_YT, 14)}</span> ${name} · ${t('Carregando…')}</p>`;
  const when = syncing ? t('Sincronizando…') : v.at ? t('Sincronizado {when}', { when: syncedAt(v.at) }) : '';
  const err = v.error ? ` · <span class="board-err">${esc(v.error)}</span>` : '';
  return `<p class="board-gh"><span class="yt-ico">${svg(ICO_YT, 14)}</span> ${name} · ${tn(v.videos.length, '{n} vídeo recente', '{n} vídeos recentes')}${err}
    <span class="sync-ctl"><span class="sync-at">${esc(when)}</span><button class="icon-btn sync-btn${syncing ? ' busy' : ''}" data-yt-sync title="${t('Buscar os vídeos agora')}">${svg(ICO_SYNC, 13)}</button></span></p>`;
}

// "Saiu no YouTube": the piece goes to Published, with the video's link and date
export async function markPublished(area, file, videoId) {
  const v = youtubeData(area);
  const video = v && v.videos.find(x => x.id === videoId);
  if (!video) return false;
  const d = video.published ? new Date(video.published) : null;
  const pad = n => String(n).padStart(2, '0');
  const publish = d && !isNaN(d) ? { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` } : undefined;
  await api.contentSet(file, { stage: 'published', video: video.url, ...(publish ? { publish } : {}) });
  toast(t('Publicado! O vídeo ficou ligado à peça.'));
  return true;
}
