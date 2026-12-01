import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

// interface (janela)
const renderer = await esbuild.context({
  entryPoints: ['src/renderer.js'],
  bundle: true,
  outfile: 'dist/renderer.js',
  format: 'iife',
  platform: 'browser',
  target: 'chrome120',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
  legalComments: 'none',
});

// integrações (Granola, Jira, Linear) do processo principal, com o SDK do MCP embutido
const granola = await esbuild.context({
  entryPoints: ['integrations.js'],
  bundle: true,
  outfile: 'dist/integrations.js',
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  external: ['electron'],
  minify: !watch,
  logLevel: 'info',
  legalComments: 'none',
});

if (watch) {
  await renderer.watch();
  await granola.watch();
} else {
  for (const ctx of [renderer, granola]) { await ctx.rebuild(); await ctx.dispose(); }
}
