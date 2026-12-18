import { recognizeDetailed as recognizeInBrowser } from './tesseract-ocr.js';

export const engineLabels = { auto: 'Automático', paddleocr: 'PaddleOCR', 'paddleocr-vl': 'PaddleOCR-VL', tesseract: 'Leitor leve' };
export async function localStatus() {
  try {
    const response = await fetch('/api/ocr/health', { signal: AbortSignal.timeout(2000) });
    if (!response.ok) return null;
    const data = await response.json();
    return data.status === 'ready' && Array.isArray(data.engines) ? data : null;
  } catch { return null; }
}
export function preferredEngine() {
  try { return localStorage.getItem('go-beyond-reader') || 'auto'; } catch { return 'auto'; }
}
export async function recognizeDetailed(image, progress = () => {}, options = {}) {
  let engine = options.engine || preferredEngine();
  if (engine === 'auto') {
    const status = await localStatus();
    engine = status?.engines.includes(status.defaultEngine) ? status.defaultEngine : status?.engines.includes('paddleocr') ? 'paddleocr' : 'tesseract';
  }
  if (engine === 'tesseract') return { ...await recognizeInBrowser(image, message=>progress(message,engine), options), engine: 'tesseract' };
  if (!['paddleocr', 'paddleocr-vl', 'vision'].includes(engine)) throw new Error('Leitor inválido.');
  if (options.chat) progress('O Qwen está lendo o print e preparando a resposta…');
  else progress(engine === 'vision' ? 'Descrevendo a imagem neste computador. A primeira análise carrega o modelo…' : `${engineLabels[engine]}: lendo no seu computador. A primeira leitura carrega o modelo…`, engine);
  const form = new FormData();
  form.append('file', image, 'print.png'); form.append('engine', engine); form.append('rotation', options.rotation || 'auto');
  if (options.chat) form.append('chat', JSON.stringify(options.chat));
  return sendRequest('/api/ocr/recognize', form, engine, options);
}

export function askLibrary(chat, signal) {
  const form = new FormData();
  form.append('chat', JSON.stringify(chat));
  return sendRequest('/api/ocr/library-chat', form, 'vision', { chat, signal });
}

async function sendRequest(endpoint, form, engine, options) {
  const requestId = crypto.randomUUID();
  form.append('request_id', requestId);
  const cancel = () => {
    const data = new FormData(); data.append('request_id', requestId);
    void fetch('/api/ocr/cancel', { method: 'POST', headers: { 'X-Go-Beyond': 'local' }, body: data, signal: AbortSignal.timeout(15000) }).catch(() => {});
  };
  const timeout = AbortSignal.timeout(310000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  signal.addEventListener('abort', cancel, { once: true });
  let response;
  try {
    response = await fetch(endpoint, { method: 'POST', headers: { 'X-Go-Beyond': 'local' }, body: form, signal });
  } catch (error) {
    if (options.signal?.aborted) throw new DOMException('Leitura cancelada.', 'AbortError');
    if (options.chat) throw new Error(error.name === 'TimeoutError' ? 'O Qwen demorou demais. Tente uma pergunta mais curta.' : 'Serviço local indisponível. Abra iniciar.cmd e tente novamente.');
    throw new Error(error.name === 'TimeoutError' ? 'A leitura demorou demais. Tente outra imagem.' : 'O serviço local está desligado. Abra iniciar.cmd ou escolha o Leitor leve.');
  } finally {
    signal.removeEventListener('abort', cancel);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.detail || 'Não foi possível executar o leitor local.');
  if (options.chat) {
    if (typeof result?.answer !== 'string' || !result.answer.trim()) throw new Error('Sem resposta do Qwen. Reinicie o app pelo iniciar.cmd.');
  } else if (engine === 'vision') {
    if (typeof result?.description !== 'string' || !Array.isArray(result.tags) || !result.tags.every(tag => typeof tag === 'string')) throw new Error('Descrição visual inválida.');
  } else if (typeof result?.text !== 'string') throw new Error('Resposta inválida do leitor local.');
  return result;
}
export async function releaseLocalReader() {
  const response = await fetch('/api/ocr/release', { method: 'POST', headers: { 'X-Go-Beyond': 'local' } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail || 'Não foi possível liberar o leitor.');
  return result;
}
export async function recognize(image, progress, options) { return (await recognizeDetailed(image, progress, options)).text; }
export function describeImage(image, progress, options = {}) { return recognizeDetailed(image, progress, { ...options, engine: 'vision' }); }
