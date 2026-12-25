/* The phone's own database (IndexedDB), one for each person's library, so two people on one phone never mix. '' is the library from before signing in.
   "mine" is everything I keep, plus one record "~sync" that says how far this phone has read from the server. "out" is what the outside sources said. */
function openStore(who) {
  let p = null; const name = 'sagapulse' + (who ? '-' + who : '');
  const open = () => p || (p = new Promise((ok, no) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('mine', { keyPath: 'id' }); r.result.createObjectStore('out', { keyPath: 'k' }); };
    r.onsuccess = () => { r.result.onclose = r.result.onversionchange = () => { try { r.result.close(); } catch (e) {} p = null; }; ok(r.result); }; r.onerror = () => { p = null; no(r.error); };
  }));
  const run = async (store, mode, fn) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('stopped')); }); };
  /* iPhones sometimes drop the database while the app sleeps: open it again and try once more */
  const safe = async (...a) => { try { return await run(...a); } catch (e) { p = null; return run(...a); } };
  return {
    all: s => safe(s, 'readonly', o => o.getAll()),
    put: (s, l) => safe(s, 'readwrite', o => { for (const x of l) o.put(x); }),
    /* mine is joined with what is stored, never written over it: the app may be open twice */
    join: l => safe('mine', 'readwrite', o => { for (const x of l) { if (x.id[0] === '~') { o.put(x); continue; } const q = o.get(x.id); q.onsuccess = () => o.put(q.result ? merge(q.result, x) : x); } }),
    del: (s, l) => safe(s, 'readwrite', o => { for (const k of l) o.delete(k); }),
    clear: s => safe(s, 'readwrite', o => { o.clear(); }),
    close: async () => { if (p) (await p.catch(() => ({ close() {} }))).close(); p = null; },
    drop: async () => { if (p) (await p.catch(() => ({ close() {} }))).close(); p = null; return new Promise(ok => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => ok(); }); }
  };
}
