/* Keeps this phone and the server in step. No screens in here, so it can be tested with several pretend phones.
   ask(body) sends one question and gives { status, d }, or throws when there is no signal. save(list) joins records into the phone's database, over(list) replaces them. */
export function makeSync({ lib, pid, ask, save, over, changed = () => {}, state = () => {} }) {
  let st = { id: '~sync', cur: 0, gen: '', off: 0, at: 0 }, going = null, again = false; const PUT = 1500, SIZE = 900000;
  const batch = () => { const l = []; let n = 0; for (const x of lib.unsent()) { n += JSON.stringify(x).length; if (l.length && (l.length >= PUT || n > SIZE)) break; l.push(x); } return l; };
  async function round() {
    for (let i = 0, odd = 0; i < 2000; i++) {
      const put = batch(), { status, d } = await ask({ pid, cur: st.cur, gen: st.gen, put });
      if (status === 409 && d.error === 'clock' && odd++ < 3) { st.off = d.now - Date.now(); await over([...lib.calm(d.now), st]); continue; }   // this phone's clock is ahead: set its changes to now, and use the server's clock from here on
      if (status !== 200) return { status, error: d.error };
      if (Math.abs(d.now - Date.now() - st.off) > 5000) st.off = Math.abs(d.now - Date.now()) > 5000 ? d.now - Date.now() : 0;
      if (d.reset) { if (odd++ > 2) return { status: 500, error: 'The server sent something odd. Try again.' }; st.cur = 0; st.gen = d.gen; await over([...lib.resend(), st]); continue; }
      const mine = lib.sent(put), got = lib.take(d.got); st.cur = d.cur; st.gen = d.gen; st.at = Date.now(); await save([...new Set([...mine, ...got]), st]); if (got.length) changed(got);
      if (!d.more && !lib.waiting()) return { status: 200 };
    }
    return { status: 500, error: 'This is taking too long. It will carry on later.' };
  }
  /* one at a time. Asked again while busy: goes round once more at the end, so the newest change is never left behind */
  function run() {
    if (going) { again = true; return going; }
    going = (async () => { let r; state('busy'); do { again = false; try { r = await round(); } catch (e) { r = { status: 0, error: e.message }; } } while (again && r.status === 200); going = null; state(r.status === 200 ? 'ok' : r.status === 401 ? 'out' : r.status === 403 ? 'gone' : r.status === 0 ? 'wait' : 'bad', r.error); return r; })(); return going;
  }
  return { run, load: s => { if (s) st = { ...st, ...s }; }, now: () => Date.now() + st.off, get at() { return st.at; }, get busy() { return !!going; } };
}
