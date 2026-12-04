import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

mkdirSync(new URL('../runtime', import.meta.url), { recursive: true });
const folder = new URL('../', import.meta.url);
for (const [source, name] of [['app.js','game-exp6-08-1.js'],['chart-worker-public.js','chart-exp5-16.js'],['chart-worker-layered.js','chart-layered-568.js'],['video-index-worker.js','video-index-cadence.js']]) {
  const result = await build({
    absWorkingDir: fileURLToPath(folder),
    entryPoints: ['src/' + source],
    outfile: 'runtime/' + name,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    metafile: true,
    legalComments: 'eof',
    minify: name.startsWith('video-index')
  });
  const emitted = Object.values(result.metafile.outputs);
  if ((name.startsWith('chart-') || name.startsWith('video-index')) && emitted.some(output => output.imports.length)) {
    throw Error('A worker cannot depend on separately fetched modules.');
  }
}
