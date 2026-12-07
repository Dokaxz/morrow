'use strict';
// Parte "pura" da integração com o Granola: entende as respostas do servidor MCP,
// monta a nota em Markdown e decide em que área (cliente) ela entra. Sem rede, sem Electron.
const { t, fmtDate } = require('./i18n/index.js');

const PERSONAL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'yahoo.com', 'yahoo.com.br',
  'icloud.com', 'me.com', 'mac.com', 'uol.com.br', 'bol.com.br', 'terra.com.br', 'ig.com.br', 'proton.me', 'protonmail.com',
  'aol.com', 'zoho.com', 'gmx.com', 'hey.com',
]);
const STOP = new Set(['para', 'com', 'dos', 'das', 'the', 'and', 'ltda', 'sa', 'eireli', 'grupo', 'group', 'inc', 'tech', 'pessoal', 'area', 'cliente', 'empresa', 'reuniao', 'reunioes']);
const NEXT_STEPS = /^(pr[oó]ximos passos|pr[oó]ximas a[cç][oõ]es|next steps|action items|a[cç][oõ]es|pend[eê]ncias|to-?dos?|tarefas|encaminhamentos|follow[- ]?ups?)\s*:?$/i;

const unescape = s => String(s || '')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attrs = s => {
  const out = {};
  for (const m of String(s).matchAll(/([\w:-]+)="([^"]*)"/g)) out[m[1]] = unescape(m[2]);
  return out;
};
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// While a meeting is still being recorded, or its summary is still being made, Granola puts a
// notice where the summary goes ("No summary yet. This meeting is still being recorded…").
// That is not a summary: importing it left the note stuck with the notice for good.
const PENDING = /^(no summary yet|this meeting is still being (recorded|processed)|(the )?summary is (still )?being (processed|generated))\b/i;
const isPendingNote = text => /\bNo summary yet\. This meeting is still being recorded\b/.test(String(text || ''));

// <pagination has_more="true" next_cursor="..."/> e <meeting ...>...</meeting>
function parseMeetings(text) {
  const src = String(text || '');
  const pag = /<pagination\b([^>]*)\/?>/.exec(src);
  const p = pag ? attrs(pag[1]) : {};
  // search_meetings lists the folders once, on top, and each meeting only says folder_ids="…"
  const folderTitle = new Map();
  for (const f of src.matchAll(/<folder\b([^>]*)\/?>/g)) { const fa = attrs(f[1]); if (fa.id && (fa.title || fa.name)) folderTitle.set(fa.id, fa.title || fa.name); }
  const meetings = [];
  for (const m of src.matchAll(/<meeting\b([^>]*?)(\/>|>([\s\S]*?)<\/meeting>)/g)) {
    const a = attrs(m[1]);
    const body = m[3] || '';
    const part = /<known_participants\b[^>]*>([\s\S]*?)<\/known_participants>/.exec(body);
    const participants = part ? part[1].split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
      const email = (/\(([^()\s]+@[^()\s]+)\)/.exec(l) || /<([^<>\s]+@[^<>\s]+)>/.exec(l) || [])[1] || null;
      const name = unescape(l.replace(/\s*[(<].*$/, '').trim());
      return { name, email: email ? email.toLowerCase() : null, creator: /note creator/i.test(l) };
    }) : [];
    const folders = [];
    const fb = /<folders\b[^>]*>([\s\S]*?)<\/folders>/.exec(body);
    if (fb) for (const f of fb[1].matchAll(/<folder\b([^>]*)\/?>/g)) { const fa = attrs(f[1]); if (fa.title || fa.name) folders.push(fa.title || fa.name); }
    for (const id of String(a.folder_ids || '').split(/[\s,]+/).filter(Boolean)) {
      const ti = folderTitle.get(id);
      if (ti && !folders.includes(ti)) folders.push(ti);
    }
    const sm = /<summary\b([^>]*?)(?:\/>|>([\s\S]*?)<\/summary>)/.exec(body);
    const summaryText = sm ? unescape(sm[2] || '').trim() : '';
    const pending = !!sm && (/pending|processing|recording|generating/i.test(attrs(sm[1]).status || '') || PENDING.test(summaryText));
    const priv = /<private_notes\b[^>]*>([\s\S]*?)<\/private_notes>/.exec(body);
    meetings.push({
      id: a.id,
      title: a.title || t('Reunião'),
      meetingAt: a.meeting_at || a.created_at || '',
      updatedAt: a.updated_at || '',
      url: (a.url || '').replace(/[?&]utm_source=mcp$/, '') || (a.id ? `https://notes.granola.ai/d/${a.id}` : ''),
      participants,
      folders,
      summary: pending ? '' : summaryText,
      pending,
      privateNotes: priv ? unescape(priv[1]).trim() : '',
    });
  }
  const omitted = [...src.matchAll(/<omitted_meetings?\b[^>]*>([\s\S]*?)<\/omitted_meetings?>/g)]
    .flatMap(m => m[1].match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) || []);
  return { meetings, hasMore: p.has_more === 'true', cursor: p.next_cursor || null, omitted };
}

// get_meeting_transcript answers one page of the transcript. Tolerant of the shapes the server may
// use: JSON ({ transcript, next_offset, transcript_unavailable }, or a list of those per meeting),
// <transcript …>…</transcript>, or plain text.
function parseTranscript(text) {
  const src = String(text || '').trim();
  const num = v => (v == null || v === '' ? null : Number(v) || null);
  try {
    let j = JSON.parse(src);
    if (Array.isArray(j)) j = j[0] || {};
    else if (Array.isArray(j.meetings)) j = j.meetings[0] || {};
    else if (Array.isArray(j.transcripts)) j = j.transcripts[0] || {};
    const body = typeof j.transcript === 'string' ? j.transcript : (j.transcript && typeof j.transcript.text === 'string' ? j.transcript.text : '');
    return {
      text: body,
      nextOffset: j.truncated === false ? null : num(j.next_offset),
      unavailable: !body && (j.transcript_unavailable || j.status === 'unavailable') ? String(j.transcript_unavailable || 'no_transcript') : null,
    };
  } catch { /* not JSON */ }
  const x = /<transcript\b([^>]*?)(?:\/>|>([\s\S]*?)<\/transcript>)/.exec(src);
  if (x) {
    const a = attrs(x[1]);
    const body = unescape(x[2] || '').trim();
    return { text: body, nextOffset: a.truncated === 'false' ? null : num(a.next_offset), unavailable: !body ? (a.transcript_unavailable || a.reason || 'no_transcript') : null };
  }
  return { text: src, nextOffset: null, unavailable: src ? null : 'no_transcript' };
}

// "[10:12:09] Lucas: texto" becomes "**10:12 · Lucas:** texto", one paragraph per turn
function transcriptToMarkdown(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^\[(?:[\d-]+[T ])?(\d{1,2}:\d{2})(?::\d{2})?(?:[^\]]*)\]\s*(?:([^:[\]]{1,60}?):\s+)?(.*)$/.exec(line);
    if (m) out.push(`**${m[1]}${m[2] ? ' · ' + m[2].trim() : ''}:** ${m[3]}`);
    else out.push(line);
  }
  return out.join('\n\n');
}

const domainOf = email => (email && email.includes('@') ? email.split('@')[1].toLowerCase() : null);

// domínios "de empresa" dos participantes (sem e-mails pessoais e sem o domínio do próprio usuário)
function companyDomains(meeting, userEmail) {
  const own = domainOf(userEmail);
  const out = new Set();
  for (const p of meeting.participants) {
    const d = domainOf(p.email);
    if (d && !PERSONAL_DOMAINS.has(d) && d !== own) out.add(d);
  }
  return [...out];
}

const tokensOf = name => norm(name).split(/[^a-z0-9]+/).filter(t => t.length >= 3 && !STOP.has(t));

// Decide a área: 1) domínio já aprendido, 2) pasta do Granola com o nome da área,
// 3) domínio parecido com o nome da área, 4) nome da área no título. Só vale se for uma área só.
function routeMeeting(meeting, areas, learned, userEmail) {
  const domains = companyDomains(meeting, userEmail);
  const byFolder = f => areas.find(a => a.folder === f);
  const unique = list => { const s = [...new Set(list)]; return s.length === 1 ? s[0] : null; };

  const fromLearned = unique(domains.map(d => learned[d]).filter(f => f && byFolder(f)));
  if (fromLearned) return { area: fromLearned, reason: 'domínio já conhecido', domains };

  const folderNames = meeting.folders.map(norm);
  const fromFolder = unique(areas.filter(a => folderNames.some(f => f && (f === norm(a.name) || f.includes(norm(a.name)) || norm(a.name).includes(f)))).map(a => a.folder));
  if (fromFolder) return { area: fromFolder, reason: 'pasta do Granola', domains };

  const fromDomain = unique(areas.filter(a => {
    const toks = tokensOf(a.name);
    const joined = toks.join('');
    return domains.some(d => {
      const base = d.split('.')[0].replace(/[^a-z0-9]/g, '');
      return toks.some(t => base.includes(t)) || (base.length >= 4 && joined.includes(base));
    });
  }).map(a => a.folder));
  if (fromDomain) return { area: fromDomain, reason: 'domínio dos participantes', domains };

  const title = ` ${norm(meeting.title).replace(/[^a-z0-9]+/g, ' ')} `;
  const fromTitle = unique(areas.filter(a => {
    const full = norm(a.name).replace(/[^a-z0-9]+/g, ' ').trim();
    return (full && title.includes(` ${full} `)) || tokensOf(a.name).some(t => t.length >= 4 && title.includes(` ${t} `));
  }).map(a => a.folder));
  if (fromTitle) return { area: fromTitle, reason: 'título da reunião', domains };

  return { area: null, reason: null, domains };
}

// Separa a seção de próximos passos do resumo e transforma os itens em tarefas "- [ ]".
function splitNextSteps(summary) {
  const lines = String(summary || '').split(/\r?\n/);
  const keep = [];
  const tasks = [];
  let inSteps = false, level = 0, cur = null;
  const flush = () => { if (cur) { tasks.push(cur); cur = null; } };
  for (const line of lines) {
    const h = /^(#{1,6})\s+(.*?)\s*$/.exec(line);
    if (h) {
      if (inSteps && h[1].length <= level) { flush(); inSteps = false; }
      if (!inSteps && NEXT_STEPS.test(norm(h[2]).replace(/\*+/g, ''))) { inSteps = true; level = h[1].length; continue; }
    }
    if (!inSteps) { keep.push(line); continue; }
    const b = /^[-*+]\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line);
    if (b) { flush(); cur = { text: b[1].replace(/\*\*(.+?)\*\*/g, '$1').trim(), notes: [] }; continue; }
    if (cur && line.trim()) cur.notes.push(line.trim().replace(/^[-*+]\s+/, ''));
  }
  flush();
  return { rest: keep.join('\n').trim(), tasks: tasks.filter(t => t.text) };
}

const pad = n => String(n).padStart(2, '0');
function localParts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || '');
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, br: fmtDate(`${m[1]}-${m[2]}-${m[3]}`) };
  const d = new Date();
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: '', br: '' };
}

function safeFileName(s) {
  return String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 120) || t('Reunião');
}

// Nota em Markdown. O cabeçalho (frontmatter) guarda o id do Granola e os domínios para o aprendizado.
function meetingToNote(meeting, userEmail, transcript = '') {
  const when = localParts(meeting.meetingAt);
  const others = meeting.participants.filter(p => !(userEmail && p.email === userEmail.toLowerCase()) && !p.creator);
  const withWho = others.map(p => p.name || p.email).filter(Boolean);
  const domains = companyDomains(meeting, userEmail);
  const { rest, tasks } = splitNextSteps(meeting.summary);
  const summary = rest.replace(/^(#{1,4})\s/gm, (_, h) => '#'.repeat(Math.min(6, h.length + 2)) + ' ');
  const yaml = v => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  const out = [
    '---',
    `granola: ${meeting.id}`,
    `granola_url: ${meeting.url}`,
    `reuniao: ${when.date}${when.time ? ' ' + when.time : ''}`,
    `participantes: ${yaml(meeting.participants.map(p => p.name || p.email).join(', '))}`,
    `dominios: ${domains.join(', ')}`,
    '---',
    '',
    `# ${meeting.title}`,
    '',
    [`**${t('Quando:')}** ${when.br}${when.time ? ', ' + when.time : ''}`, withWho.length ? `**${t('Com:')}** ${withWho.join(', ')}` : '', `[${t('Abrir no Granola')}](${meeting.url})`].filter(Boolean).join(' · '),
    '',
  ];
  if (tasks.length) {
    out.push(`## ${t('Próximos passos')}`, '');
    for (const task of tasks) {
      out.push(`- [ ] ${task.text}`);
      for (const n of task.notes) out.push(`  - ${n}`);
    }
    out.push('');
  }
  if (summary) out.push(`## ${t('Resumo')}`, '', summary, '');
  if (meeting.privateNotes) out.push(`## ${t('Minhas anotações')}`, '', meeting.privateNotes, '');
  const said = transcriptToMarkdown(transcript);
  if (said) out.push(`## ${t('Transcrição')}`, '', said, '');
  return {
    fileName: safeFileName(`${when.date} ${meeting.title}`) + '.md',
    content: out.join('\n'),
    domains,
    tasks: tasks.length,
  };
}

// lê o cabeçalho de uma nota importada
function readFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(String(text || ''));
  if (!m) return {};
  const out = {};
  for (const line of m[1].split(/\r?\n/)) { const kv = /^([\w-]+):\s*(.*)$/.exec(line); if (kv) out[kv[1]] = kv[2].replace(/^"(.*)"$/, '$1'); }
  return out;
}

module.exports = { parseTranscript, transcriptToMarkdown, parseMeetings, routeMeeting, meetingToNote, splitNextSteps, companyDomains, readFrontmatter, safeFileName, isPendingNote, PERSONAL_DOMAINS };
