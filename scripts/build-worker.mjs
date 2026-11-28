import { rm } from 'node:fs/promises';
import { build as buildClient } from 'vite';
import { build as buildWorker } from 'esbuild';

await rm('dist', {recursive:true,force:true});
await buildClient({build:{outDir:'dist/client'}});
await buildWorker({
  entryPoints: ['worker/index.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: 'dist/server/index.js',
});
