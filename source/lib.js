/* SagaPulse library: everything a person keeps (one set of parts for books and movies), with no screens and no network, so it can be tested by itself.
   MINE: small records { id, v: { field: value }, t: { field: time }, s: { field: time } }. Every field has its own time, so two phones that change different things on one item both win.
     s is the time of the copy the server has. A field is waiting to be sent while t and s differ. Suggestions carry time 1, so anything a person did beats them.
     i:<side>:<ref>       a book or movie in the library. Tags are fields too: "tag:<key>" is 1 when on, 0 when I took it off.
     p:<item id>:<n>      one time it was read or watched, with a date, or '' when the date is not known. n is 1 for the first time.
     s:<side>:<series id> a series I follow or made. "add:<ref>", "del:<ref>", "pos:<ref>", "main:<ref>", "out:<ref>" and "order" are my changes to it.
     t:<side>:<key>       a tag I made, renamed, merged, hid or deleted.
   OUTSIDE: details and series lists from the sources, kept apart in "out". It can all be thrown away without touching MINE. */
import { arrange, progress, norm, TAGS, today, ID_OK, FIELD_OK } from './workers/rules.js';
export const SIDES = {
  books: { name: 'Books', one: 'book', many: 'books', did: 'read', status: { want: 'Want to Read', now: 'Reading', done: 'Read', quit: "Didn't Finish" }, order: ['now', 'want', 'done', 'quit'], again: 'Read again', by: 'Author' },
  movies: { name: 'Movies', one: 'movie', many: 'movies', did: 'watched', status: { want: 'Want to Watch', done: 'Watched', quit: "Didn't Finish" }, order: ['want', 'done', 'quit'], again: 'Watched again', by: 'Director' }
};
export const tagKey = s => String(s == null ? '' : s).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const last = by => { const w = norm(String(by || '').split(',')[0]).split(' '); return w[w.length - 1] || ''; };
const eq = (a, b) => a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));
const wins = (v, t, r, k) => !(k in r.t) || t > r.t[k] || (t === r.t[k] && JSON.stringify(v ?? null) > JSON.stringify(r.v[k] ?? null));
/* taken out of the library. A change made on another phone after that (a rating, a note, a status) brings it back, so nobody's work is lost */
const OWN = ['status', 'rating', 'note', 'owned', 'format', 'start'], gone = r => !r.v.added || (!!r.v.del && !OWN.some(k => r.v[k] && r.t[k] > r.t.del));
/* two copies of one record: the newer change wins, field by field. The same answer whichever copy comes first. */
export function merge(a, b) {
  const r = { id: a.id, v: { ...a.v }, t: { ...a.t }, s: { ...a.s } };
  for (const k in b.s) if (!(r.s[k] >= b.s[k])) r.s[k] = b.s[k];
  for (const k of Object.keys(b.t)) if (wins(b.v[k], b.t[k], r, k)) { r.v[k] = b.v[k] ?? null; r.t[k] = b.t[k]; }
  return r;
}
export function makeLib({ save = () => {}, saveOut = () => {}, now = Date.now, day = () => today() } = {}) {
  const recs = new Map(), out = new Map(), dirty = new Set(); let log = null, clock = 0, ver = 0, made = null;
  const stamp = () => (clock = Math.max(now(), clock + 1)), rnd = () => now().toString(36) + Math.random().toString(36).slice(2, 7);
  function put(id, fields, soft) {   // soft: a suggestion, never newer than anything a person did
    let r = recs.get(id); if (!r) recs.set(id, (r = { id, v: {}, t: {}, s: {} }));
    for (const [k, x] of Object.entries(fields)) { const old = r.v[k] ?? null, v = x === undefined ? null : x; if (eq(old, v)) continue; if (log) log.push([id, k, old, v]); r.v[k] = v; r.t[k] = soft && !(k in r.t) ? 1 : stamp(); dirty.add(id); ver++; }
  }
  function flush() { if (!dirty.size) return; const l = [...dirty].map(i => recs.get(i)); dirty.clear(); save(l); }
  /* every change goes through act(). It saves once, and gives back a function that undoes just that change. */
  function act(fn) {
    if (log) { fn(); return () => {}; }
    const mine = log = []; try { fn(); } finally { log = null; flush(); }
    return () => act(() => { for (const [id, k, old, v] of [...mine].reverse()) if (eq(recs.get(id).v[k] ?? null, v)) put(id, { [k]: old }); });
  }
  /* ---------- lookup tables, rebuilt only after a change ---------- */
  const nameKey = (side, title, by, year) => { const n = norm(title); return n ? n + '|' + (side === 'books' ? last(by) : year || '') : null; };
  function idx() {
    if (made && made.ver === ver) return made; const m = made = { ver, plays: new Map(), books: new Map(), movies: new Map(), names: { books: new Map(), movies: new Map() }, series: { books: [], movies: [] } };
    for (const r of recs.values()) if (r.id[0] === 'p' && r.v.at && !r.v.del) { if (!m.plays.has(r.v.item)) m.plays.set(r.v.item, []); m.plays.get(r.v.item).push({ id: r.id, date: r.v.date || '', at: r.v.at }); }
    for (const r of recs.values()) {
      const [k, side] = r.id.split(':', 2); if (k === 's' && r.v.on) m.series[side].push(r.id.slice(side.length + 3)); if (k !== 'i' || gone(r)) continue;
      const it = view(side, r, m.plays.get(r.id) || []); m[side].set(it.ref, it); const n = nameKey(side, it.title, it.by, it.year); if (n && !m.names[side].has(n)) m.names[side].set(n, it);
    }
    return m;
  }
  function view(side, r, plays) {
    const v = r.v, ref = r.id.slice(side.length + 3), o = out.get(side + ':' + ref) || {}; plays.sort((a, b) => (a.date || '0').localeCompare(b.date || '0') || a.at - b.at);
    return { id: r.id, side, ref, title: v.fixed ? v.title : o.title || v.title, by: v.fixed ? v.by || '' : o.by || v.by || '', year: v.fixed ? v.year : o.year || v.year || null, date: o.date || null, cover: o.cover || null, desc: o.desc || '', link: o.link || null, series: o.series || [], status: v.status || null, rating: v.rating || 0, note: v.note || '', owned: !!v.owned, format: v.format || null, start: v.start || '', added: v.added, tags: tagsOf(side, v), plays, done: plays.length > 0, finished: plays.length ? plays[plays.length - 1].date : '' };
  }
  const get = (side, ref) => idx()[side].get(ref) || null, all = side => [...idx()[side].values()];
  /* the same book under another number (typed in by hand, or found through the backup source) */
  const find = (side, e, by) => get(side, e.id || e.ref) || idx().names[side].get(nameKey(side, e.title, e.by || by, e.year)) || null;
  /* ---------- tags ---------- */
  const builtin = { books: new Map(TAGS.books.map(t => [tagKey(t), t])), movies: new Map(TAGS.movies.map(t => [tagKey(t), t])) };
  function tag(side, key) { const r = recs.get('t:' + side + ':' + key), v = r ? r.v : {}, own = builtin[side].get(key); return !own && !v.name ? null : { key, name: v.name || own, hidden: !!v.hidden, del: !!v.del, into: v.into || null }; }
  function real(side, key) { let t = tag(side, key); for (let i = 0; t && t.into && i < 12; i++) t = tag(side, t.into); return t && !t.del && !t.into ? t : null; }
  function tagsOf(side, v) { const s = new Map(); for (const k in v) if (k.startsWith('tag:') && v[k]) { const t = real(side, k.slice(4)); if (t && !t.hidden) s.set(t.key, t.name); } return [...s].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name)); }
  function tags(side) { const keys = new Set(builtin[side].keys()), p = 't:' + side + ':'; for (const i of recs.keys()) if (i.startsWith(p)) keys.add(i.slice(p.length)); return [...keys].map(k => tag(side, k)).filter(t => t && !t.del && !t.into).sort((a, b) => a.name.localeCompare(b.name)); }
  const tagNamed = (side, name) => tags(side).find(t => tagKey(t.name) === tagKey(name)) || null;
  function newTag(side, name) {
    name = String(name).normalize('NFKC').trim().replace(/\s+/g, ' ').slice(0, 30); let k = tagKey(name); if (!k) return null; const have = tagNamed(side, name); if (have) { if (have.hidden) put('t:' + side + ':' + have.key, { hidden: null }); return have.key; }
    const base = k; for (let n = 2; (t => t && !t.del)(tag(side, k)); n++) k = base + '~' + n;
    put('t:' + side + ':' + k, { name, del: null, into: null, hidden: null }); return k;
  }
  const setTag = (id, key, on) => put(id, { ['tag:' + key]: on ? 1 : 0 });
  /* taking a tag off also takes off any tag that was merged into it, or it would still show */
  function tagItem(side, id, key, on) { if (on) return setTag(id, key, 1); const v = recs.get(id).v; setTag(id, key, 0); for (const k in v) if (k.startsWith('tag:') && v[k]) { const t = real(side, k.slice(4)); if (t && t.key === key) setTag(id, k.slice(4), 0); } }
  function renameTag(side, key, name) { name = String(name).normalize('NFKC').trim().replace(/\s+/g, ' ').slice(0, 30); if (!name) return { bad: true }; const c = tagNamed(side, name); if (c && c.key !== key) return { clash: c }; put('t:' + side + ':' + key, { name }); return {}; }
  const withTag = (side, key) => [...idx()[side].values()].filter(it => { const v = recs.get(it.id).v; return Object.keys(v).some(k => k.startsWith('tag:') && v[k] && (t => t && t.key === key)(real(side, k.slice(4)))); });
  function mergeTag(side, from, to) { if (from === to) return; for (const it of withTag(side, from)) { setTag(it.id, to, 1); tagItem(side, it.id, from, 0); } put('t:' + side + ':' + from, { into: to }); }
  function deleteTag(side, key) { for (const it of withTag(side, key)) tagItem(side, it.id, key, 0); put('t:' + side + ':' + key, { del: 1 }); }
  const hideTag = (side, key, on) => put('t:' + side + ':' + key, { hidden: on ? 1 : null });
  /* suggested tags only ever fill a gap: a tag I took off (0) or already have (1) is left alone */
  function suggestTags(side, id, names) { const v = recs.get(id).v; for (const n of names || []) { const k = tagKey(n), t = real(side, k); if (t && v['tag:' + k] == null && v['tag:' + t.key] == null) put(id, { ['tag:' + t.key]: 1 }, true); } }
  function tiles(side) { const m = new Map(); for (const it of idx()[side].values()) for (const t of it.tags) { if (!m.has(t.key)) m.set(t.key, { ...t, count: 0, items: [] }); const x = m.get(t.key); x.count++; if (x.items.length < 3 && (it.cover || x.items.length < 1)) x.items.push(it); } return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)); }
  /* ---------- items ---------- */
  function add(side, info, status) {
    const have = find(side, info); if (have) { if (status && !have.status) setStatus(have, status); return have.id; }
    const id = create(side, info); if (status) setStatus(idx()[side].get(id.slice(side.length + 3)), status); return id;
  }
  function create(side, info) {
    const ref = info.id || 'u' + rnd(), id = 'i:' + side + ':' + ref, f = { title: String(info.title).trim(), by: info.by || '', year: info.year || null, added: now(), del: 0 };
    if (info.hand) f.fixed = 1; put(id, f); put(id, Object.fromEntries((info.series || []).map(s => ['in:' + s.id, s.pos ?? ''])), true); suggestTags(side, id, info.tags); return id;
  }
  const plays = id => idx().plays.get(id) || [];
  function addPlay(id, date) { const first = 'p:' + id + ':1', free = !recs.get(first) || recs.get(first).v.del; put(free ? first : 'p:' + id + ':' + rnd(), { item: id, at: now(), date: date || '', del: 0 }); }   // del: 0 is written on purpose: it beats an older removal made on another phone
  const dropPlays = (id, l = plays(id)) => { for (const p of l) put(p.id, { del: 1 }); };
  /* status and "read" are separate, so rereading a book never takes its tick away. mistake: it was never really read */
  function setStatus(it, s, { mistake, date } = {}) {
    if (s === 'done') { if (it.status !== 'done' || !it.done) { if (it.status === 'now') addPlay(it.id, date ?? day()); else if (!it.done) addPlay(it.id, date ?? ''); } }
    else { if (mistake) dropPlays(it.id); if (s === 'now' && (!it.start || it.done)) put(it.id, { start: day() }); }
    put(it.id, { status: s, via: null });
  }
  function remove(id, l) { dropPlays(id, l); const v = recs.get(id).v, f = { del: now() }; for (const k in v) if (!['title', 'by', 'year', 'fixed', 'added', 'del'].includes(k)) f[k] = null; put(id, f); }
  /* the check-off circles. list: series entries. Off: something only added by a tick leaves the library again, anything else goes back to the want list. */
  function tick(side, list, on, sid) {
    const its = list.map(e => e.item || find(side, e));
    list.forEach((e, i) => {
      const it = its[i];
      if (on) { const id = it ? it.id : create(side, e); if (!it) put(id, { via: 'tick' }); if (sid) put(id, { ['in:' + sid]: e.pos ?? '' }); if (!it || !it.done) { addPlay(id, it && it.status === 'now' ? day() : ''); put(id, { status: 'done' }); } }
      else if (it) { const v = recs.get(it.id).v; if (v.via === 'tick' && !it.rating && !it.note && !it.owned && !it.format && !it.start) remove(it.id, it.plays); else { dropPlays(it.id, it.plays); if (it.status !== 'now') put(it.id, { status: 'want' }); } }
    });
  }
  /* ---------- series ---------- */
  const srec = (side, sid) => recs.get('s:' + side + ':' + sid), sput = (side, sid, f) => put('s:' + side + ':' + sid, f);
  const follow = (side, s) => sput(side, s.id, { name: s.name, by: s.by || '', on: now(), own: s.own ? 1 : null });
  const makeSeries = (side, name) => { const id = 'u' + rnd(); follow(side, { id, name: name.trim().slice(0, 80), own: 1 }); return id; };
  function unfollow(side, sid) { sput(side, sid, { on: null }); }
  const addTo = (side, sid, e) => sput(side, sid, { ['add:' + (e.ref || e.id)]: { title: e.title, by: e.by || '', year: e.year || null, date: e.date || null}, ['del:' + (e.ref || e.id)]: 0 });
  function removeFrom(side, sid, ref) { const v = (srec(side, sid) || { v: {} }).v; sput(side, sid, v['add:' + ref] ? { ['add:' + ref]: null, ['pos:' + ref]: null, ['main:' + ref]: null, ['out:' + ref]: null } : { ['del:' + ref]: 1 }); }
  const change = (side, sid, ref, f) => sput(side, sid, Object.fromEntries(Object.entries(f).map(([k, x]) => [k + ':' + ref, x])));
  function resetSeries(side, sid) { const f = { order: null }; for (const k in srec(side, sid).v) if (/^(add|del|pos|main|out):/.test(k)) f[k] = null; sput(side, sid, f); }
  /* a whole series in order, with my changes on top of the outside list. partial: the outside list is not here, so only my own items show. */
  function series(side, sid, info) {
    const r = srec(side, sid), v = r ? r.v : {}, d = day(), o = out.get(side + ':s:' + sid), own = !!v.own, by = v.by || (info && info.by) || '';
    const link = e => { const it = find(side, e, by); return { ...e, item: it, title: it && recs.get(it.id).v.fixed ? it.title : e.title, by: (it && it.by) || e.by || by, cover: (it && it.cover) || e.cover }; };
    let base = o ? o.items : own ? [] : all(side).filter(it => recs.get(it.id).v['in:' + sid] != null).map(it => { const p = recs.get(it.id).v['in:' + sid]; return { id: it.ref, title: it.title, year: it.year, date: it.date || (it.year ? it.year + '-01-01' : side === 'movies' ? '1900-01-01' : ''), pos: p === '' ? null : p, users: 1 }; });
    const over = e => ['pos', 'main', 'out'].some(k => v[k + ':' + e.id] != null), a = arrange(side, base.filter(e => !over(e)), d), whole = p => p >= 1 && Number.isInteger(p), numbered = side === 'books' && a.main.some(e => whole(e.pos));
    const mineIn = Object.keys(v).filter(k => k.startsWith('add:') && v[k]).map(k => { const id = k.slice(4), it = get(side, id), x = v[k]; return { id, ...x, date: x.date || (it && it.date) || (x.year ? x.year + '-01-01' : side === 'movies' && !id.startsWith('tm') ? '1900-01-01' : ''), mine: true }; }).filter(e => !base.some(b => b.id === e.id));
    let main = a.main, extras = a.extras, coming = a.coming;
    for (const e of [...base.filter(over), ...mineIn]) {
      const x = { ...e, date: e.date || (e.year ? e.year + '-01-01' : ''), pos: v['pos:' + e.id] ?? e.pos ?? null }, w = v['out:' + e.id], m = v['main:' + e.id], soon = w != null ? !w : x.date ? x.date > d : side === 'movies';
      if (soon) { coming = [...coming, x]; continue; }
      if (!(m != null ? m : e.mine && x.pos == null ? true : x.pos != null ? whole(x.pos) : !numbered)) { extras = [...extras, x]; continue; }
      const at = x.pos != null ? main.findIndex(y => y.pos != null && y.pos > x.pos) : side === 'movies' ? main.findIndex(y => (y.date || '') > x.date) : -1; main = at < 0 ? [...main, x] : [...main.slice(0, at), x, ...main.slice(at)];
    }
    const keep = l => l.filter(e => !v['del:' + e.id]).map(link); main = keep(main); extras = keep(extras); coming = keep(coming);
    if (v.order) { const at = new Map(v.order.map((x, i) => [x, i])), known = main.filter(e => at.has(e.id)).sort((x, y) => at.get(x.id) - at.get(y.id)); main.forEach((e, i) => { if (at.has(e.id)) return; const j = i ? known.findIndex(x => x.id === main[i - 1].id) : -1; known.splice(j + 1, 0, e); }); main = known; }
    const done = new Set([...main, ...extras, ...coming].filter(e => e.item && e.item.done).map(e => e.id)), p = progress({ main, extras, coming }, done);
    return { id: sid, side, ...p, name: v.name || (info && info.name) || 'Series', by, own, on: !!v.on, added: v.on, main, extras, coming, partial: !o && !own, changed: Object.keys(v).some(k => /^(add|del|pos|main|out):/.test(k) && v[k] != null && !(v[k] === 0 && k.startsWith('del:'))) || !!v.order, removed: Object.keys(v).filter(k => k.startsWith('del:') && v[k]).length, at: o ? o.at : 0, extrasDone: extras.filter(e => done.has(e.id)).length };
  }
  const allSeries = side => idx().series[side].map(s => series(side, s)), inSeries = (side, ref) => { const it = get(side, ref); return allSeries(side).filter(s => [...s.main, ...s.extras, ...s.coming].some(e => e.id === ref || (it && e.item && e.item.id === it.id))); };
  const lastTouch = s => Math.max(0, ...s.main.filter(e => e.item && e.item.done).map(e => e.item.plays[e.item.plays.length - 1].at));
  /* what to read next in each series I have started. A series whose next one is already being read is left out. */
  const nextUp = side => allSeries(side).filter(s => s.next && !s.partial && s.done > 0 && !(s.next.item && s.next.item.status === 'now')).map(s => ({ s, e: s.next, t: lastTouch(s) })).sort((a, b) => b.t - a.t);
  /* ---------- the library list ---------- */
  const has = (it, s) => (s === 'done' ? it.done : it.status === s);
  const SORT = { added: (a, b) => b.added - a.added, title: (a, b) => norm(a.title).localeCompare(norm(b.title), 'en', { numeric: true }), by: (a, b) => last(a.by).localeCompare(last(b.by)) || SORT.title(a, b), rating: (a, b) => b.rating - a.rating || SORT.title(a, b), finished: (a, b) => (b.finished || '').localeCompare(a.finished || '') || SORT.title(a, b), year: (a, b) => (b.year || 0) - (a.year || 0) || SORT.title(a, b) };
  function list(side, { q = '', status = '', tags: want = [], sort = 'added' } = {}) { const w = norm(q).split(' ').filter(Boolean); return all(side).filter(it => (!status || has(it, status)) && want.every(k => it.tags.some(t => t.key === k)) && (!w.length || (h => w.every(x => h.includes(x)))(norm(it.title) + ' ' + norm(it.by)))).sort((a, b) => SORT[sort](a, b) || b.added - a.added); }
  /* ---------- outside data ---------- */
  function setOut(k, x) { out.set(k, x); ver++; saveOut([[k, x]]); }
  function learn(side, d) {
    const { was, tags: t, ...x } = d; setOut(side + ':' + d.id, { ...x, at: now() }); if (was) setOut(side + ':' + was, { ...x, at: now() });
    act(() => { for (const ref of [d.id, was]) { const r = ref && recs.get('i:' + side + ':' + ref); if (!r || gone(r)) continue; suggestTags(side, r.id, t); for (const s of d.series || []) if (r.v['in:' + s.id] == null) put(r.id, { ['in:' + s.id]: s.pos ?? '' }, true); } });
  }
  const learnSeries = (side, sid, items) => setOut(side + ':s:' + sid, { items, at: now() });
  function clearOut() { const n = out.size; out.clear(); ver++; saveOut(null); return n; }
  const need = (side, age) => all(side).filter(it => /^(hc|tm)/.test(it.ref) && !(now() - ((out.get(side + ':' + it.ref) || {}).at || 0) < age)).map(it => it.ref);
  /* ---------- keeping phones in step. A change travels as [record, field, value, time] ---------- */
  function unsent() { const l = []; for (const r of recs.values()) for (const k in r.t) if (r.t[k] !== r.s[k]) l.push([r.id, k, r.v[k] ?? null, r.t[k]]); return l; }
  const waiting = () => { let n = 0; for (const r of recs.values()) for (const k in r.t) if (r.t[k] !== r.s[k]) { n++; break; } return n; };
  /* the server has these now. Anything changed again in the meantime stays waiting. Gives back the records to save. */
  function sent(l) { const ch = new Set(); for (const [id, k, , t] of l) { const r = recs.get(id); if (r && !(r.s[k] >= t)) { r.s[k] = t; ch.add(r); } } return [...ch]; }
  function take(l) {   // changes from my other phones
    const ch = new Set(); for (const [id, k, v, t] of l) {
      let r = recs.get(id); if (!r) recs.set(id, (r = { id, v: {}, t: {}, s: {} })); const tie = r.t[k] === t && !eq(r.v[k] ?? null, v);
      if (wins(v, t, r, k)) { r.v[k] = v; r.t[k] = t; ver++; } else if (tie) continue; if (!(r.s[k] >= t)) r.s[k] = t; clock = Math.max(clock, t); ch.add(r);
    } return [...ch];
  }
  const resend = () => { for (const r of recs.values()) r.s = {}; return [...recs.values()]; };
  /* a phone whose clock was ahead: pull its times back, or its old changes would beat everyone's new ones */
  function calm(max) { const ch = new Set(); for (const r of recs.values()) for (const k in r.t) if (r.t[k] > max) { r.t[k] = max; delete r.s[k]; ch.add(r); } clock = Math.min(clock, max); return [...ch]; }
  /* ---------- copies ---------- */
  const copy = () => [...recs.values()].map(r => ({ id: r.id, v: Object.fromEntries(Object.entries(r.v).filter(([, x]) => x != null)) })).filter(r => Object.keys(r.v).length);
  /* everything: my library becomes exactly the copy. Not everything: only what the copy has and I do not have now comes back. Goes through act(), so it can be undone and reaches my other phones. */
  function restore(list, everything) {
    const old = openCopy(list); if (everything) { const by = new Map(list.map(r => [r.id, r.v])); for (const s of ['books', 'movies']) for (const it of old.all(s)) if (by.get(it.id).del) by.set(it.id, { ...by.get(it.id), del: 0 }); for (const id of new Set([...recs.keys(), ...by.keys()])) { const v = by.get(id) || {}, f = {}; for (const k of new Set([...Object.keys((recs.get(id) || { v: {} }).v), ...Object.keys(v)])) f[k] = v[k] ?? null; put(id, f); } return; }
    const back = r => put(r.id, r.v), items = new Set();
    for (const s of ['books', 'movies']) { for (const it of old.all(s)) if (!find(s, { ...it, id: it.ref })) items.add(it.id); }
    for (const r of list) { const k = r.id[0], side = r.id.split(':', 2)[1]; if (k === 'i' && items.has(r.id)) back({ id: r.id, v: { ...r.v, del: 0 } }); else if (k === 'p' && items.has(r.v.item) && !r.v.del) back({ id: r.id, v: { ...r.v, del: 0 } }); else if (k === 's' && r.v.on && !(recs.get(r.id) || { v: {} }).v.on) back(r); else if (k === 't' && !r.v.del && !r.v.into && r.v.name && !tagNamed(side, r.v.name) && !(recs.get(r.id) || { v: {} }).v.into) back({ id: r.id, v: { ...r.v, del: 0 } }); }
  }
  return { unsent, waiting, sent, take, resend, calm, copy, restore, recs, out, put, act, merge: list => { for (const r of list) { recs.set(r.id, recs.has(r.id) ? merge(recs.get(r.id), r) : r); clock = Math.max(clock, ...Object.values(r.t), 0); } ver++; }, touch: () => { ver++; }, get ver() { return ver; },
    get, all, find, add, setStatus, addPlay, remove, tick, list, has, plays, edit: (id, f) => put(id, f),
    tag, tags, tagNamed, newTag, tagItem, renameTag, mergeTag, deleteTag, hideTag, tiles, suggestTags,
    follow, makeSeries, unfollow, addTo, removeFrom, change, setOrder: (side, sid, o) => sput(side, sid, { order: o }), resetSeries, series, allSeries, inSeries, nextUp, learn, learnSeries, clearOut, need, rename: (side, sid, name) => sput(side, sid, { name: name.trim().slice(0, 80) }) };
}
/* a copy opened on the side, to count what is in it or to pick things out of it */
export function openCopy(list) { const l = makeLib(); l.merge(list.map(r => ({ id: r.id, v: r.v, t: Object.fromEntries(Object.keys(r.v).map(k => [k, k === 'del' ? 1 : 2])), s: {} }))); return l; }
/* a copy from a file or the server: only well-formed records get in. null when it is not one of ours */
export function readCopy(o) {
  if (!o || o.app !== 'sagapulse' || !Array.isArray(o.recs)) return null; const l = o.recs.filter(r => r && typeof r.id === 'string' && r.id.length <= 300 && ID_OK.test(r.id) && r.v && typeof r.v === 'object' && !Array.isArray(r.v)).map(r => ({ id: r.id, v: Object.fromEntries(Object.entries(r.v).filter(([k]) => FIELD_OK.test(k))) }));
  return l.length || !o.recs.length ? { recs: l, at: +o.at || 0, who: String(o.who || '').slice(0, 40) } : null;
}
