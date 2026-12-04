'use strict';
// App menu (Alt shows it); rebuilt when the language changes.
const { app, Menu } = require('electron');
const { ctx } = require('./context');
const { showWindow, command } = require('./window');
const { t } = require('../core/i18n');

function buildAppMenu() {
  const pref = ctx.config.lang || 'auto';
  // the window saves the open note and reloads in the new language
  const pick = id => command('set-lang', id);
  Menu.setApplicationMenu(Menu.buildFromTemplate([{
    label: t('Exibir'),
    submenu: [
      { role: 'zoomIn', label: t('Aumentar zoom'), accelerator: 'CmdOrCtrl+=' },
      { role: 'zoomOut', label: t('Diminuir zoom') },
      { role: 'resetZoom', label: t('Zoom normal') },
      { type: 'separator' },
      { role: 'togglefullscreen', label: t('Tela cheia') },
      { role: 'toggleDevTools', label: t('Ferramentas de desenvolvedor') },
      ...(app.isPackaged ? [] : [{ role: 'reload', label: t('Recarregar') }]),
      { type: 'separator' },
      {
        label: t('Idioma'),
        submenu: [
          { label: t('Automático (idioma do Windows)'), type: 'radio', checked: pref === 'auto', click: () => pick('auto') },
          { label: 'Português (Brasil)', type: 'radio', checked: pref === 'pt-BR', click: () => pick('pt-BR') },
          { label: 'English', type: 'radio', checked: pref === 'en', click: () => pick('en') },
        ],
      },
    ],
  }, {
    label: t('Ajuda'),
    submenu: [
      { label: t('Ver o tour de novo'), click: () => command('tour') },
      { label: t('Procurar atualizações'), click: () => command('check-update') },
      { label: t('Sobre o Morrow'), click: () => { showWindow(); command('about'); } },
    ],
  }]));
}

module.exports = { buildAppMenu };
