import { request } from './access.js';
import { digest } from '../src/library.js';

// Never replay a metered request on reload.
export const recovery = null;
export async function all() {
  let cursor = '';
  const result = [];
  do {
    const page = await request({ op: 'list', cursor });
    for (const row of page.items) {
      if (!/^[a-f0-9]{64}$/.test(row.id) || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(row.thumbnail)) {
        throw new Error('Registro inválido na biblioteca.');
      }
      result.push(row);
    }
    cursor = page.cursor;
  } while (cursor);
  return result;
}
export function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Erro ao ler imagem.'));
    reader.readAsDataURL(blob);
  });
}
export async function original(item) {
  if (item.blob) return item.blob;
  const response = await request({ op: 'image', id: item.id });
  const bytes = Uint8Array.from(atob(response.image), c => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: item.mime });
  if (await digest(blob) !== item.id) throw new Error('O arquivo retornado não corresponde a este print.');
  return blob;
}
async function thumbnail(blob) {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL('image/jpeg', .68);
  return url.length > 30000 ? canvas.toDataURL('image/jpeg', .32) : url;
}
export async function save(item) {
  const { blob, ocr, vision, ...meta } = item;
  const payload = { op: 'save', item: meta };
  if (!meta.version) {
    meta.thumbnail = await thumbnail(blob);
    payload.image = await base64(blob);
  }
  const result = await request(payload);
  Object.assign(item, result);
}
export async function insert(item) { await save(item); return true; }
export async function updateExisting(id, update, snapshot) {
  if (id !== snapshot.id) throw new Error('Print incorreto.');
  const next = update(snapshot);
  if (next === snapshot) return;
  await save(next);
  return next;
}
export const remove = (id, version) => request({ op: 'remove', id, version });
export async function saveMany(items) {
  let saved = 0;
  for (const item of items) {
    try { await save(item); saved++; }
    catch (error) { throw new Error(`Restauração interrompida após ${saved} prints. Sincronize e tente de novo. ${error.message}`); }
  }
}
