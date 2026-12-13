/* Musiz Musi — IndexedDB storage */
const DB = (() => {
  const NAME = 'musiz-musi';
  const VERSION = 1;
  const STORES = ['songs', 'blobs', 'playlists', 'muzi', 'kv', 'dirs'];
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) {
            db.createObjectStore(s, s === 'kv' ? undefined : { keyPath: 'id' });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }

  async function tx(store, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      let result;
      const r = fn(s);
      if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  return {
    get: (store, key) => tx(store, 'readonly', s => s.get(key)),
    all: (store) => tx(store, 'readonly', s => s.getAll()),
    put: (store, val, key) => tx(store, 'readwrite', s => key !== undefined ? s.put(val, key) : s.put(val)),
    del: (store, key) => tx(store, 'readwrite', s => s.delete(key)),
    clear: (store) => tx(store, 'readwrite', s => s.clear()),
    putMany: (store, vals) => tx(store, 'readwrite', s => { vals.forEach(v => s.put(v)); }),
    kvGet: (key) => tx('kv', 'readonly', s => s.get(key)),
    kvSet: (key, val) => tx('kv', 'readwrite', s => s.put(val, key)),
  };
})();
