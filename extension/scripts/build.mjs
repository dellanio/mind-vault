import * as esbuild from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const outdir = resolve(root, 'dist');
mkdirSync(outdir, { recursive: true });

const watch = process.argv.includes('--watch');

const entryPoints = [
  resolve(root, 'src/background.ts'),
  resolve(root, 'src/content.ts'),
  resolve(root, 'src/sidepanel.ts'),
  resolve(root, 'src/options.ts'),
];

const ctxOptions = {
  entryPoints,
  outdir,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['chrome120', 'edge120'],
  sourcemap: true,
  logLevel: 'info',
};

if (watch) {
  const ctx = await esbuild.context(ctxOptions);
  await ctx.watch();
  console.log('Watching extension sources...');
} else {
  await esbuild.build(ctxOptions);
}
