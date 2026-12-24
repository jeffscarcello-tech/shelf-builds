/* The phone's own database (IndexedDB): "mine" is everything I keep, "out" is what the outside sources said. Nothing here leaves the phone. */
const DB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((ok, no) => {
    const r = indexedDB.open('sagapulse', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('mine', { keyPath: 'id' }); r.result.createObjectStore('out', { keyPath: 'k' }); };
    r.onsuccess = () => { r.result.onclose = r.result.onversionchange = () => { try { r.result.close(); } catch (e) {} p = null; }; ok(r.result); }; r.onerror = () => { p = null; no(r.error); };
  }));
  const run = async (store, mode, fn) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('stopped')); }); };
  /* iPhones sometimes drop the database while the app sleeps: open it again and try once more */
  const safe = async (...a) => { try { return await run(...a); } catch (e) { p = null; return run(...a); } };
  return {
    all: s => safe(s, 'readonly', o => o.getAll()),
    put: (s, l) => safe(s, 'readwrite', o => { for (const x of l) o.put(x); }),
    clear: s => safe(s, 'readwrite', o => { o.clear(); })
  };
})();
