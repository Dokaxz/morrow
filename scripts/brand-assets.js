// Gera os assets da marca usados pelo app a partir dos originais do kit em docs/brand/.
// Não redesenha nada: só reduz (e recorta o símbolo da variante para fundo claro).
// Rodar com: npm run icon
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = (...p) => path.join(root, 'docs', 'brand', ...p);
const out = (...p) => path.join(root, ...p);

function save(img, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, img.toPNG());
  const { width, height } = img.getSize();
  console.log(path.relative(root, file), `${width}x${height}`, `${Math.round(fs.statSync(file).size / 1024)} KB`);
}
const load = f => {
  const img = nativeImage.createFromPath(f);
  if (img.isEmpty()) throw new Error('não abriu ' + f);
  return img;
};

app.whenReady().then(() => {
  // logo completo (símbolo + Morrow): 2x da altura usada na tela (46 px)
  const H = 96;
  save(load(src('logos', 'logo_transparente.png')).resize({ height: H, quality: 'best' }), out('assets', 'brand', 'logo-dark.png'));
  save(load(src('logos', 'logo_para_fundo_claro.png')).resize({ height: H, quality: 'best' }), out('assets', 'brand', 'logo-light.png'));

  // símbolo: 2x da largura usada na tela (até 64 px)
  const W = 128;
  save(load(src('logos', 'simbolo_transparente.png')).resize({ width: W, quality: 'best' }), out('assets', 'brand', 'symbol-dark.png'));
  const light = load(src('logos', 'logo_para_fundo_claro.png'));
  const sym = load(src('logos', 'simbolo_transparente.png')).getSize(); // o símbolo ocupa o começo do logo
  save(light.crop({ x: 0, y: 0, width: sym.width, height: sym.height }).resize({ width: W, quality: 'best' }), out('assets', 'brand', 'symbol-light.png'));

  // ícone do app: janela, bandeja e notificações (PNG) e executável/instalador (ICO com 16 a 256 px)
  fs.copyFileSync(src('icons', 'app_icon_512.png'), out('build', 'icon.png'));
  fs.copyFileSync(src('icons', 'morrow.ico'), out('build', 'icon.ico'));
  console.log('build/icon.png e build/icon.ico copiados do kit');
  app.quit();
});
