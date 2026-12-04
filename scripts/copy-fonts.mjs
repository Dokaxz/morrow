// Copia as fontes da interface (Inter e JetBrains Mono, licença OFL) de node_modules para assets/fonts.
// As fontes ficam no app: nada é baixado de CDN. Rodar depois de atualizar os pacotes: npm run fonts
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const out = path.join(root, 'assets', 'fonts');
fs.mkdirSync(out, { recursive: true });
const pkgs = {
  '@fontsource-variable/inter': ['inter-latin-wght-normal.woff2', 'inter-latin-ext-wght-normal.woff2', 'inter-latin-wght-italic.woff2', 'inter-latin-ext-wght-italic.woff2'],
  '@fontsource-variable/jetbrains-mono': ['jetbrains-mono-latin-wght-normal.woff2', 'jetbrains-mono-latin-ext-wght-normal.woff2'],
};
for (const [pkg, files] of Object.entries(pkgs)) {
  const dir = path.join(root, 'node_modules', pkg);
  for (const f of files) fs.copyFileSync(path.join(dir, 'files', f), path.join(out, f));
  const name = pkg.split('/')[1];
  fs.copyFileSync(path.join(dir, 'LICENSE'), path.join(out, `${name}-LICENSE.txt`));
}
console.log('fontes copiadas para', out);
