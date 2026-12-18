// Preserve o nome do banco: a identidade visual pode mudar sem perder a biblioteca.
import { createRecovery } from './recovery.js';
let connection;
export const recovery = createRecovery(database);
export const original = async item => item.blob;
export function database() {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open('recorte-library', 2);
    request.onupgradeneeded = event => {
      if (event.oldVersion < 1) request.result.createObjectStore('prints', { keyPath: 'id' });
      request.result.createObjectStore('imports', { keyPath: 'key' });
    };
    request.onblocked = () => reject(Error('Feche as outras abas do Go Beyond e recarregue para atualizar a biblioteca.'));
    request.onsuccess = () => {
      request.result.onversionchange = () => {request.result.close();connection=undefined;};
      resolve(request.result);
    };
    request.onerror = () => reject(new Error('Não foi possível abrir a biblioteca neste navegador.'));
  });
  return connection;
}
async function transaction(mode, operation, stores = ['prints']) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = operation(tx.objectStore('prints'));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = tx.onabort = () => reject(new Error('Não foi possível salvar. Confira o espaço disponível no navegador e exporte um backup.'));
  });
}
export const all = () => transaction('readonly', store => store.getAll());
export const save = item => transaction('readwrite', store => store.put(item));
// A second tab may have imported the same image since the last refresh.
export async function insert(item, record) {
  let inserted = false;
  await transaction('readwrite', store => {
    const request=store.getKey(item.id);
    request.onsuccess=()=>{
      if (request.result !== undefined) return;
      store.add(item);
      // Save the original and replace the temporary file by its id atomically.
      // Resuming will never recreate a print deleted after this point.
      if (record?.key) {
        const {file,...info}=record;
        store.transaction.objectStore('imports').put({...info,savedId:item.id});
      }
      inserted=true;
    };
  }, record?.key ? ['prints','imports'] : ['prints']);
  return inserted;
}
// Read and write in one transaction so a slow analysis cannot undo edits or deletions in another tab.
export async function updateExisting(id, update) {
  let saved;
  await transaction('readwrite', store => {
    const request = store.get(id);
    request.onsuccess = () => {
      const current = request.result;
      if (!current) return;
      const next = update(current);
      if (next === current) return;
      store.put(next);
      saved = next;
    };
  });
  return saved;
}
export const remove = id => transaction('readwrite', store => store.delete(id));
export const saveMany = items => transaction('readwrite', store => { for (const item of items) store.put(item); });
