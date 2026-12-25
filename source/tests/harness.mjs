// Runs the REAL Worker files against node:sqlite standing in for D1, with made-up answers from the outside sources.
import { DatabaseSync } from 'node:sqlite'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import loader from '../workers/loader.js'; import updater from '../workers/updater.js';
export { loader, updater };
export function makeD1() {
  const db = new DatabaseSync(':memory:');
  /* D1 binds ?1, ?2 by number and accepts them more than once; node:sqlite does the same when given named-by-number parameters */
  const stmt = (sql, args = []) => { const go = m => { const s = db.prepare(sql), n = Object.fromEntries(args.map((v, i) => ['?' + (i + 1), v])); return args.length ? s[m](n) : s[m](); }; const n = Math.max(0, ...[...sql.matchAll(/\?(\d+)/g)].map(m => +m[1])), many = () => { if (n !== args.length) throw new Error(`D1 would refuse this: ${args.length} values for ${n} places in ${sql}`); }; return { bind: (...a) => stmt(sql, a), first: async () => (many(), go('get') ?? null), all: async () => (many(), { results: go('all') }), run: async () => { many(); go('run'); return { success: true }; }, _all: () => (many(), { results: go('all') }) }; };
  return { prepare: s => stmt(s), batch: async l => { db.exec('BEGIN'); try { const r = l.map(s => s._all()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }, _db: db };
}
const J = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers });
const T = (id, title, o) => ({ id, title, slug: 's' + id, release_date: '2001-01-01', release_year: 2001, users_count: 500, compilation: false, is_partial_book: false, canonical_id: null, literary_type_id: 1, image: null, ...o });
const HP = ["Philosopher's Stone", 'Chamber of Secrets', 'Prisoner of Azkaban', 'Goblet of Fire', 'Order of the Phoenix', 'Half-Blood Prince', 'Deathly Hallows'].map((t, i) => ({ position: i + 1, compilation: false, book: T(100 + i, 'Harry Potter and the ' + t, { release_date: 1997 + i + '-06-26' }) }));
export const LONG = 'An Extraordinarily Long Title '.repeat(5) + 'Pneumonoultramicroscopicsilicovolcanoconiosis'.repeat(2);
const by = name => [{ contribution: null, author: { name } }, { contribution: 'Illustrator', author: { name: 'Some Artist' } }], ser = (id, name, position) => ({ id: id * 10 + position, position, series: { id, name } }), genre = l => ({ Genre: l.map(tag => ({ tag, count: 90 })) });
/* details by number. 301 is an old copy that now points at 300 */
function bookBy(id) {
  const hp = world.hp.find(r => r.book.id === id); if (hp) return { ...hp.book, description: 'A boy finds out he is a <b>wizard</b>.<br>Then school starts.', cached_tags: genre(['Fantasy', 'Middle Grade', 'Magic']), contributions: by('J.K. Rowling'), book_series: hp.position ? [ser(8, 'Other list', hp.position), ser(7, 'Harry Potter', hp.position)] : [], featured_book_series_id: 70 + (hp.position || 0), image: { url: 'https://assets.hardcover.app/edition/' + id + '/x.jpg' } };
  if (id === 300) return { ...T(300, 'Dune'), description: 'Sand. '.repeat(80), cached_tags: genre(['Science Fiction', 'Classics', 'Desert']), contributions: by('Frank Herbert'), book_series: [ser(55, 'Dune', 1)], featured_book_series_id: 551 };
  if (id === 301) return { ...T(301, 'Dune (old copy)'), canonical_id: 300, cached_tags: {}, contributions: [], book_series: [] };
  if (id === 400) return { ...T(400, LONG), cached_tags: genre(['Fantasy', 'Mystery', 'Thriller', 'Romance', 'Horror', 'Historical', 'Adventure', 'Western', 'War', 'Sports', 'Crime', 'Humor']), contributions: by('Bartholomew Featherstonehaugh-Cholmondeley the Third'), book_series: [ser(9, LONG, 1)], featured_book_series_id: 91 };
  return null;
}
export const world = { mails: [], hc: 'ok', tm: 'ok', ol: 'ok', calls: [], hp: [...HP, { position: 1, compilation: false, book: T(190, 'Harry Potter e a Pedra Filosofal', { users_count: 9 }) }, { position: 1, compilation: true, book: T(191, 'Harry Potter Box Set') }, { position: null, compilation: false, book: T(192, 'The Tales of Beedle the Bard', { users_count: 300 }) }, { position: null, compilation: false, book: T(193, 'Junk entry', { users_count: 1 }) }],
  parts: [['The Hunger Games', '2012-03-21'], ['The Hunger Games: Catching Fire', '2013-11-15'], ['The Hunger Games: Mockingjay - Part 1', '2014-11-19'], ['The Hunger Games: Mockingjay - Part 2', '2015-11-18'], ['The Hunger Games: The Ballad of Songbirds & Snakes', '2023-11-15'], ['The Hunger Games: Sunrise on the Reaping', '2026-11-18'], ['The Hunger Games: Not Out Yet', '']] };
/* made-up movies, used once a test sets world.films. Seven Hunger Games (6 out, 1 with no date), two pairs of remakes, one with a very long name */
const F = (id, title, date, o = {}) => [id, { id, title, date, mins: 120, ca: 'PG', by: 'A Director', genres: ['Drama'], words: [], votes: 900, pic: true, about: 'Something happens.', ...o }];
export const films = () => new Map([...world.parts.map(([title, date], i) => F(101 + i, title, date, { coll: 131635, mins: date ? 140 + i : 0, ca: null, us: date ? 'PG-13' : null, by: i ? 'Francis Lawrence' : 'Gary Ross', genres: ['Science Fiction', 'Adventure', 'Action'], words: ['dystopia', 'based on novel or book'] })), F(110, 'The Hunger Games: Behind the Scenes', '2012-05-01', { mins: 40, ca: null }),
  F(201, 'The Lion King', '1994-06-15', { mins: 89, ca: 'G', by: 'Roger Allers, Rob Minkoff', genres: ['Animation', 'Family', 'Adventure'] }), F(202, 'The Lion King', '2019-07-12', { mins: 118, by: 'Jon Favreau', genres: ['Family', 'Adventure'] }), F(203, 'Elf', '2003-10-09', { mins: 97, by: 'Jon Favreau', genres: ['Comedy', 'Family'], words: ['christmas', 'elves'] }), F(204, 'Dune', '1984-12-14', { mins: 137, by: 'David Lynch', genres: ['Science Fiction'] }), F(205, 'Dune', '2021-09-15', { mins: 155, by: 'Denis Villeneuve', genres: ['Science Fiction'], coll: 55 }), F(206, 'Dark One', '1999-01-01', { mins: 0, ca: 'R' }), F(207, 'Alone Here', '2010-01-01'),
  F(400, LONG, '2001-01-01', { mins: 601, by: 'Bartholomew Featherstonehaugh-Cholmondeley the Third', coll: 9, genres: ['Fantasy', 'Mystery', 'Thriller', 'Romance', 'Horror', 'History', 'Adventure', 'Western', 'War', 'Crime', 'Comedy'], pic: false, about: 'Long. '.repeat(200) })]);
const COLL = { 131635: 'The Hunger Games Collection', 55: 'Dune Collection', 9: LONG + ' Collection' };
function tmdbWorld(url) {
  const L = [...world.films.values()], p = url.pathname.slice(2), q = url.searchParams, small = f => ({ id: f.id, title: f.title, original_title: f.title, release_date: f.date, vote_count: f.votes, poster_path: f.pic ? '/p' + f.id + '.jpg' : null }), has = s => { const w = String(q.get('query')).toLowerCase(); return s.toLowerCase().includes(w); }; let m;
  if (p === '/search/collection') return J({ results: Object.entries(COLL).filter(([, n]) => has(n)).map(([id, name]) => ({ id: +id, name })) });
  if (p === '/search/movie') return J({ results: L.filter(f => has(f.title) && (!q.get('primary_release_year') || f.date.startsWith(q.get('primary_release_year')))).map(small), total_pages: 1 });
  if ((m = /^\/collection\/(\d+)$/.exec(p))) return J({ name: COLL[m[1]], parts: L.filter(f => f.coll === +m[1]).map(small) });
  if ((m = /^\/movie\/(\d+)\/watch\/providers$/.exec(p))) { const n = l => l.map((provider_name, i) => ({ provider_name, display_priority: i })); return J({ results: m[1] === '207' ? { US: { flatrate: n(['Only There']) } } : { CA: { link: 'https://www.themoviedb.org/movie/' + m[1] + '/watch?locale=CA', flatrate: n(['Crave', 'Netflix', 'Netflix Standard with Ads']), rent: n(['Apple TV', 'Cineplex Store']), buy: n(['Apple TV']) } } }); }
  if ((m = /^\/movie\/(\d+)$/.exec(p))) { const f = world.films.get(+m[1]); if (!f) return J({}, 404); const d = (c, x) => (x ? [{ iso_3166_1: c, release_dates: [{ certification: '' }, { certification: x }] }] : []); return J({ ...small(f), runtime: f.mins, overview: f.about, genres: f.genres.map(name => ({ name })), keywords: { keywords: f.words.map(name => ({ name })) }, credits: { crew: [{ job: 'Writer', name: 'Nobody' }, ...f.by.split(', ').map(name => ({ job: 'Director', name }))] }, release_dates: { results: [...d('US', f.us), ...d('CA', f.ca)] }, belongs_to_collection: f.coll ? { id: f.coll, name: COLL[f.coll] } : null }); }
  throw new Error('unexpected TMDB question: ' + p);
}
export const isbnFor = id => { const s = '978055555' + id; return s + (10 - [...s].reduce((n, d, i) => n + d * (i % 2 ? 3 : 1), 0) % 10) % 10; };
export const real = globalThis.fetch;
export function fakeWorld(files = {}) {
  globalThis.fetch = async (u, o = {}) => {
    const s = String(u), url = /^https?:/.test(s) ? new URL(s) : null; if (!url || url.hostname === 'localhost') return real(u, o); world.calls.push({ host: url.hostname, path: url.pathname, headers: o.headers || {} });
    const bad = m => (m === 'key' ? J({ error: 'invalid_token' }, 401) : m === 'limit' ? J({ error: 'Too Many Requests' }, 429, { 'Retry-After': '0' }) : m === 'down' ? J({}, 500) : m === 'gone' ? Promise.reject(new TypeError('no network')) : null);
    if (url.hostname === 'api.hardcover.app') {
      const x = bad(world.hc); if (x) return x; const { query, variables: v } = JSON.parse(o.body), h = { RateLimit: '"Free";r=8;t=0, "daily";r=4231;t=51234' }, D = d => J({ data: d }, 200, h);
      if (query.includes('"Series"')) return D({ search: { results: { hits: /harry/i.test(v.q) ? [{ document: { id: '7', name: 'Harry Potter', author_name: 'J.K. Rowling', primary_books_count: 7, books_count: 20, readers_count: 9000 } }, { document: { id: '8', name: 'Harry Potter Fan Studies', author_name: 'Someone Else', books_count: 2, readers_count: 3 } }] : [] } } });
      if (query.includes('"Book"')) { const l = /dune/i.test(v.q) ? [[300, 'Dune', 'Frank Herbert'], [301, 'Dune (old copy)', 'Frank Herbert']] : /harry/i.test(v.q) ? [...HP.map(r => [r.book.id, r.book.title, 'J.K. Rowling'])] : /long/i.test(v.q) ? [[400, LONG, 'A Name']] : []; return D({ search: { results: { hits: l.map(([id, title, by]) => ({ document: { id: String(id), title, author_names: [by] } })) } } }); }
      if (query.includes('isbn_13:{_is_null')) return D({ books: v.ids.map(id => ({ id, editions: id === 300 ? [{ isbn_13: '9780441013593' }, { isbn_13: '9780441172719' }] : id >= 100 && id < 107 ? [{ isbn_13: isbnFor(id) }] : [] })) });
      const small = b => ({ ...b, contributions: (bookBy(b.id) || {}).contributions || by('Frank Herbert') }), shelf = [...HP.map(r => r.book), T(300, 'Dune'), T(302, 'Dune Messiah')];
      if (query.includes('isbn_13:{_in')) return D({ editions: [...HP.map(r => r.book), T(300, 'Dune')].map(b => ({ isbn_13: b.id === 300 ? '9780441013593' : isbnFor(b.id), isbn_10: null, book: small(b) })).filter(e => v.a.includes(e.isbn_13)) });
      if (query.includes('title:{_in')) return D({ books: shelf.filter(b => v.t.includes(b.title)).map(small) });
      if (query.includes('$ids')) return D({ books: v.ids.map(bookBy).filter(Boolean) });
      if (query.includes('book_series(') && query.includes('_in:[')) return D({ book_series: (world.holes || []) });
      if (query.includes('book_series(')) return D({ book_series: v.id === 55 ? [{ position: 1, compilation: false, book: T(300, 'Dune') }, { position: 2, compilation: false, book: T(302, 'Dune Messiah') }, { position: 3, compilation: false, book: T(303, 'Dune Not Yet', { release_date: '2099-05-12', release_year: 2099 }) }] : v.id === 9 ? [{ position: 1, compilation: false, book: T(400, LONG) }] : world.hp });
      if (query.includes('books(')) return D({ books: [{ ...T(300, 'Dune'), cached_tags: { Genre: [{ tag: 'Science Fiction', count: 900 }, { tag: 'Classics', count: 200 }, { tag: 'Romance', count: 2 }, { tag: 'Desert', count: 100 }] } }] });
      if (query.includes('editions(')) return D({ editions: v.c.startsWith('9780441') ? [{ id: 1, book: { ...T(300, 'Dune'), book_series: [{ position: 1, series: { id: 55, name: 'Dune' } }] } }] : [] });
    }
    if (url.hostname === 'api.themoviedb.org') {
      const x = bad(world.tm); if (x) return x; if (world.films) return tmdbWorld(url); if (url.pathname.endsWith('/search/collection')) return J({ results: [{ id: 131635, name: 'The Hunger Games Collection' }] });
      if (url.pathname.includes('/collection/')) return J({ name: 'The Hunger Games Collection', parts: world.parts.map(([title, release_date], i) => ({ id: i + 1, title, release_date })) });
      if (url.pathname.endsWith('/search/movie')) return J({ results: [{ id: 5, title: 'Elf' }] });
      if (world.one && /\/movie\/\d+$/.test(url.pathname) && world.one[url.pathname.split('/').pop()]) { const [title, runtime] = world.one[url.pathname.split('/').pop()]; return J({ id: +url.pathname.split('/').pop(), title, runtime, release_date: '2024-01-01' }); }
      return J({ id: 5, title: 'Elf', release_date: '2003-10-09', genres: [{ name: 'Comedy' }, { name: 'Family' }], keywords: { keywords: [{ name: 'christmas' }, { name: 'elves' }] } });
    }
    if (url.hostname === 'query.wikidata.org') { const x = bad(world.wd || 'ok'); if (x) return x; return J({ results: { bindings: (world.wdRows || []).map(([x, s, t]) => ({ x: { value: String(x) }, ...(s ? { s: { value: s }, name: { value: s }, t: { value: String(t) } } : {}) })) } }); }
    if (url.hostname === 'www.themoviedb.org') return world.logo === 'down' ? new Response('no', { status: 503 }) : new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 82"><rect width="190" height="82" fill="#0177d2"/></svg>', { headers: { 'Content-Type': 'image/svg+xml' } });
    if (url.hostname === 'assets.hardcover.app' || url.hostname === 'image.tmdb.org') return world.covers ? new Response(world.covers, { headers: { 'Content-Type': 'image/png' } }) : new Response('no', { status: 404 });
    if (url.hostname === 'openlibrary.org') { const x = bad(world.ol); if (x) return x; if (/backup/i.test(url.searchParams.get('q') || '')) return J({ docs: [{ key: '/works/OL9W', title: 'Backup Story', author_name: ['A Writer'], first_publish_year: 1980, subject: ['Fantasy fiction'] }] }); return J({ docs: (url.searchParams.get('isbn') || '').startsWith('978030') ? [{ key: '/works/OL1W', title: 'Backup Book', author_name: ['A Writer'], first_publish_year: 1990, subject: ['Horror tales'] }] : [] }); }
    if (url.hostname === 'raw.githubusercontent.com') { const f = files[url.pathname.split('/').slice(4).join('/')]; return f == null ? new Response('no', { status: 404 }) : new Response(f); }
    throw new Error('unexpected address in a test: ' + s);
  };
}
export const makeEnv = o => ({ DB: makeD1(), ADMIN_PASSWORD: 'pw-test', HARDCOVER_KEY: 'Bearer test-key', TMDB_KEY: 'k'.repeat(120), CONTACT_EMAIL: 'test@example.com', ...o });
/* Cloudflare's email setting on the Worker. It refuses what the real one refuses */
export const mailOn = { MAIL_FROM: 'codes@example.com', EMAIL: { async send(m) { if (typeof m.to !== 'string' || !m.from.email || !m.from.name || !m.subject || !m.text) throw new TypeError('bad message'); if (world.mail === 'down') throw Object.assign(new Error('down'), { code: 'E_DELIVERY_FAILED' }); world.mails.push({ ...m, to: [m.to] }); return { messageId: 'x' }; } } };
export async function install(env) { const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist'), w = []; fakeWorld({ 'test/build.txt': fs.readFileSync(path.join(dist, 'build.txt'), 'utf8'), 'test/app.json': fs.readFileSync(path.join(dist, 'app.json'), 'utf8') }); await updater.scheduled({}, { TEST_DB: env.DB }, { waitUntil: p => w.push(p) }); await Promise.all(w); }
export async function serve(env, port = 0) {
  const s = http.createServer(async (q, a) => { const c = []; for await (const x of q) c.push(x); try { const r = await loader.fetch(new Request('http://' + (q.headers.host || 'localhost') + q.url, { method: q.method, headers: { 'CF-Connecting-IP': '1.1.1.1', ...q.headers }, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(c) }), env); a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(Buffer.from(await r.arrayBuffer())); } catch (e) { console.error(e); a.writeHead(500); a.end(); } });
  await new Promise(r => s.listen(port, r)); return { url: 'http://localhost:' + s.address().port, close: () => { s.closeAllConnections(); s.close(); } };
}
export function checker() { let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  FAIL', m); } }; ok.end = name => { console.log(`${name}: ${n - bad} of ${n} passed`); if (bad) process.exitCode = 1; }; return ok; }
