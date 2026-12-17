import { request, config } from './access.js';
import { base64 } from './database.js';

export const engineLabels = { auto: 'Qwen', vision: 'Qwen' };
export const preferredEngine = () => 'auto';
export const releaseLocalReader = async () => {};
export const cloudName = config.preview ? 'Prévia local' : 'AWS';

export async function localStatus() {
  const state = await request({ op: 'status' });
  const quota = document.querySelector('#cloud-quota');
  if (quota) quota.textContent = `${cloudName} · IA ${state.used}/${state.limit} este mês`;
  return { ...state, engines: ['vision'], supportsChat: true, supportsLibraryChat: true, visionReady: state.ready };
}

async function jpeg(blob, rotation) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  const degrees = Number(rotation) || 0;
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
  canvas.width = degrees % 180 ? h : w;
  canvas.height = degrees % 180 ? w : h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(degrees * Math.PI / 180);
  ctx.drawImage(bitmap, -w / 2, -h / 2, w, h);
  bitmap.close();
  const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .86));
  if (!image || image.size > 1500000) throw new Error('Imagem muito grande para a IA.');
  return base64(image);
}
async function run(payload, signal) {
  signal?.throwIfAborted();
  try {
    const result = await request({op: 'ai', ...payload}, signal);
    if (payload.chat && !result.answer?.trim()) throw new Error('O Qwen não retornou uma resposta.');
    return result;
  } finally {
    void localStatus().catch(() => {});
  }
}
export async function recognizeDetailed(blob, progress = () => {}, options = {}) {
  progress('Analisando com Qwen · ' + cloudName + '…');
  const image = await jpeg(blob, options.rotation);
  const mode = options.chat ? 'print' : options.describe ? 'describe' : 'ocr';
  return run({ mode, image, chat: options.chat }, options.signal);
}
export const describeImage = (blob, progress, options) => recognizeDetailed(blob, progress, { ...options, describe: true });
export const askLibrary = (chat, signal) => run({ mode: 'library', chat }, signal);
