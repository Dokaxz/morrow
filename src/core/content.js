'use strict';
// Content pieces (a video, a reel, a post): ordinary notes whose frontmatter says the stage, the
// format and when to publish. Any note with a stage is a piece, wherever it is.
//   ---
//   etapa: roteiro          (stage: script)
//   formato: vídeo          (format: video)
//   publicar: 2026-12-12 18:00   (publish: ...)
//   vídeo: https://youtu.be/...  (video: the published video, once it is out)
//   ---
// Keys and values are written in the app's language and read in either one.
const { t, getLang } = require('./i18n/index.js');

const STAGES = ['idea', 'script', 'recording', 'editing', 'scheduled', 'published'];
const FORMATS = ['video', 'short', 'reels', 'carousel', 'post', 'story', 'article', 'episode'];
const PLATFORMS = ['youtube', 'instagram', 'tiktok', 'linkedin', 'blog', 'podcast'];
const PLATFORM_FORMATS = {
  youtube: ['video', 'short'],
  instagram: ['reels', 'carousel', 'post', 'story'],
  tiktok: ['video'],
  linkedin: ['post', 'carousel', 'article'],
  blog: ['article'],
  podcast: ['episode'],
};
const KINDS = ['client', 'content', 'project', 'personal'];

// the words in each language (the English ones are the canonical values)
const PT = {
  keys: { stage: 'etapa', format: 'formato', publish: 'publicar', video: 'vídeo' },
  stage: { idea: 'ideia', script: 'roteiro', recording: 'gravação', editing: 'edição', scheduled: 'agendado', published: 'publicado' },
  format: { video: 'vídeo', short: 'short', reels: 'reels', carousel: 'carrossel', post: 'post', story: 'story', article: 'artigo', episode: 'episódio' },
};
const fold = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const KEY_OF = { stage: 'stage', etapa: 'stage', format: 'format', formato: 'format', publish: 'publish', publicar: 'publish', video: 'video', 'vídeo': 'video' };
const valueOf = (kind, raw) => {
  const v = fold(raw);
  if (!v) return null;
  const list = kind === 'stage' ? STAGES : FORMATS;
  if (list.includes(v)) return v;
  return list.find(x => fold(PT[kind][x]) === v) || null;
};

// the frontmatter block: { start, end (line index after the closing ---), lines } or null
function frontBlock(lines) {
  if ((lines[0] || '').trim() !== '---') return null;
  for (let i = 1; i < Math.min(lines.length, 60); i++) if (lines[i].trim() === '---') return { end: i };
  return null;
}
function readFront(text) {
  const lines = String(text).split(/\r?\n/);
  const b = frontBlock(lines);
  const out = {};
  if (!b) return out;
  for (let i = 1; i < b.end; i++) {
    const m = lines[i].match(/^([\wÀ-ſ-]+)\s*:\s*(.*)$/);
    if (m) out[m[1].toLowerCase()] = m[2].replace(/^["']|["']$/g, '').trim();
  }
  return out;
}

// "2026-12-12 18:00" -> { date, time }
function parseWhen(raw) {
  const m = String(raw || '').match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (!m) return { date: null, time: null };
  return { date: m[1], time: m[2] != null ? `${m[2].padStart(2, '0')}:${m[3]}` : null };
}

// the piece in a note, or null when the note has no stage
function parseContent(text, file) {
  const fm = readFront(text);
  const f = {};
  for (const [k, v] of Object.entries(fm)) if (KEY_OF[k]) f[KEY_OF[k]] = v;
  const stage = valueOf('stage', f.stage);
  if (!stage) return null;
  const { date, time } = parseWhen(f.publish);
  const h = String(text).match(/^#\s+(.+)$/m);
  const title = (h ? h[1].trim() : '') || String(file).split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
  let at = null;
  if (date) {
    const [y, mo, d] = date.split('-').map(Number);
    const [hh, mm] = (time || '09:00').split(':').map(Number);
    at = new Date(y, mo - 1, d, hh, mm).getTime();
  }
  const video = /^https?:\/\/\S+$/.test(f.video || '') ? f.video : null;
  return { file, title, stage, format: valueOf('format', f.format), date, time, at, video };
}

const isPt = lang => String(lang || getLang()).startsWith('pt');
const keyName = (k, lang) => (isPt(lang) ? PT.keys[k] : k);
const word = (kind, v, lang) => (isPt(lang) ? PT[kind][v] : v);

// changes stage / format / publish / video in the frontmatter, keeping the words the note already uses
function setContent(text, patch, lang) {
  const nl = String(text).includes('\r\n') ? '\r\n' : '\n';
  const lines = String(text).split(/\r?\n/);
  let b = frontBlock(lines);
  if (!b) { lines.unshift('---', '---'); b = { end: 1 }; }
  // a note written in Portuguese keeps Portuguese words, and the other way round
  const head = lines.slice(1, b.end).join('\n');
  const usesPt = /^(etapa|formato|publicar)\s*:/mi.test(head) ? true : /^(stage|format|publish)\s*:/mi.test(head) ? false : isPt(lang);
  const L = usesPt ? 'pt-BR' : 'en';
  for (const k of ['stage', 'format', 'publish', 'video']) {
    if (!(k in patch)) continue;
    let v = patch[k];
    if (k === 'stage' || k === 'format') v = v ? word(k, valueOf(k, v) || v, L) : '';
    else if (k === 'video') v = v ? String(v).trim() : '';
    else v = v ? `${v.date}${v.time ? ' ' + v.time : ''}` : '';
    const idx = lines.slice(1, b.end).findIndex(l => KEY_OF[(l.match(/^([\wÀ-ſ-]+)\s*:/) || [])[1]?.toLowerCase()] === k);
    if (idx >= 0) {
      if (v) lines[idx + 1] = `${lines[idx + 1].match(/^[^:]+/)[0].trim()}: ${v}`;
      else { lines.splice(idx + 1, 1); b.end--; }
    } else if (v) { lines.splice(b.end, 0, `${keyName(k, L)}: ${v}`); b.end++; }
  }
  return lines.join(nl);
}

// the outline of a new piece, by format
function outline(format) {
  if (format === 'video') return [t('Ideia'), t('Gancho (primeiros 15 segundos)'), t('Roteiro'), t('Título e thumbnail'), t('Descrição e tags'), t('Depois de publicar')];
  if (format === 'short' || format === 'reels' || format === 'story') return [t('Ideia'), t('Gancho (primeiros 3 segundos)'), t('Roteiro (até 60 segundos)'), t('Legenda e hashtags')];
  if (format === 'carousel') return [t('Ideia'), t('Slides'), t('Legenda e hashtags')];
  if (format === 'article') return [t('Ideia'), t('Estrutura'), t('Texto'), t('Título e descrição para busca')];
  if (format === 'episode') return [t('Pauta'), t('Convidado'), t('Roteiro'), t('Descrição do episódio')];
  return [t('Ideia'), t('Texto'), t('Legenda e hashtags')];
}
function newPiece({ title, format, stage = 'idea', date = null, time = null }, lang) {
  const L = isPt(lang) ? 'pt-BR' : 'en';
  const fm = ['---', `${keyName('stage', L)}: ${word('stage', stage, L)}`];
  if (format) fm.push(`${keyName('format', L)}: ${word('format', format, L)}`);
  if (date) fm.push(`${keyName('publish', L)}: ${date}${time ? ' ' + time : ''}`);
  fm.push('---', '');
  const body = [`# ${String(title).trim()}`, '', ...outline(format).flatMap(h => [`## ${h}`, '', ''])];
  return fm.concat(body).join('\n').replace(/\n+$/, '\n');
}

module.exports = { STAGES, FORMATS, PLATFORMS, PLATFORM_FORMATS, KINDS, parseContent, setContent, newPiece, readFront, parseWhen };
