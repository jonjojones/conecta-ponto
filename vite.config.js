import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Stamps public/sw.js with an id derived from the hashed build output, so a deploy with
// changed code also changes the service worker and its cache name.
function serviceWorkerBuildId() {
  let outDir;
  let files = [];
  return {
    name: 'service-worker-build-id',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    generateBundle(_options, bundle) { files = Object.keys(bundle).sort(); },
    closeBundle() {
      const file = resolve(outDir, 'sw.js');
      const source = readFileSync(file, 'utf8');
      if (!source.includes('__BUILD_ID__')) throw new Error('sw.js is missing its __BUILD_ID__ placeholder');
      const buildId = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      writeFileSync(file, source.replaceAll('__BUILD_ID__', buildId));
    }
  };
}

export default defineConfig({ plugins: [react(), serviceWorkerBuildId()] });
