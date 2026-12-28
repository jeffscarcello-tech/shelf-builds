/* One small adapter per outside source. Keys stay here on the server. Answers are cached in D1 (table cache). */
import { TABLES, sha } from './accounts.js';
import { norm, near, strongGenres, suggest, tagOf, joinSeries, isbn10, today } from './rules.js';
const sleep = ms => new Promise(r => setTimeout(r, ms)), DAY = 86400000;
const TTL = { hardcover: 7 * DAY, tmdb: 30 * DAY, openlibrary: 30 * DAY, wikidata: 30 * DAY, wikipedia: 30 * DAY };   // TMDB: never longer than 6 months, by their terms
export class SourceError extends Error { constructor(src, code, msg) { super(msg); this.src = src; this.code = code; } }
const NAMES = { hardcover: 'Hardcover', tmdb: 'TMDB', openlibrary: 'Open Library', wikidata: 'Wikidata', wikipedia: 'Wikipedia' };

export async function ready(env) {
  await env.DB.batch(['CREATE TABLE IF NOT EXISTS appmeta (k TEXT PRIMARY KEY, v TEXT NOT NULL)', 'CREATE TABLE IF NOT EXISTS apppart (ver TEXT NOT NULL, i INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY (ver, i))',
    'CREATE TABLE IF NOT EXISTS cache (k TEXT PRIMARY KEY, src TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL)', 'CREATE TABLE IF NOT EXISTS srcstate (src TEXT PRIMARY KEY, okat INTEGER, errat INTEGER, err TEXT, code TEXT, daily TEXT)',
    'CREATE TABLE IF NOT EXISTS checks (id TEXT PRIMARY KEY, side TEXT NOT NULL, kind TEXT NOT NULL, ver TEXT NOT NULL, verdict TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL)', 'CREATE TABLE IF NOT EXISTS tries (k TEXT PRIMARY KEY, n INTEGER NOT NULL, till INTEGER NOT NULL)', ...TABLES].map(s => env.DB.prepare(s)));
}
const fine = {};   // when a source last said all is well, so twenty movies at once do not write that twenty times
async function note(env, src, err, daily) {
  if (!err && !daily && Date.now() - fine[src] < 10000) return; fine[src] = err ? 0 : Date.now();
  if (err) await env.DB.prepare('INSERT INTO srcstate (src, errat, err, code) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(src) DO UPDATE SET errat = ?2, err = ?3, code = ?4').bind(src, Date.now(), err.message, err.code).run();
  else await env.DB.prepare('INSERT INTO srcstate (src, okat, daily) VALUES (?1, ?2, ?3) ON CONFLICT(src) DO UPDATE SET okat = ?2, daily = COALESCE(?3, daily), errat = NULL, err = NULL, code = NULL').bind(src, Date.now(), daily || null).run();
}
async function cached(env, src, key, get, fresh, ttl = TTL[src]) {
  const k = src + ':' + key, hit = fresh ? null : await env.DB.prepare('SELECT v, at FROM cache WHERE k = ?1').bind(k).first();
  if (hit && Date.now() - hit.at < ttl) return JSON.parse(hit.v);
  try {
    const v = await get();
    await env.DB.prepare('INSERT OR REPLACE INTO cache (k, src, v, at) VALUES (?1, ?2, ?3, ?4)').bind(k, src, JSON.stringify(v), Date.now()).run();
    return v;
  } catch (e) {
    const err = e instanceof SourceError ? e : new SourceError(src, 'down', NAMES[src] + ' could not be reached.');
    await note(env, src, err); throw err;
  }
}
/* one request with a time limit; waits and tries again once or twice when told to slow down */
async function call(env, src, url, opt, wait = 1100) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(25000) });
    if (r.status === 429 && i < 2) { const s = Math.min(20, +(r.headers.get('Retry-After') || 3)); await sleep(s * 1000); continue; }
    if (r.status === 503 && i < 2) { await sleep(wait * 2); continue; }
    if (r.status === 401) throw new SourceError(src, 'key', 'The ' + NAMES[src] + ' key was refused. It may have expired or been copied wrong.');
    if (r.status === 403) throw new SourceError(src, 'key', NAMES[src] + ' said no. The key may be missing a permission.');
    if (r.status === 429) throw new SourceError(src, 'limit', NAMES[src] + ' says we have asked too much for now. Try again later.');
    if (r.status === 404) return { status: 404, body: null, headers: r.headers };
    if (!r.ok) throw new SourceError(src, 'down', NAMES[src] + ' is having trouble (' + r.status + ').');
    return { status: r.status, body: await r.json(), headers: r.headers };
  }
}
const key = (env, name, src) => { const k = (env[name] || '').trim().replace(/^bearer\s+/i, ''); if (!k) throw new SourceError(src, 'nokey', 'The ' + NAMES[src] + ' key has not been added yet.'); return k; };

/* ---------- Hardcover: book series, books, genres, ISBN ---------- */
/* 60 a minute with a burst of 10 allowed: up to 6 go at once, then one a second. Each caller books its own turn, so two at the same time never share one. */
let hcFree = 0;
function hcTurn() { const now = Date.now(); hcFree = Math.max(hcFree, now - 5 * 1050) + 1050; return Math.max(0, hcFree - now - 1050); }
async function hc(env, query, variables) {
  const k = key(env, 'HARDCOVER_KEY', 'hardcover'), wait = hcTurn(); if (wait > 0) await sleep(wait);
  const r = await call(env, 'hardcover', 'https://api.hardcover.app/v1/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + k, 'User-Agent': 'SagaPulse (private family library)' }, body: JSON.stringify({ query, variables }) });
  const d = r.body; if (!d || d.errors || d.error || !d.data) throw new SourceError('hardcover', 'changed', 'Hardcover did not understand the question: ' + String(d && (d.errors && (d.errors[0].message || d.errors[0]) || d.error) || 'empty answer').slice(0, 200));
  const left = /"daily";r=(\d+)/.exec(r.headers.get('RateLimit') || ''); await note(env, 'hardcover', null, left ? left[1] + ' of 5,000 left today' : null);
  return d.data;
}
const docs = (d, k = 'search') => { let r = d[k] && d[k].results; if (typeof r === 'string') r = JSON.parse(r); return ((r && r.hits) || []).map(h => h.document); };
const BOOK = 'id title slug release_date release_year users_count compilation is_partial_book canonical_id literary_type_id image { url }';
const bookOf = b => ({ id: 'hc' + b.id, title: b.title, year: b.release_year || null, date: b.release_date || null, users: b.users_count || 0, cover: (b.image && b.image.url) || null, link: 'https://hardcover.app/books/' + b.slug });
const plainText = (t, max) => { t = String(t || '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/\n\s*\n+/g, '\n').trim(); return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '\u2026' : t; };
/* one book as the app keeps it. Its best-known series comes first; tags are our own words, picked by the table in rules.js */
function detailOf(b) {
  const g = (b.cached_tags && (b.cached_tags.Genre || b.cached_tags.genre)) || [], by = [...new Set((b.contributions || []).filter(c => c.author && c.author.name && (!c.contribution || /^author$/i.test(c.contribution))).map(c => c.author.name))].slice(0, 3).join(', '), seen = new Set();
  const series = (b.book_series || []).filter(s => s.series && !seen.has(s.series.id) && seen.add(s.series.id)).sort((x, y) => (y.id === b.featured_book_series_id) - (x.id === b.featured_book_series_id)).slice(0, 5).map(s => ({ id: 'hc' + s.series.id, name: s.series.name, pos: s.position }));
  return { ...bookOf(b), by, desc: plainText(b.description, 1200), tags: suggest('books', strongGenres(g), b.literary_type_id, b.title), series };
}
/* which search result is the book: by this author, never a box set; the exact title first, then "Title: subtitle", then the most shelved */
export function pickBook(list, q, by) {
  const want = norm(q), rank = b => { const t = norm(b.title); return t === want ? 2 : t.startsWith(want + ' ') ? 1 : 0; };
  return list.filter(b => !b.compilation && !/\b(box(ed)? set|books? set|collection)\b/i.test(b.title) && (!by || (b.author_names || []).some(a => norm(a).includes(norm(by))))).sort((a, b) => rank(b) - rank(a) || (b.users_count || 0) - (a.users_count || 0)).map(b => ({ ...b, rank: rank(b) }))[0] || null;
}
export const hardcover = {
  findSeries: (env, q, fresh) => cached(env, 'hardcover', 'fs4:' + norm(q), async () => docs(await hc(env, 'query($q:String!){search(query:$q,query_type:"Series",per_page:10,page:1){results}}', { q })).map(s => ({ id: +s.id, name: s.name, by: s.author_name || (s.author && s.author.name) || '', main: s.primary_books_count || 0, all: s.books_count || 0, readers: s.readers_count || 0 })).filter(s => s.main || s.all).sort((a, b) => b.readers - a.readers), fresh),
  series: (env, id, fresh) => cached(env, 'hardcover', 's4:' + id, async () => {
    const d = await hc(env, 'query($id:Int!){book_series(where:{series_id:{_eq:$id},book:{canonical_id:{_is_null:true}}},order_by:[{position:asc_nulls_last},{book:{users_count:desc}}],limit:900){position compilation book{' + BOOK + '}}}', { id: +id });
    /* left out: box sets, parts of a book, and unnumbered entries hardly anyone has shelved (mostly foreign copies and mistakes) */
    const out = d.book_series.filter(r => r.book && !r.compilation && !r.book.compilation && !r.book.is_partial_book && r.book.title).map(r => ({ ...bookOf(r.book), pos: r.position })).filter(b => b.pos != null || b.users >= 5);
    /* a hole in the numbers usually means a real book was mislabelled there: ask again for just those numbers without the label rules, and only take a well-shelved one */
    const have = new Set(out.map(b => b.pos)), whole = [...have].filter(p => p >= 1 && Number.isInteger(p)), holes = Array.from({ length: Math.min(200, Math.max(0, ...whole)) }, (_, i) => i + 1).filter(p => !have.has(p));
    if (holes.length && holes.length <= 10) {
      const most = whole.map(p => Math.max(...out.filter(b => b.pos === p).map(b => b.users))).sort((a, b) => a - b), usual = most[Math.floor(most.length / 2)] || 0;
      const h = await hc(env, 'query($id:Int!){book_series(where:{series_id:{_eq:$id},position:{_in:[' + holes.join(',') + ']}},order_by:{book:{users_count:desc}},limit:100){position book{' + BOOK + '}}}', { id: +id });
      for (const p of holes) { const r = h.book_series.find(x => x.position === p && x.book && x.book.title); if (r && r.book.users_count >= Math.max(5, usual * 0.25)) out.push({ ...bookOf(r.book), pos: p }); }
    }
    return out;
  }, fresh),
  book: (env, q, by, fresh) => cached(env, 'hardcover', 'b4:' + norm(q) + '|' + norm(by), async () => {
    const look = async t => docs(await hc(env, 'query($q:String!){search(query:$q,query_type:"Book",per_page:25,page:1){results}}', { q: t }));
    let all = await look(q), pick = pickBook(all, q, by); if (by && !(pick && pick.rank === 2)) { all = [...all, ...(await look(q + ' ' + by))]; pick = pickBook(all, q, by); }
    if (!pick) return null;
    const d = await hc(env, 'query($id:Int!){books(where:{id:{_eq:$id}},limit:1){' + BOOK + ' cached_tags}}', { id: +pick.id }), b = d.books[0]; if (!b) return null;
    const g = (b.cached_tags && (b.cached_tags.Genre || b.cached_tags.genre)) || [];
    return { ...bookOf(b), fiction: b.literary_type_id || null, words: strongGenres(g), allWords: g.slice(0, 40).map(x => x.tag + ' ' + (x.count || '')) };
  }, fresh),
  isbn: (env, code, fresh) => cached(env, 'hardcover', 'i3:' + code, async () => {
    const f = code.length === 10 ? 'isbn_10' : 'isbn_13', d = await hc(env, 'query($c:String!){editions(where:{' + f + ':{_eq:$c}},limit:5){id book{' + BOOK + ' book_series{position series{id name}}}}}', { c: code });
    const b = d.editions.map(e => e.book).filter(Boolean).sort((a, b) => (b.users_count || 0) - (a.users_count || 0))[0]; if (!b) return null;
    return { ...bookOf(b), id: 'hc' + (b.canonical_id || b.id), series: (b.book_series || []).filter(s => s.series).map(s => ({ id: s.series.id, name: s.series.name, pos: s.position })) };
  }, fresh),
  /* everything the app shows about some books, in one question. A duplicate entry is answered with the real book, and says so in "was". */
  details: async (env, ids, fresh) => {
    const want = [...new Set(ids.map(i => +String(i).replace(/^hc/, '')).filter(i => i > 0))].slice(0, 40), got = new Map(); if (!want.length) return [];
    if (!fresh) for (const r of (await env.DB.prepare('SELECT k, v, at FROM cache WHERE k IN (' + want.map((_, i) => '?' + (i + 1)).join(',') + ')').bind(...want.map(i => 'hardcover:d1:' + i)).all()).results) if (Date.now() - r.at < TTL.hardcover) got.set(+r.k.slice(13), JSON.parse(r.v));
    const ask = async l => (await hc(env, 'query($ids:[Int!]!){books(where:{id:{_in:$ids}},limit:40){' + BOOK + ' description cached_tags featured_book_series_id contributions{contribution author{name}} book_series{id position series{id name}}}}', { ids: l })).books;
    const left = want.filter(i => !got.has(i));
    if (left.length) try {
      const first = await ask(left), moved = first.filter(b => b.canonical_id), real = moved.length ? await ask([...new Set(moved.map(b => b.canonical_id))]) : [], put = [];
      for (const i of left) { let b = first.find(x => x.id === i); if (b && b.canonical_id) b = real.find(x => x.id === b.canonical_id) || b; if (!b || !b.title) continue; const d = detailOf(b); if (b.id !== i) d.was = 'hc' + i; got.set(i, d); put.push(env.DB.prepare('INSERT OR REPLACE INTO cache (k, src, v, at) VALUES (?1, ?2, ?3, ?4)').bind('hardcover:d1:' + i, 'hardcover', JSON.stringify(d), Date.now())); }
      if (put.length) await env.DB.batch(put);
    } catch (e) { const err = e instanceof SourceError ? e : new SourceError('hardcover', 'down', 'Hardcover could not be reached.'); await note(env, 'hardcover', err); throw err; }
    return want.map(i => got.get(i)).filter(Boolean);
  },
  /* which books are these? list: [{ c: 13-digit number, t: title, a: author }]. Gives back { id, title, by, year } or null for each, in the same order.
     All at once by number, then by exact title. hard: also a search for each one, so only a few at a time. A book whose author does not fit is never taken. */
  match: async (env, list, hard) => cached(env, 'hardcover', 'm1:' + (hard ? 'h' : '') + await sha(JSON.stringify(list)), async () => {
    const F = 'id title canonical_id users_count compilation release_year contributions{contribution author{name}}', last = s => norm(String(s || '').split(',')[0]).split(' ').pop(), short = t => t.split(/[:(]/)[0].trim(), out = list.map(() => null);
    const who = b => (b.contributions || []).filter(c => c.author && c.author.name), fits = (names, a) => !a || names.some(n => last(n) === last(a)), give = b => ({ id: 'hc' + (b.canonical_id || b.id), title: b.title, year: b.release_year || null, by: [...new Set(who(b).filter(c => !c.contribution || /^author$/i.test(c.contribution)).map(c => c.author.name))].slice(0, 3).join(', ') }), names = b => who(b).map(c => c.author.name);
    const nums = [...new Set(list.map(x => x.c).filter(Boolean))];
    if (!hard && nums.length) {
      const eds = (await hc(env, 'query($a:[String!]!,$b:[String!]!){editions(where:{_or:[{isbn_13:{_in:$a}},{isbn_10:{_in:$b}}]},limit:300){isbn_13 isbn_10 book{' + F + '}}}', { a: nums, b: nums.map(isbn10).filter(Boolean) })).editions.filter(e => e.book && e.book.title).sort((x, y) => (y.book.users_count || 0) - (x.book.users_count || 0));
      list.forEach((x, i) => { const e = x.c && eds.find(e => (e.isbn_13 === x.c || (e.isbn_10 && e.isbn_10 === isbn10(x.c))) && (fits(names(e.book), x.a) || norm(short(e.book.title)) === norm(short(x.t)))); if (e) out[i] = give(e.book); });
    }
    const left = list.map((x, i) => i).filter(i => !out[i]);
    if (!hard && left.length) {
      const t = [...new Set(left.flatMap(i => [list[i].t, short(list[i].t)]).flatMap(s => [s, s.replace(/'/g, '\u2019'), s.replace(/\u2019/g, "'")]).filter(Boolean))], b = (await hc(env, 'query($t:[String!]!){books(where:{title:{_in:$t},compilation:{_eq:false}},order_by:{users_count:desc},limit:300){' + F + '}}', { t })).books;
      for (const i of left) { const x = list[i], h = x.a && (b.find(k => norm(k.title) === norm(x.t) && fits(names(k), x.a)) || b.find(k => norm(k.title) === norm(short(x.t)) && fits(names(k), x.a))); if (h) out[i] = give(h); }
    }
    if (hard) for (const i of left) { const x = list[i], d = docs(await hc(env, 'query($q:String!){search(query:$q,query_type:"Book",per_page:25,page:1){results}}', { q: short(x.t) + ' ' + x.a })).filter(b => b.title && fits(b.author_names || [], x.a)), h = pickBook(d, x.t) || {}, s = h.rank ? h : pickBook(d, short(x.t)); if (s && s.rank) out[i] = { id: 'hc' + s.id, title: s.title, year: s.release_year || null, by: (s.author_names || [])[0] || x.a }; }
    return out;
  }),
  /* every barcode number a book is sold under, so a scan in a shop works with no signal */
  isbns: async (env, ids) => cached(env, 'hardcover', 'n1:' + await sha(ids.join()), async () => Object.fromEntries((await hc(env, 'query($ids:[Int!]!){books(where:{id:{_in:$ids}},limit:40){id editions(where:{isbn_13:{_is_null:false}},order_by:{users_count:desc},limit:80){isbn_13}}}', { ids: ids.map(i => +i.replace(/^hc/, '')) })).books.map(b => ['hc' + b.id, [...new Set(b.editions.map(e => e.isbn_13).filter(c => /^97[89]\d{10}$/.test(c)))]]))),
  /* a title, author or series typed in the search box: the books that match, best first, each once */
  look: async (env, q, fresh) => {
    const ids = await cached(env, 'hardcover', 'q1:' + norm(q), async () => docs(await hc(env, 'query($q:String!){search(query:$q,query_type:"Book",per_page:25,page:1){results}}', { q })).filter(b => !b.compilation && b.title).map(b => 'hc' + b.id), fresh);
    const seen = new Set(), list = []; for (const b of await hardcover.details(env, ids)) { const k = norm(b.title) + '|' + norm(b.by); if (!seen.has(b.id) && !seen.has(k) && !/\b(box(ed)? set|books? set)\b/i.test(b.title)) { seen.add(b.id); seen.add(k); list.push(b); } }
    const top = Math.max(0, ...list.map(b => b.users)), known = list.filter(b => b.users >= Math.min(5, top / 100)); return (known.length >= 3 ? known : list).slice(0, 15);   // hardly-shelved copies only when there is little else
  }
};

/* the list under the search box while typing: books, series and authors in one question, with only what the list shows */
hardcover.hint = (env, q) => cached(env, 'hardcover', 'h1:' + norm(q), async () => {
  const S = (k, type, n) => k + ':search(query:$q,query_type:"' + type + '",per_page:' + n + ',page:1){results}', ask = parts => hc(env, 'query($q:String!){' + parts.join(' ') + '}', { q }); let d;
  try { d = await ask([S('search', 'Book', 15), S('ser', 'Series', 5), S('who', 'Author', 5)]); } catch (e) { if (!(e instanceof SourceError) || e.code !== 'changed') throw e; d = await ask([S('search', 'Book', 15)]); }
  const seen = new Set(), all = docs(d).filter(b => b.title && !b.compilation && !/\b(box(ed)? set|books? set)\b/i.test(b.title)), most = Math.max(0, ...all.map(b => b.users_count || 0)), known = all.filter(b => (b.users_count || 0) >= Math.min(5, most / 100));
  const books = (known.length >= 3 ? known : all).map(b => ({ id: 'hc' + b.id, title: b.title, by: (b.author_names || [])[0] || '', year: b.release_year || null, cover: (b.image && b.image.url) || null })).filter(b => { const k = norm(b.title) + '|' + norm(b.by); return !seen.has(k) && seen.add(k); }).slice(0, 8);
  const top = docs(d, 'ser').filter(s => s.name && (s.primary_books_count || s.books_count) && near(q, s.name)).sort((a, b) => (b.readers_count || 0) - (a.readers_count || 0)), read = top.length ? top[0].readers_count || 0 : 0, names = new Set();
  const authors = docs(d, 'who').filter(a => a.name && a.books_count > 0 && near(q, a.name)).sort((a, b) => b.books_count - a.books_count).map(a => a.name).filter(n => !names.has(norm(n)) && names.add(norm(n))).slice(0, 2);
  return { books, series: top.filter(s => (s.readers_count || 0) >= read / 200).slice(0, 2).map(s => ({ id: 'hc' + s.id, name: s.name, by: s.author_name || (s.author && s.author.name) || '' })), authors };
}, false, 3 * DAY);
/* books like this one: Hardcover's own list first. When that is short, the books that most often share a small public list with it */
hardcover.similar = async (env, id) => {
  const n = +String(id).replace(/^hc/, ''); if (!(n > 0)) return []; const [me] = await hardcover.details(env, ['hc' + n]); if (!me) return []; const num = +me.id.slice(2);
  const ids = await cached(env, 'hardcover', 'sim1:' + num, async () => {
    const own = async () => { const b = (await hc(env, 'query($id:Int!){books(where:{id:{_eq:$id}},limit:1){cached_similar_book_ids}}', { id: num })).books[0], l = b && b.cached_similar_book_ids; return (Array.isArray(l) ? l : []).map(x => +(x && typeof x === 'object' ? x.id || x.book_id : x)).filter(x => x > 0 && x !== num).slice(0, 24); };
    const shared = async () => {
      const l = (await hc(env, 'query($id:Int!){list_books(where:{book_id:{_eq:$id},list:{public:{_eq:true},books_count:{_gte:3,_lte:120}}},limit:60){list_id}}', { id: num })).list_books.map(x => x.list_id); if (!l.length) return [];
      const m = new Map(), seen = new Set(); for (const x of (await hc(env, 'query($l:[Int!]!){list_books(where:{list_id:{_in:$l}},limit:5000){list_id book_id}}', { l: [...new Set(l)] })).list_books) { const k = x.list_id + '|' + x.book_id; if (x.book_id !== num && !seen.has(k)) { seen.add(k); m.set(x.book_id, (m.get(x.book_id) || 0) + 1); } }
      return [...m].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([b]) => b);
    };
    const soft = async f => { try { return await f(); } catch (e) { if (e instanceof SourceError && e.code === 'changed') return []; throw e; } };   // a question they no longer know is no reason to show nothing
    const a = await soft(own); return a.length >= 6 ? a : [...new Set([...a, ...(await soft(shared))])];
  });
  let l = unlike(me, await hardcover.details(env, ids.map(i => 'hc' + i)));
  if (l.length < 4 && me.by) { const w = me.by.split(',')[0], more = (await hardcover.look(env, w)).filter(b => norm(b.by).includes(norm(w))); l = unlike(me, [...l, ...more]); }   // hardly known: at least the same author's other books
  return l.slice(0, 12);
};
/* never the title itself, another copy of it, or the rest of its series, which the page already offers. Each only once */
function unlike(me, list) { const seen = new Set([norm(me.title)]), ser = new Set((me.series || []).map(s => s.id)); return list.filter(b => b.id !== me.id && !(b.series || []).some(s => ser.has(s.id)) && !/\b(box(ed)? set|books? set)\b/i.test(b.title) && !seen.has(norm(b.title)) && seen.add(norm(b.title))); }

/* ---------- TMDB: movie series, movies, genres and keywords ---------- */
async function tm(env, path, q) {
  const k = key(env, 'TMDB_KEY', 'tmdb'), u = new URL('https://api.themoviedb.org/3' + path), v4 = k.length > 60; for (const [a, b] of Object.entries(q || {})) if (b != null) u.searchParams.set(a, b); if (!v4) u.searchParams.set('api_key', k);
  const r = await call(env, 'tmdb', u, { headers: { accept: 'application/json', ...(v4 ? { Authorization: 'Bearer ' + k } : {}) } }, 500);
  await note(env, 'tmdb'); return r.body;
}
/* a few at a time, in order. One failure stops nothing: what worked is given back with it */
async function several(list, fn, most = 6) { const got = Array(list.length).fill(null); let i = 0, bad = null; await Promise.all(Array.from({ length: Math.min(most, list.length) }, async () => { while (i < list.length && !bad) { const k = i++; try { got[k] = await fn(list[k]); } catch (e) { bad = bad || e; } } })); return { got, bad }; }
/* tags TMDB has a genre for: there its genre decides, not a loose keyword */
const GENRES = new Set(['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'Historical', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War', 'Western']);
const movieOf = m => ({ id: 'tm' + m.id, title: m.title, date: m.release_date || null, year: m.release_date ? +m.release_date.slice(0, 4) : null, cover: m.poster_path ? 'https://image.tmdb.org/t/p/w342' + m.poster_path : null, link: 'https://www.themoviedb.org/movie/' + m.id });
/* Canada's age rating, or the American one, which says so in "land" */
function certOf(m) {
  const at = c => (((m.release_dates || {}).results || []).find(r => r.iso_3166_1 === c) || {}).release_dates || [], pick = (c, l) => l.find(x => at(c).some(d => (d.certification || '').trim() === x)) || null;
  const ca = pick('CA', ['G', 'PG', '14A', '18A', 'R', 'A', '13+', '16+', '18+']), us = ca ? null : pick('US', ['G', 'PG', 'PG-13', 'R', 'NC-17']); return ca || us ? { cert: ca || us, land: ca ? 'CA' : 'US' } : {};
}
const wordsOf = m => [...(m.genres || []).map(g => g.name), ...(((m.keywords || {}).keywords) || []).map(g => g.name).filter(w => !GENRES.has(tagOf(w)))], seriesName = n => String(n || '').replace(/ collection$/i, '');
/* one movie as the app keeps it, in the same shape as a book */
const filmOf = m => ({ ...movieOf(m), by: [...new Set((((m.credits || {}).crew) || []).filter(c => c.job === 'Director').map(c => c.name))].slice(0, 2).join(', '), mins: m.runtime || null, ...certOf(m), desc: plainText(m.overview, 1200), tags: suggest('movies', wordsOf(m), null, m.title), series: m.belongs_to_collection ? [{ id: 'tm' + m.belongs_to_collection.id, name: seriesName(m.belongs_to_collection.name), pos: null }] : [] });
export const tmdb = {
  findSeries: (env, q, fresh) => cached(env, 'tmdb', 'fs1:' + norm(q), async () => ((await tm(env, '/search/collection', { query: q })).results || []).slice(0, 10).map(c => ({ id: c.id, name: c.name, by: '' })), fresh),
  coll: (env, id, fresh) => cached(env, 'tmdb', 's3:' + id, async () => { const c = (await tm(env, '/collection/' + +id)) || {}; return { name: c.name || '', parts: (c.parts || []).map(movieOf) }; }, fresh, 7 * DAY),
  series: async (env, id, fresh) => (await tmdb.coll(env, id, fresh)).parts,
  movie: (env, q, year, fresh) => cached(env, 'tmdb', 'm2:' + norm(q) + '|' + (year || ''), async () => {
    const all = (await tm(env, '/search/movie', { query: q, primary_release_year: year })).results || [], pick = all.find(m => norm(m.title) === norm(q)) || all[0]; if (!pick) return null;
    const m = await tm(env, '/movie/' + pick.id, { append_to_response: 'keywords' });
    return { ...movieOf(m), series: m.belongs_to_collection ? { id: m.belongs_to_collection.id, name: m.belongs_to_collection.name } : null, words: wordsOf(m) };
  }, fresh),
  one: (env, id, fresh) => cached(env, 'tmdb', 'o3:' + id, async () => { const m = await tm(env, '/movie/' + String(id).replace(/^tm/, '')); return m && m.title ? { ...movieOf(m), mins: m.runtime || null } : null; }, fresh),
  /* the series list with Wikidata's help. A movie only Wikidata lists goes in when it carries the series name and is full length (or not out yet); spin-offs and short specials are only offered. If Wikidata is down, TMDB's own list is used as it is. */
  full: async (env, id, fresh) => {
    const { name, parts: items } = await tmdb.coll(env, id, fresh), want = norm(name.replace(/ collection$/i, '')); let j = { add: [], drop: [], from: null };
    if (items.length > 1) try { j = joinSeries(items, await wikidata.around(env, id, items.map(m => m.id), fresh)); } catch (e) { if (!(e instanceof SourceError)) throw e; j.trouble = e.message; }
    const added = [], offer = []; for (const i of j.add) { const m = await tmdb.one(env, i, fresh); if (m) ((want && (' ' + norm(m.title) + ' ').includes(' ' + want + ' ') && (m.mins >= 60 || !m.mins)) ? added : offer).push(m); }
    return { items: [...items.filter(m => !j.drop.includes(m.id)), ...added], alone: items, offer, added: added.map(m => m.id), dropped: items.filter(m => j.drop.includes(m.id)), from: j.from, trouble: j.trouble };
  },
  /* everything the app shows about some movies: one question each, 6 at a time */
  details: async (env, ids, fresh) => {
    const want = [...new Set(ids.map(i => +String(i).replace(/^tm/, '')).filter(i => i > 0))].slice(0, 20), got = new Map(); if (!want.length) return [];
    if (!fresh) for (const r of (await env.DB.prepare('SELECT k, v, at FROM cache WHERE k IN (' + want.map((_, i) => '?' + (i + 1)).join(',') + ')').bind(...want.map(i => 'tmdb:d1:' + i)).all()).results) if (Date.now() - r.at < 14 * DAY) got.set(+r.k.slice(8), JSON.parse(r.v));
    const left = want.filter(i => !got.has(i)), { got: l, bad } = await several(left, i => tm(env, '/movie/' + i, { append_to_response: 'credits,keywords,release_dates' })), put = [];
    l.forEach((m, k) => { if (!m || !m.title) return; const d = filmOf(m); got.set(left[k], d); put.push(env.DB.prepare('INSERT OR REPLACE INTO cache (k, src, v, at) VALUES (?1, ?2, ?3, ?4)').bind('tmdb:d1:' + left[k], 'tmdb', JSON.stringify(d), Date.now())); });
    if (put.length) await env.DB.batch(put); if (bad) { const err = bad instanceof SourceError ? bad : new SourceError('tmdb', 'down', 'TMDB could not be reached.'); await note(env, 'tmdb', err); throw err; }
    return want.map(i => got.get(i)).filter(Boolean);
  },
  /* a title typed in the search box, with or without its year. Hardly known movies only when there is little else */
  look: async (env, q, fresh) => {
    const ids = await cached(env, 'tmdb', 'q1:' + norm(q), async () => {
      const y = /^(.*[^\s,(])[\s,(]+((?:19|20)\d\d)\)?$/.exec(q), ask = async p => ((await tm(env, '/search/movie', { include_adult: 'false', ...p })) || {}).results || [], [a, b] = await Promise.all([ask({ query: q }), y ? ask({ query: y[1], primary_release_year: y[2] }) : []]);
      const same = m => norm(m.title) === norm(q), seen = new Set(), l = (a.some(same) ? [...a, ...b] : [...b, ...a]).filter(m => m.title && !seen.has(m.id) && seen.add(m.id)), known = l.filter(m => same(m) || m.vote_count >= 10 || (m.poster_path && !(m.release_date && m.release_date <= today())));
      return (known.length >= 3 ? known : l).slice(0, 12).map(m => m.id);
    }, fresh, 3 * DAY);
    return tmdb.details(env, ids);
  },
  /* which movies are these? list: [{ t: title, y: year }]. The title must be the same and the year at most one off. With no year, only a title that no other movie has */
  match: async (env, list) => {
    const { got, bad } = await several(list, x => cached(env, 'tmdb', 'mt1:' + norm(x.t) + '|' + (x.y || ''), async () => {
      const ask = async p => (((await tm(env, '/search/movie', { query: x.t, include_adult: 'false', ...p })) || {}).results || []).filter(m => norm(m.title) === norm(x.t) || norm(m.original_title) === norm(x.t)), yr = m => +(m.release_date || '').slice(0, 4);
      let m = null; if (x.y) m = (await ask({ primary_release_year: x.y }))[0] || (await ask({})).find(k => yr(k) && Math.abs(yr(k) - x.y) <= 1) || null; else { const l = await ask({}); m = l.length === 1 ? l[0] : null; }
      return m ? { id: 'tm' + m.id, title: m.title, by: '', year: yr(m) || null } : null;
    })); if (bad) throw bad; return got;
  },
  /* where to stream, rent or buy it in Canada (JustWatch's list, which must be named wherever it shows). It changes often, so it is asked again after a day */
  watch: (env, id, fresh) => cached(env, 'tmdb', 'w1:' + +id, async () => {
    const c = ((((await tm(env, '/movie/' + +id + '/watch/providers')) || {}).results) || {}).CA || {}, names = l => { const n = [...new Set((l || []).sort((a, b) => (a.display_priority || 0) - (b.display_priority || 0)).map(p => p.provider_name))]; return n.filter(x => { const m = /^(.*?) (?:\w+ )?with ads$/i.exec(x); return !(m && n.includes(m[1])); }); };
    return { link: /^https:\/\/www\.themoviedb\.org\//.test(c.link || '') ? c.link : null, stream: names(c.flatrate), free: names([...(c.free || []), ...(c.ads || [])]), rent: names(c.rent), buy: names(c.buy) };
  }, fresh, DAY),
  /* movies named after the series that its list leaves out. Only ever offered, never added by themselves. */
  near: (env, name, parts, fresh) => cached(env, 'tmdb', 'n2:' + norm(name), async () => {
    const want = norm(name.replace(/ collection$/i, '')), all = []; for (const page of [1, 2]) { const r = await tm(env, '/search/movie', { query: want, page }); all.push(...(r.results || [])); if (page >= (r.total_pages || 1)) break; }
    return all.filter(m => (' ' + norm(m.title) + ' ').includes(' ' + want + ' ') && (m.vote_count >= 100 || !m.release_date)).map(movieOf);
  }, fresh).then(l => l.filter(m => !parts.some(p => p.id === m.id)))
};

tmdb.hint = (env, q) => cached(env, 'tmdb', 'h1:' + norm(q), async () => {
  const [m, c] = await Promise.all([tm(env, '/search/movie', { query: q, include_adult: 'false' }), tm(env, '/search/collection', { query: q })]), all = ((m && m.results) || []).filter(x => x.title), known = all.filter(x => norm(x.title) === norm(q) || x.vote_count >= 10);
  return { books: (known.length >= 3 ? known : all).slice(0, 8).map(x => { const { id, title, year, cover } = movieOf(x); return { id, title, by: '', year, cover }; }), series: ((c && c.results) || []).filter(x => near(q, x.name)).slice(0, 2).map(x => ({ id: 'tm' + x.id, name: seriesName(x.name), by: '' })), authors: [] };
}, false, 3 * DAY);
/* movies like this one: what TMDB recommends with it, then what it calls similar. Hardly known ones are left out */
tmdb.similar = async (env, id) => {
  const n = +String(id).replace(/^tm/, ''); if (!(n > 0)) return []; const [me] = await tmdb.details(env, ['tm' + n]); if (!me) return [];
  const ids = await cached(env, 'tmdb', 'sim1:' + n, async () => { const get = async p => (((await tm(env, '/movie/' + n + p)) || {}).results || []).filter(m => m.title && m.vote_count >= 50).map(m => m.id), a = await get('/recommendations'); return [...new Set(a.length >= 12 ? a : [...a, ...(await get('/similar'))])].filter(i => i !== n).slice(0, 18); }, false, 14 * DAY);
  return unlike(me, await tmdb.details(env, ids)).slice(0, 12);
};

/* ---------- Wikidata: a second opinion on which movies are in a series (public domain, no key). Movies are matched by TMDB number, never by title. ---------- */
export const wikidata = {
  around: (env, key, ids, fresh) => cached(env, 'wikidata', 'w1:' + key, async () => {
    const nums = ids.map(i => String(i).replace(/\D/g, '')).filter(Boolean).slice(0, 60);
    /* left out: shorts, documentaries and TV specials */
    const q = 'SELECT DISTINCT ?x ?s ?name ?t WHERE { VALUES ?x { ' + nums.map(n => '"' + n + '"').join(' ') + ' } ?a wdt:P4947 ?x . OPTIONAL { ?a wdt:P179 ?s . ?f wdt:P179 ?s ; wdt:P4947 ?t . FILTER NOT EXISTS { VALUES ?no { wd:Q24862 wd:Q93204 wd:Q1261214 wd:Q17517379 } ?f wdt:P31 ?no } OPTIONAL { ?s rdfs:label ?name FILTER(LANG(?name) = "en") } } }';
    const r = await call(env, 'wikidata', 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: { accept: 'application/sparql-results+json', 'User-Agent': 'SagaPulse/0.3 (private family library)' } });
    await note(env, 'wikidata'); const known = new Set(), lists = new Map();
    for (const b of ((r.body && r.body.results) || {}).bindings || []) { known.add('tm' + b.x.value); if (!b.s || !b.t) continue; const k = b.s.value; if (!lists.has(k)) lists.set(k, { name: b.name ? b.name.value : k, ids: new Set() }); lists.get(k).ids.add('tm' + b.t.value); }
    return { known: [...known], lists: [...lists.values()].map(l => ({ name: l.name, ids: [...l.ids] })) };
  }, fresh)
};

/* ---------- Wikipedia: only for spelling. Its title search forgives slips, so "jurasic prak" gives "Jurassic Park", which is then looked up in the real source. No key ---------- */
export const wikipedia = {
  titles: (env, q) => cached(env, 'wikipedia', 't1:' + norm(q), async () => {
    const r = await call(env, 'wikipedia', 'https://en.wikipedia.org/w/api.php?action=opensearch&profile=fuzzy&limit=10&format=json&search=' + encodeURIComponent(q), { headers: { accept: 'application/json', 'User-Agent': 'SagaPulse/1.5 (private family library)' } }); await note(env, 'wikipedia');
    const seen = new Set([norm(q)]); return ((r.body && r.body[1]) || []).map(t => String(t).split('/')[0].replace(/\s*\([^)]*\)\s*$/, '').trim()).filter(t => t && near(q, t) && !seen.has(norm(t)) && seen.add(norm(t))).slice(0, 3);
  }),
  /* a spelling is a nice extra: when it is slow or down, the search goes on without it */
  soft: (env, q) => Promise.race([wikipedia.titles(env, q).catch(e => { if (!(e instanceof SourceError)) throw e; return []; }), sleep(4000).then(() => [])])
};

/* ---------- Open Library: backup for titles, ISBN and subjects ---------- */
let olLast = 0;
async function ol(env, path) {
  const gap = 400 - (Date.now() - olLast); if (gap > 0) await sleep(gap); olLast = Date.now();
  const r = await call(env, 'openlibrary', 'https://openlibrary.org' + path, { headers: { accept: 'application/json', 'User-Agent': 'SagaPulse' + (env.CONTACT_EMAIL ? ' (' + env.CONTACT_EMAIL.trim() + ')' : '') } });
  await note(env, 'openlibrary'); return r.body;
}
const olOf = d => ({ id: d.key, title: d.title, by: (d.author_name || [])[0] || '', year: d.first_publish_year || null, cover: d.cover_i ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-M.jpg' : null, link: 'https://openlibrary.org' + d.key, words: (d.subject || []).slice(0, 60) });
/* the same shape as a Hardcover book, but Open Library knows no series */
const olBook = d => { const { words, id, ...b } = olOf(d); return { ...b, id: 'ol' + id.split('/').pop(), date: null, desc: '', tags: suggest('books', words, null, b.title), series: [] }; };
const OLF = '&fields=key,title,author_name,first_publish_year,cover_i,subject&limit=3';
export const openlibrary = {
  look: (env, q, fresh) => cached(env, 'openlibrary', 'q1:' + norm(q), async () => { const d = await ol(env, '/search.json?q=' + encodeURIComponent(q) + OLF.replace('limit=3', 'limit=12')); return ((d && d.docs) || []).filter(x => x.key && x.title).map(olBook); }, fresh),
  code: (env, code, fresh) => cached(env, 'openlibrary', 'c1:' + code, async () => { const d = await ol(env, '/search.json?isbn=' + encodeURIComponent(code) + OLF); return d && d.docs && d.docs[0] ? olBook(d.docs[0]) : null; }, fresh),
  isbn: (env, code, fresh) => cached(env, 'openlibrary', 'i1:' + code, async () => { const d = await ol(env, '/search.json?isbn=' + encodeURIComponent(code) + OLF); return d && d.docs && d.docs[0] ? olOf(d.docs[0]) : null; }, fresh),
  book: (env, q, by, fresh) => cached(env, 'openlibrary', 'b1:' + norm(q) + '|' + norm(by), async () => { const d = await ol(env, '/search.json?title=' + encodeURIComponent(q) + (by ? '&author=' + encodeURIComponent(by) : '') + OLF); return d && d.docs && d.docs[0] ? olOf(d.docs[0]) : null; }, fresh)
};
