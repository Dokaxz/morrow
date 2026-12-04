// sets the UI language before anything is drawn and translates index.html
import { t, setLang, getLang } from '../../core/i18n/index.js';
import { api } from './dom.js';

// language first: everything below builds text with t()
setLang(api.lang);
document.documentElement.lang = getLang();
// index.html is written in Portuguese: translate its text and titles/placeholders in place
(function translateStatic() {
  if (getLang() === 'pt-BR') return;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const key = n.nodeValue.trim();
    if (!key || n.parentElement.closest('kbd, code, script')) continue;
    const tr = t(key);
    if (tr !== key) n.nodeValue = n.nodeValue.replace(key, tr);
  }
  for (const el of document.querySelectorAll('[title], [placeholder], [alt]')) {
    for (const attr of ['title', 'placeholder', 'alt']) {
      const v = el.getAttribute(attr);
      if (v && t(v) !== v) el.setAttribute(attr, t(v));
    }
  }
})();
