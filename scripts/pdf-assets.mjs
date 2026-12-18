import { cpSync } from 'node:fs';
import { resolve } from 'node:path';

// Keep PDF rendering offline, including embedded CJK text and JPEG 2000 scans.
export function pdfAssets() {
  let source, target;
  return {
    name: 'go-beyond-pdf-assets',
    configResolved(config) {
      source = resolve(config.root,'node_modules/pdfjs-dist');
      target = resolve(config.root,config.build.outDir,'assets/pdfjs');
    },
    writeBundle() {
      for (const file of ['cmaps','standard_fonts','wasm','iccs','LICENSE']) {
        cpSync(resolve(source,file),resolve(target,file),{recursive:true});
      }
    },
  };
}
