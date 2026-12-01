// Monta as notas de um release a partir do CHANGELOG.md.
// Uso: node scripts/release-notes.mjs 0.12.0 > release-notes.md
// Falha (código 1) se a versão não tiver seção no CHANGELOG, para nenhum release sair sem notas.
import fs from 'node:fs';

const version = String(process.argv[2] || '').replace(/^v/, '');
if (!version) { console.error('Informe a versão, ex.: node scripts/release-notes.mjs 0.12.0'); process.exit(1); }

const lines = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split(/\r?\n/);
const start = lines.findIndex(l => l.startsWith('## ') && l.slice(3).trim().split(/\s/)[0] === version);
if (start < 0) { console.error(`O CHANGELOG.md não tem a seção "## ${version}". Escreva as novidades e correções antes de criar a tag.`); process.exit(1); }
let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
if (end < 0) end = lines.length;
const section = lines.slice(start + 1, end).join('\n').trim();
if (!/^### /m.test(section)) { console.error(`A seção ${version} do CHANGELOG.md está vazia.`); process.exit(1); }

const exe = `Morrow-Setup-${version}.exe`;
process.stdout.write(`## Para instalar

Baixe o **\`${exe}\`** (em Assets, logo abaixo) e rode. Quem já tem o Morrow 0.12 ou mais novo recebe esta versão sozinho: aparece "Atualizar para ${version}" no rodapé da barra lateral.

<sub>Os arquivos \`latest.yml\` e \`.blockmap\` são da atualização automática, e "Source code" é o código-fonte. Não precisa baixar nenhum deles. Na primeira instalação, o Windows pode avisar que o app não é reconhecido: clique em "Mais informações" e em "Executar assim mesmo".</sub>

${section}
`);
