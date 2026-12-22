import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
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

// Link previews (WhatsApp, Facebook) need an absolute image address. With VITE_SITE_URL set
// at build time, e.g. https://seu-dominio.com.br, "/og.png" becomes a full URL.
function absoluteShareImage(siteUrl) {
  return {
    name: 'absolute-share-image',
    transformIndexHtml(html) {
      const site = (siteUrl || '').replace(/\/+$/, '');
      return site ? html.replace('content="/og.png"', `content="${site}/og.png"`) : html;
    }
  };
}

// VITE_SITE_URL comes from the environment or from .env files such as .env.production.
export default defineConfig(({ mode }) => ({
  plugins: [react(), serviceWorkerBuildId(), absoluteShareImage(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL)]
}));
