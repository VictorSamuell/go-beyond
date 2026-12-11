import { mkdir, copyFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const destination = path.resolve('public/ocr');
await mkdir(destination, { recursive: true });
await copyFile(require.resolve('tesseract.js/dist/worker.min.js'), path.join(destination, 'worker.min.js'));
const core = path.dirname(require.resolve('tesseract.js-core/package.json'));
for (const file of await readdir(core)) {
  if (/\.wasm(\.js)?$/.test(file)) await copyFile(path.join(core, file), path.join(destination, file));
}
for (const lang of ['por', 'eng']) {
  const data = require(`@tesseract.js-data/${lang}`);
  await copyFile(path.join(data.langPath, `${lang}.traineddata.gz`), path.join(destination, `${lang}.traineddata.gz`));
  const qualityPath = path.join(destination, 'quality-v2');
  await mkdir(qualityPath, { recursive: true });
  await copyFile(path.join(data.langPath, '..', '4.0.0_best_int', `${lang}.traineddata.gz`), path.join(qualityPath, `${lang}.traineddata.gz`));
}
console.log('Reconhecimento de texto pronto para uso local.');
