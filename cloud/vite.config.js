import { pdfAssets } from '../scripts/pdf-assets.mjs';
import { localSoundtrack } from '../scripts/local-soundtrack.mjs';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { copyFileSync } from 'node:fs';

const modulePath = file => fileURLToPath(new URL(file, import.meta.url));
export default defineConfig({
  publicDir: false,
  build: { outDir: 'dist-cloud' },
  resolve: { alias: [
    { find: /^\.\/edition\.js$/, replacement: modulePath('edition.js') },
    { find: /^\.\/db\.js$/, replacement: modulePath('database.js') },
    { find: /^\.\/ocr\.js$/, replacement: modulePath('reader.js') },
  ] },
  plugins: [localSoundtrack(), pdfAssets(), {
    name: 'cloud-entry',
    transformIndexHtml: {
      order: 'pre',
      handler: html => html.replace('/src/main.js', '/cloud/start.js')
        .replace('com leitura de texto local e gratuita', 'na sua conta Cloud')
        .replace('<title>Go Beyond', '<title>Go Beyond Cloud'),
    },
    closeBundle() { copyFileSync('public/favicon.svg', 'dist-cloud/favicon.svg'); },
  }],
});
