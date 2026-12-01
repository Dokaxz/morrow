// Gera build/icon.png (512x512) desenhando num canvas. Rodar com: npm run icon
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 600, height: 600 });
  await w.loadURL('data:text/html,<canvas id="c" width="512" height="512"></canvas>');
  const url = await w.webContents.executeJavaScript(`(() => {
    const c = document.getElementById('c'), g = c.getContext('2d');
    const r = 112, s = 512;
    g.beginPath();
    g.moveTo(r, 0); g.arcTo(s, 0, s, s, r); g.arcTo(s, s, 0, s, r); g.arcTo(0, s, 0, 0, r); g.arcTo(0, 0, s, 0, r);
    const grad = g.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#7373ea'); grad.addColorStop(1, '#3f3fae');
    g.fillStyle = grad; g.fill();
    g.fillStyle = '#ffffff';
    g.font = '700 230px "Segoe UI", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('M↓', s / 2, s / 2 + 12);
    return c.toDataURL('image/png');
  })()`);
  const out = path.join(__dirname, '..', 'build', 'icon.png');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log('ícone salvo em', out);
  app.quit();
});
