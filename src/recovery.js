// Each local import owns a lock until its rows are done. Closing the tab
// releases it, so another tab can explicitly resume that batch.
const prefix = 'go-beyond-import-';
const range = id => IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);

export function createRecovery(database) {
  async function journal(mode, operation) {
    const db = await database();
    return new Promise((resolve,reject)=>{
      const tx = db.transaction('imports',mode);
      tx.onabort = () => reject(tx.error || Error('Falha ao atualizar a fila.'));
      const request = operation(tx.objectStore('imports'));
      tx.oncomplete = () => resolve(request?.result);
    });
  }
  const clear = key => journal('readwrite',store=>store.delete(key));
  async function start(records, run, unavailable) {
    if (!navigator.locks || !records.some(r=>r.persist)) return run(records);
    const id = Date.now()+'-'+crypto.randomUUID();
    return navigator.locks.request(prefix+id,async()=>{
      const saved = records.map((row,index)=>row.persist ? {...row,key:[id,index]} : row);
      try {
        await journal('readwrite',store=>{
          for (const row of saved) if (row.key) store.put(row);
        });
      } catch {
        unavailable();
        return run(records);
      }
      return run(saved);
    });
  }
  async function pending() {
    if (!navigator.locks) return [];
    const keys = await journal('readonly',store=>store.getAllKeys());
    const {held} = await navigator.locks.query();
    const busy = new Set(held.map(lock=>lock.name));
    return [...new Set(keys.map(([id])=>id))].filter(id=>!busy.has(prefix+id));
  }
  async function recover(ids, run) {
    for (const id of ids) {
      await navigator.locks.request(prefix+id,{ifAvailable:true},async lock=>{
        if (!lock) return;
        if (!run) return clear(range(id));
        const records = await journal('readonly',store=>store.getAll(range(id)));
        if (records.length) await run(records);
      });
    }
  }
  return {start,pending,recover,clear};
}
