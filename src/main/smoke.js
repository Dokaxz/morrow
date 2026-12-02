'use strict';
// Roteiro de teste local: NOTAS_SMOKE=arquivo.json com [{ js, wait, shot }]
// Runs each step in the window (js), waits (ms), saves a screenshot (shot) and quits.
// Only outside the installer; use NOTAS_USERDATA for a separate data folder and MORROW_LANG for the language.
const { app } = require('electron');
const fs = require('fs');

function runSmoke(wc) {
  wc.on('console-message', (...args) => {
    const ev = args[0];
    const msg = ev && ev.message !== undefined ? ev.message : args[2];
    console.log('[renderer]', msg);
  });
  wc.once('did-finish-load', async () => {
    const steps = JSON.parse(fs.readFileSync(process.env.NOTAS_SMOKE, 'utf8'));
    await new Promise(r => setTimeout(r, 900));
    for (const s of steps) {
      try {
        if (s.js) {
          const out = await wc.executeJavaScript(s.js, true);
          if (out !== undefined) console.log('[smoke]', JSON.stringify(out));
        }
        if (s.wait) await new Promise(r => setTimeout(r, s.wait));
        if (s.shot) {
          // janela oculta não redesenha sozinha: força um quadro novo antes do print
          wc.invalidate();
          await new Promise(r => setTimeout(r, 250));
          const img = await wc.capturePage();
          fs.writeFileSync(s.shot, img.toPNG());
          console.log('[smoke] shot', s.shot);
        }
      } catch (err) { console.log('[smoke] erro', err.message); }
    }
    app.quit();
  });
}

module.exports = { runSmoke };
