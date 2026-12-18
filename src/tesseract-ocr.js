import { createWorker, PSM } from 'tesseract.js';
import { loadImage, prepareImage } from './ocr-image.js';
import { evaluate, resultFrom } from './ocr-quality.js';

let worker;
let rejectWorkerError;
let inUse = false;
export async function recognizeDetailed(image, progress = () => {}, options = {}) {
  options.signal?.throwIfAborted();
  if (inUse) throw new Error('Aguarde a leitura atual terminar.');
  inUse = true;
  let timer, bitmap, current = worker;
  let cancelled = false;
  let passes = 0;
  const failure = new Promise((_, reject) => { rejectWorkerError = reject; });
  const abort = () => rejectWorkerError?.(new DOMException('Leitura cancelada.', 'AbortError'));
  options.signal?.addEventListener('abort',abort,{once:true});
  const check = () => { if (cancelled) throw new Error('Leitura cancelada.'); };
  try {
    return await Promise.race([
      (async () => {
        if (!current) {
          progress('Preparando o leitor de documentos…');
          current = await createWorker(['por', 'eng'], 1, {
            workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr/quality-v2',
            cachePath: 'go-beyond-quality-v2', workerBlobURL: false,
            errorHandler: error => rejectWorkerError?.(new Error(String(error))),
          });
          if (cancelled) { await current.terminate(); throw new Error('Leitura cancelada.'); }
          worker = current;
          await current.setParameters({ user_defined_dpi: '300' });
        }
        bitmap = await loadImage(image);
        check();
        const run = async (angle, mode, enhanced, target, message, deskew = false) => {
          check(); progress(message);
          const canvas = prepareImage(bitmap, { angle, enhance: enhanced, target });
          try {
            await current.setParameters({ tessedit_pageseg_mode: mode });
            const { data } = await current.recognize(canvas, { rotateAuto: deskew }, { text: true, blocks: true });
            check(); passes++;
            return { data, angle, ...evaluate(data) };
          } finally { canvas.width = canvas.height = 1; }
        };
        const forcedAngle = options.rotation !== undefined && options.rotation !== 'auto';
        let angle = forcedAngle ? Number(options.rotation) : 0;
        if (![0, 90, 180, 270].includes(angle)) throw new Error('Orientação inválida.');
        const primaryMode = options.mode === 'print' ? PSM.SPARSE_TEXT : PSM.AUTO;
        let orientation = await run(angle, PSM.SPARSE_TEXT, false, 1400, 'Verificando a orientação do texto…');
        // Clear upright images avoid three extra recognition passes.
        if (!forcedAngle && (orientation.confidence < 80 || orientation.useful < 5)) {
          for (const rotation of [90, 270, 180]) {
            const candidate = await run(rotation, PSM.SPARSE_TEXT, false, 1400, `Comparando orientação ${rotation}°…`);
            if (candidate.score > orientation.score) orientation = candidate;
          }
          angle = orientation.angle;
        }
        const candidates = [];
        candidates.push(await run(angle, primaryMode, false, 2400, 'Lendo o texto em maior resolução…', true));
        candidates.push(await run(angle, primaryMode, true, 2400, 'Comparando uma versão com contraste ajustado…', true));
        if (options.mode !== 'document') {
          const alternateMode = primaryMode === PSM.AUTO ? PSM.SPARSE_TEXT : PSM.AUTO;
          candidates.push(await run(angle, alternateMode, true, 2400, 'Conferindo a organização dos blocos de texto…', true));
        }
        // Keep the orientation pass as a fallback if enlargement/deskew hurt quality.
        candidates.push(orientation);
        candidates.sort((a, b) => b.score - a.score);
        const best = candidates[0];
        return resultFrom(best.data, best.angle, passes);
      })(),
      failure,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('A leitura demorou demais. Tente recortar a área de texto ou escolher a orientação.')), 180000); }),
    ]);
  } catch (error) {
    cancelled = true;
    if (current) void current.terminate();
    if (worker === current) worker = undefined;
    throw error;
  } finally {
    options.signal?.removeEventListener('abort',abort);
    clearTimeout(timer); bitmap?.close(); rejectWorkerError = undefined; inUse = false;
  }
}
export async function recognize(image, progress, options) {
  return (await recognizeDetailed(image, progress, options)).text;
}
