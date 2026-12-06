// what an area is (client, content, project, personal), the platforms of a content area,
// and the labels and icons of content pieces
import content from '../../core/content.js';
import { t } from '../../core/i18n/index.js';
import { svg } from '../lib/icons.js';

export const { STAGES, PLATFORM_FORMATS } = content;

export const KIND_ICONS = {
  client: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  content: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  project: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  personal: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
};
export const kindLabel = k => ({ client: t('Cliente ou empresa'), content: t('Conteúdo'), project: t('Projeto'), personal: t('Pessoal') })[k];
export const kindHint = k => ({
  client: t('Notas, tarefas, issues e PRs de uma empresa para quem você trabalha.'),
  content: t('Um canal ou perfil: ideias, roteiros e o que publicar em cada dia.'),
  project: t('Um lançamento, uma campanha de marketing ou um projeto seu, com objetivo e prazo.'),
  personal: t('A sua vida fora do trabalho.'),
})[k];
export const KINDS = ['client', 'content', 'project', 'personal'];
export const kindOf = a => (a && a.kind) || 'client';

export const PLATFORMS = {
  youtube: { name: 'YouTube', icon: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9.5 4.5 2.5-4.5 2.5z"/>' },
  instagram: { name: 'Instagram', icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.01"/>' },
  tiktok: { name: 'TikTok', icon: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.5 2.5 2.3 4 5 4"/>' },
  linkedin: { name: 'LinkedIn', icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V16M8 7.8v.1M12 16v-5.5M12 13a2.5 2.5 0 0 1 5 0v3"/>' },
  blog: { name: t('Blog'), icon: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>' },
  podcast: { name: t('Podcast'), icon: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>' },
};
export const platformIcon = (p, size = 14) => (PLATFORMS[p] ? svg(PLATFORMS[p].icon, size) : svg(KIND_ICONS.content, size));

export const stageLabel = s => ({ idea: t('Ideia'), script: t('Roteiro'), recording: t('Gravação'), editing: t('Edição'), scheduled: t('Agendado'), published: t('Publicado') })[s] || s;
export const formatLabel = f => ({ video: t('Vídeo'), short: t('Short'), reels: t('Reels'), carousel: t('Carrossel'), post: t('Post'), story: t('Story'), article: t('Artigo'), episode: t('Episódio') })[f] || '';
export const FORMAT_ICONS = {
  video: KIND_ICONS.content,
  short: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="m11 10 3 2-3 2z"/>',
  reels: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="m11 10 3 2-3 2z"/>',
  story: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10 7h4"/>',
  carousel: '<rect x="6" y="5" width="12" height="14" rx="2"/><path d="M3 7v10M21 7v10"/>',
  post: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m4 16 5-5 4 4 2-2 5 5"/>',
  article: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  episode: PLATFORMS.podcast.icon,
};
export const formatIcon = (f, size = 15) => svg(FORMAT_ICONS[f] || '<path d="M12 5v14M5 12h14"/>', size);
// formats offered when creating a piece in an area (all of them when the area has no platform)
export const formatsFor = a => (a && PLATFORM_FORMATS[a.platform]) || content.FORMATS;
// in production: past the idea and not yet out
export const inProduction = p => p.stage !== 'idea' && p.stage !== 'published';
