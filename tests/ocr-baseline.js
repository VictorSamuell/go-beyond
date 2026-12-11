import { createWorker, PSM } from 'tesseract.js';
export async function baselineWorker() {
  const worker = await createWorker(['por', 'eng'], 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr', workerBlobURL: false });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  return worker;
}
