/* SagaPulse site Worker: serves the app from D1, keeps the outside keys on the server, signs people in, and runs the Stage 1 proof checks. */
import { arrange, suggest, today, isbn13, norm, near } from './rules.js';
import { hardcover, tmdb, openlibrary, wikipedia, SourceError, ready } from './sources.js';
import { CHECKS, CHECK_VER, run, save, tick } from './checks.js';
import { accounts, daily, over, who } from './accounts.js';
const LOADER = 's12', APP_KIND = 'sagapulse', PASS_DAYS = 30;
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'X-Robots-Tag': 'noindex' };
const res = (b, type, h, status) => new Response(b, { status: status || 200, headers: { 'Content-Type': type, 'Cache-Control': 'no-cache', ...SAFE, ...h } });
const json = (o, status) => res(JSON.stringify(o), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' }, status);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

/* ---------- the password: right one gives a pass that lasts 30 days and ends if the password is changed ---------- */
async function sign(env, text) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('sagapulse:' + env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text))); }
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
async function allowed(env, request) { const [till, mac] = (request.headers.get('Authorization') || '').replace(/^Bearer /, '').split('.'); return !!(env.ADMIN_PASSWORD && mac && +till > Date.now() && same(mac, await sign(env, till))); }
/* covers are pictures, which cannot send a key, so whoever is signed in also gets a cookie that opens covers and nothing else */
const coverOk = async (env, request) => { const m = /(?:^|; )sc=(\d+)\.([a-f0-9]{64})/.exec(request.headers.get('Cookie') || ''); return !!(m && +m[1] > Date.now() && same(m[2], await sign(env, 'cover:' + m[1]))); };
async function withCover(env, request, r) { if (!env.ADMIN_PASSWORD || await coverOk(env, request)) return r; const till = Date.now() + PASS_DAYS * 86400000; r.headers.append('Set-Cookie', `sc=${till}.${await sign(env, 'cover:' + till)}; Path=/cover; Max-Age=${PASS_DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`); return r; }
async function signIn(request, env) {
  if (!env.ADMIN_PASSWORD) return json({ error: 'The password has not been set in Cloudflare yet.' }, 503);
  const ip = request.headers.get('CF-Connecting-IP') || 'x'; if (await over(env, 'in:' + ip, 10, 900000)) return json({ error: 'Too many tries. Wait 15 minutes.' }, 429);
  const b = await request.json().catch(() => ({})); if (!same(await sign(env, 'pw:' + String(b.pw || '')), await sign(env, 'pw:' + env.ADMIN_PASSWORD))) return json({ error: 'That password is not right.' }, 401);
  await env.DB.prepare('DELETE FROM tries WHERE k = ?1').bind('in:' + ip).run();
  const till = String(Date.now() + PASS_DAYS * 86400000); return withCover(env, request, json({ pass: till + '.' + await sign(env, till) }));
}

/* ---------- the app's questions. Books and movies get answers in the same shape ---------- */
/* Hardcover first. When it is down or knows nothing, Open Library answers, and "trouble" says why. */
async function either(env, first, second) {
  let got = null, bad = null; try { got = await first(); } catch (e) { if (!(e instanceof SourceError)) throw e; bad = e; }
  if (got && (!Array.isArray(got) || got.length)) return { from: 'Hardcover', got };
  try { got = await second(); } catch (e) { if (!(e instanceof SourceError)) throw e; if (bad) throw bad; got = null; }
  return { from: 'Open Library', got, trouble: bad ? bad.message : undefined };
}
/* a search that found nothing like what was typed is probably misspelled: the corrected title is searched too, its answers go first, and "fixed" says what it was taken for */
const text = b => [b.title, b.by, b.year, ...(b.series || []).map(s => s.name)].join(' ');
async function spelled(env, s, list, again) {
  if (list.some(b => near(s, text(b)))) return { list };
  for (const t of await wikipedia.soft(env, s)) { const l = await again(t), hit = l.filter(b => near(t, text(b))); if (hit.length) { const have = new Set(l.map(b => b.id)); return { list: [...l, ...list.filter(b => !have.has(b.id))].slice(0, 15), fixed: t }; } }
  return { list };
}
/* the list under the search box while typing. Small and quick: no descriptions, no tags */
async function hint(env, side, q) {
  const s = (q.get('q') || '').trim().slice(0, 80); if (s.length < 3) return json({ books: [], series: [], authors: [] }); const src = side === 'movies' ? tmdb : hardcover; let d;
  try { d = await src.hint(env, s); } catch (e) { if (!(e instanceof SourceError) || side === 'movies') throw e; return json({ books: (await openlibrary.look(env, s)).slice(0, 6), series: [], authors: [], full: true }); }   // the backup source gives whole books, which the phone then keeps
  if (![...d.books.map(text), ...d.series.map(x => x.name), ...d.authors].some(t => near(s, t))) for (const t of await wikipedia.soft(env, s)) { const x = await src.hint(env, t); if ([...x.books, ...x.series.map(y => ({ title: y.name }))].some(b => near(t, text(b)))) { d = { ...x, fixed: t }; break; } }
  return json({ ...d, books: d.books.slice(0, 6) });
}
async function books(env, p, q) {
  if (p === 'hint') return hint(env, 'books', q);
  if (p === 'similar') {   // a book typed in by hand, or from the backup source, is first matched by title and author
    let id = q.get('id') || ''; const t = (q.get('t') || '').trim().slice(0, 200), a = (q.get('a') || '').trim().slice(0, 120); if (!/^hc\d{1,9}$/.test(id)) { const m = t && a ? (await hardcover.match(env, [{ c: null, t, a }], true))[0] : null; id = m ? m.id : ''; }
    return json({ books: id ? await hardcover.similar(env, id) : [] });
  }
  if (p === 'look') {
    const s = (q.get('q') || '').trim().slice(0, 80); if (s.length < 2) return json({ error: 'Type at least 2 letters.' }, 400);
    const find = t => hardcover.findSeries(env, t).catch(e => { if (!(e instanceof SourceError)) throw e; return []; }), both = t => either(env, () => hardcover.look(env, t), () => openlibrary.look(env, t)); let [b, series] = await Promise.all([both(s), find(s)]);
    const c = series.some(x => near(s, x.name + ' ' + x.by)) ? { list: b.got || [] } : await spelled(env, s, b.got || [], async t => (await both(t)).got || []); if (c.fixed) series = await find(c.fixed);
    const top = Math.max(0, ...series.map(x => x.readers)); return json({ from: b.from, trouble: b.trouble, fixed: c.fixed, books: c.list, series: series.filter(x => x.readers >= top / 200).slice(0, 5).map(x => ({ ...x, id: 'hc' + x.id })) });
  }
  if (p === 'books') return json({ books: await hardcover.details(env, (q.get('ids') || '').split(',')) });
  if (p === 'match') {   // up to 40 books from a list someone brings in
    let l; try { l = JSON.parse(q.get('l')); } catch (e) {} if (!Array.isArray(l) || !l.length || l.length > (q.get('hard') ? 5 : 40)) return json({ error: 'That list could not be read.' }, 400);
    const s = (x, n) => String(x == null ? '' : x).trim().slice(0, n); return json({ list: await hardcover.match(env, l.map(x => ({ c: isbn13(x && x.c), t: s(x && x.t, 200), a: s(x && x.a, 120) })), !!q.get('hard')) });
  }
  if (p === 'isbns') { const l = (q.get('ids') || '').split(',').filter(i => /^hc\d{1,9}$/.test(i)).slice(0, 40); return json({ list: l.length ? await hardcover.isbns(env, l) : {} }); }
  if (p === 'list') { const id = +(q.get('id') || '').replace(/^hc/, ''); if (!(id > 0)) return json({ error: 'No such series.' }, 400); return json({ id: 'hc' + id, items: await hardcover.series(env, id) }); }
  if (p === 'code') {
    const c = (q.get('c') || '').replace(/[\s-]/g, '').toUpperCase(); if (!isbnOk(c)) return json({ error: 'That is not a book number. It has 13 digits and starts with 978 or 979, or has 10 characters.' }, 400);
    const r = await either(env, async () => { const b = await hardcover.isbn(env, c); return b && ((await hardcover.details(env, [b.id]))[0] || null); }, () => openlibrary.code(env, c));
    return r.got ? json({ from: r.from, trouble: r.trouble, book: r.got }) : json({ error: 'No book found with that number.' + (r.trouble ? ' ' + r.trouble : '') }, 404);
  }
  return null;
}
async function movies(env, p, q) {
  if (p === 'hint') return hint(env, 'movies', q);
  if (p === 'similar') {
    let id = q.get('id') || ''; const t = (q.get('t') || '').trim().slice(0, 200), y = +q.get('y'); if (!/^tm\d{1,9}$/.test(id)) { const m = t ? (await tmdb.match(env, [{ t, y: y > 1870 && y < 2200 ? Math.round(y) : null }]))[0] : null; id = m ? m.id : ''; }
    return json({ books: id ? await tmdb.similar(env, id) : [] });
  }
  if (p === 'look') {
    const s = (q.get('q') || '').trim().slice(0, 80); if (s.length < 2) return json({ error: 'Type at least 2 letters.' }, 400);
    const find = t => tmdb.findSeries(env, t).catch(e => { if (!(e instanceof SourceError)) throw e; return []; }), name = x => x.name.replace(/ collection$/i, ''); let [l, series] = await Promise.all([tmdb.look(env, s), find(s)]);
    const c = series.some(x => near(s, name(x))) ? { list: l } : await spelled(env, s, l, t => tmdb.look(env, t)), same = x => norm(name(x)) === norm(c.fixed || s); if (c.fixed) series = await find(c.fixed);
    return json({ from: 'TMDB', fixed: c.fixed, books: c.list, series: series.sort((a, b) => same(b) - same(a)).slice(0, 5).map(x => ({ id: 'tm' + x.id, name: name(x), by: '' })) });
  }
  if (p === 'books') return json({ books: await tmdb.details(env, (q.get('ids') || '').split(',')) });
  if (p === 'list') {   // offer: movies that might belong too, for the person to decide
    const id = +(q.get('id') || '').replace(/^tm/, ''); if (!(id > 0)) return json({ error: 'No such series.' }, 400); const f = await tmdb.full(env, id), { name } = await tmdb.coll(env, id); if (!f.items.length) return json({ id: 'tm' + id, items: [], offer: [] });
    const near = await tmdb.near(env, name, f.items).catch(e => { if (!(e instanceof SourceError)) throw e; return []; }), seen = new Set(f.items.map(m => m.id)); return json({ id: 'tm' + id, items: f.items, offer: [...f.offer, ...f.dropped, ...near].filter(m => !seen.has(m.id) && seen.add(m.id)).slice(0, 20) });
  }
  if (p === 'match') {
    let l; try { l = JSON.parse(q.get('l')); } catch (e) {} if (!Array.isArray(l) || !l.length || l.length > 20) return json({ error: 'That list could not be read.' }, 400);
    return json({ list: await tmdb.match(env, l.map(x => ({ t: String((x && x.t) || '').trim().slice(0, 200), y: x && x.y > 1870 && x.y < 2200 ? Math.round(x.y) : null }))) });
  }
  if (p === 'watch') { const id = +(q.get('id') || '').replace(/^tm/, ''); return id > 0 ? json(await tmdb.watch(env, id)) : json({ error: 'No such movie.' }, 400); }
  return null;
}
/* are real movie lookups healthy? Fixed titles, marked by this code. Only counts come out, never TMDB's information, which must not reach an AI */
async function movieCheck(env) {
  const n = (l, f) => l.filter(f).length, l = await tmdb.look(env, 'The Hunger Games', true), y = await tmdb.look(env, 'Dune 1984', true), s = (await tmdb.findSeries(env, 'The Hunger Games', true)).filter(x => /^the hunger games collection$/i.test(x.name)), f = s[0] ? await (await movies(env, 'list', new URLSearchParams({ id: 'tm' + s[0].id }))).json() : { items: [], offer: [] }, w = await tmdb.watch(env, 603, true);
  const m = await tmdb.match(env, [{ t: 'Elf', y: 2003 }, { t: 'The Lion King', y: 1994 }, { t: 'The Lion King', y: 2019 }, { t: 'No Such Movie Qqzz', y: 2001 }]), pic = l.find(x => x.cover), c = pic ? await cover(new URL('https://x/cover?u=' + encodeURIComponent(pic.cover))) : { status: 0 }, logo = await tmdbLogo();
  return { found: l.length, year: n(l, x => x.year), director: n(l, x => x.by), length: n(l, x => x.mins), rated: n(l, x => x.cert), ratedCanada: n(l, x => x.land === 'CA'), tagged: n(l, x => x.tags.length), about: n(l, x => x.desc), inSeries: n(l, x => x.series.length), firstByYear: !!y[0] && y[0].year === 1984, series: s.length, list: f.items.length, offered: f.offer.length, stream: w.stream.length, rent: w.rent.length, buy: w.buy.length, watchLink: !!w.link, matched: m.map(x => +!!x).join(''), typo: +!!(await (await movies(env, 'look', new URLSearchParams({ q: 'jurasic prak' }))).json()).fixed, hints: (await (await movies(env, 'hint', new URLSearchParams({ q: 'hunger g' }))).json()).books.length, similar: (await tmdb.similar(env, 603)).length, remakesApart: !!(m[1] && m[2] && m[1].id !== m[2].id), cover: c.status, logo: logo.status };
}
/* TMDB's own logo file, which their terms ask us to show in About */
async function tmdbLogo() { try { const r = await fetch('https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg', { signal: AbortSignal.timeout(15000), cf: { cacheEverything: true, cacheTtl: 2592000 } }); if (r.ok && /svg/.test(r.headers.get('Content-Type') || '')) return res(await r.text(), 'image/svg+xml', { 'Cache-Control': 'public, max-age=2592000', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" }); } catch (e) {} return res('No picture', 'text/plain', {}, 502); }
/* covers come through here so the phone can keep them for later. Only from our sources, only pictures, never bigger than 6 MB. */
const COVERS = { 'assets.hardcover.app': /^\//, 'covers.openlibrary.org': /^\/b\/id\//, 'image.tmdb.org': /^\/t\/p\/w\d+\/[\w.-]+$/ };
async function cover(url) {
  let u; try { u = new URL(url.searchParams.get('u')); } catch (e) { return res('Not found', 'text/plain', {}, 404); }
  if (u.protocol !== 'https:' || u.port || !Object.hasOwn(COVERS, u.hostname) || !COVERS[u.hostname].test(u.pathname)) return res('Not found', 'text/plain', {}, 404);
  let r; try { r = await fetch(u.href, { signal: AbortSignal.timeout(15000), cf: { cacheEverything: true, cacheTtl: 2592000 } }); } catch (e) { return res('No picture', 'text/plain', {}, 502); }
  const type = (r.headers.get('Content-Type') || '').split(';')[0]; if (!r.ok || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type) || +(r.headers.get('Content-Length') || 0) > 6e6) return res('No picture', 'text/plain', {}, 404);
  return res(r.body, type, { 'Cache-Control': 'public, max-age=2592000' });
}

/* ---------- the proof page's questions ---------- */
export const isbnOk = c => (/^97[89]\d{10}$/.test(c) ? [...c].reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10 === 0 : /^\d{9}[\dX]$/.test(c) ? [...c].reduce((s, d, i) => s + (d === 'X' ? 10 : +d) * (10 - i), 0) % 11 === 0 : false);
async function api(request, env, p, url) {
  const q = url.searchParams, side = q.get('side') === 'movies' ? 'movies' : 'books', src = side === 'books' ? hardcover : tmdb;
  { const r = await (side === 'books' ? books : movies)(env, p, p === 'match' && request.method === 'POST' ? new URLSearchParams({ l: (await request.text()).slice(0, 60000), hard: q.get('hard') || '' }) : q); if (r) return r; }
  if (p === 'contact') return json({ to: env.CONTACT_EMAIL || null });   // where Report a problem writes to. Only for people who are signed in
  if (p === 'state') {
    const [rows, st] = [(await env.DB.prepare('SELECT id, verdict, v, at, ver FROM checks').all()).results, (await env.DB.prepare('SELECT * FROM srcstate').all()).results], by = new Map(rows.map(r => [r.id, r])), about = s => { const x = st.find(y => y.src === s) || {}; return { ok: x.okat || null, err: x.err || null, daily: x.daily || null }; };
    return json({ sources: [{ name: 'Hardcover', side: 'books', key: !!env.HARDCOVER_KEY, ...about('hardcover') }, { name: 'Open Library', side: 'books', key: true, email: !!env.CONTACT_EMAIL, ...about('openlibrary') }, { name: 'TMDB', side: 'movies', key: !!env.TMDB_KEY, ...about('tmdb') }, { name: 'Wikidata', side: 'movies', key: true, ...about('wikidata') }],
      checks: CHECKS.map(c => { const r = by.get(c.id); return { id: c.id, side: c.side, kind: c.kind, name: c.name, by: c.by || '', why: c.why || '', verdict: r ? r.verdict : 'waiting', old: r ? r.ver !== CHECK_VER : false, at: r ? r.at : null, ...(r ? JSON.parse(r.v) : {}) }; }) });
  }
  if (p === 'run' && request.method === 'POST') {
    const c = CHECKS.find(x => x.id === q.get('id')); if (!c) return json({ error: 'No such check.' }, 404);
    try { return json(await run(env, c, true)); } catch (e) { if (e instanceof SourceError && e.code !== 'nokey') await save(env, c, 'error', { error: e.message }); throw e; }
  }
  if (p === 'find') { const s = (q.get('q') || '').trim().slice(0, 80); return s.length < 2 ? json({ error: 'Type at least 2 letters.' }, 400) : json({ list: await src.findSeries(env, s) }); }
  if (p === 'series') { const id = +q.get('id'); if (!(id > 0)) return json({ error: 'No such series.' }, 400); return json(arrange(side, side === 'movies' ? (await tmdb.full(env, id)).items : await src.series(env, id), today())); }
  if (p === 'isbn') {
    const c = (q.get('code') || '').replace(/[\s-]/g, '').toUpperCase(); if (!isbnOk(c)) return json({ error: 'That is not a book number. It has 13 digits and starts with 978 or 979, or has 10 characters.' }, 400);
    let b = null, first = null; try { b = await hardcover.isbn(env, c); } catch (e) { if (!(e instanceof SourceError)) throw e; first = e; }
    if (b) return json({ from: 'Hardcover', book: b });
    const o = await openlibrary.isbn(env, c); return o ? json({ from: 'Open Library', book: { ...o, words: undefined, tags: suggest('books', o.words, null, o.title) }, trouble: first && first.message }) : json({ error: 'No book found with that number.' + (first ? ' ' + first.message : '') }, 404);
  }
  return json({ error: 'not_found' }, 404);
}

/* ---------- the app, kept in D1 by the updater ---------- */
let appCache = null, appChecked = 0; const bin = new Map();
async function loadApp(db) {
  if (appCache && Date.now() - appChecked < 15000) return appCache;
  const m = await db.prepare("SELECT v FROM appmeta WHERE k = 'cur'").first(); appChecked = Date.now(); if (!m) return (appCache = null);
  const cur = JSON.parse(m.v); if (appCache && appCache.ver === cur.ver) return appCache;
  const rows = (await db.prepare('SELECT d FROM apppart WHERE ver = ?1 ORDER BY i').bind(cur.ver).all()).results || []; if (rows.length !== cur.n) return appCache;
  try { const b = JSON.parse(rows.map(r => r.d).join('')); b.ver = cur.ver; appCache = b; bin.clear(); } catch (e) {}
  return appCache;
}
/* a question left in the database (appmeta "ask", such as look?q=dune) is answered there once, so a release can be checked with real lookups. Books only, never TMDB: for movies, "moviecheck" gives counts and nothing else. */
async function answer(env) {
  const a = await env.DB.prepare("DELETE FROM appmeta WHERE k = 'ask' RETURNING v").first(); if (!a) return; const url = new URL('https://x/' + a.v), p = url.pathname.slice(1); let out;
  try { if (p === 'moviecheck') out = JSON.stringify(await movieCheck(env)); else if (p === 'cover') { const r = await cover(url); out = r.status + ' ' + r.headers.get('Content-Type') + ' ' + (await r.arrayBuffer()).byteLength; } else { const r = await books(env, p, url.searchParams); out = r ? await r.text() : 'no such question'; } } catch (e) { out = 'error ' + (e && e.message); }
  await env.DB.prepare("INSERT OR REPLACE INTO appmeta (k, v) VALUES ('answer', ?1)").bind(JSON.stringify({ q: a.v, at: Date.now(), out })).run();
}
const bytes = (k, b64) => { if (!bin.has(k)) bin.set(k, Uint8Array.from(atob(b64), c => c.charCodeAt(0))); return bin.get(k); };
let made = false;
export default {
  async fetch(request, env) {
    const url = new URL(request.url), p = url.pathname; if (!made) { await ready(env); made = true; }
    if (p === '/api/in' && request.method === 'POST') return signIn(request, env);
    if (p.startsWith('/api/') && p !== '/api/health') {
      try {
        const boss = await allowed(env, request), a = await accounts(env, request, p.slice(5), url, { boss, sign: t => sign(env, t) }); if (a) return a.o.key || (p === '/api/sync' && a.status === 200) ? withCover(env, request, json(a.o, a.status)) : json(a.o, a.status);
        /* a signed-in phone may look things up. The proof page's own questions still need the site password */
        const q = p.slice(5); if (!boss && !(['look', 'hint', 'similar', 'books', 'list', 'code', 'match', 'isbns', 'watch', 'state', 'contact'].includes(q) && await who(env, request))) return json({ error: 'Please sign in to look things up.', locked: true }, 401);
        return await withCover(env, request, await api(request, env, q, url)); } catch (e) { return e instanceof SourceError ? json({ error: e.message, source: e.src, code: e.code }, 502) : (console.error(e), json({ error: 'Something went wrong here. Try again.' }, 500)); }
    }
    if (p === '/cover') return await coverOk(env, request) ? cover(url) : res('Sign in first', 'text/plain', {}, 401);
    if (p === '/tmdb.svg') return tmdbLogo();
    const app = await loadApp(env.DB);
    if (p === '/api/health') { const g = await env.DB.prepare("SELECT v FROM appmeta WHERE k = 'ghlast'").first(); return json({ ok: !!app, app: APP_KIND, build: app ? app.build : null, label: app ? app.label : null, loader: LOADER, updater: g ? JSON.parse(g.v) : null }); }
    if (!app) return res('<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="font-family:-apple-system,sans-serif;text-align:center;padding:60px 20px;background:#f7f0df;color:#1f2a22"><h2>SagaPulse</h2><p>Almost ready. The first version has not been installed yet.</p>', 'text/html; charset=utf-8');
    if (p === '/') { const etag = '"' + app.ver + '"'; return request.headers.get('If-None-Match') === etag ? new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'no-cache' } }) : res(app.html, 'text/html; charset=utf-8', { ETag: etag }); }
    if (p === '/sw.js') return res(app.sw, 'application/javascript; charset=utf-8');
    if (p === '/manifest.webmanifest') return res(app.manifest, 'application/manifest+json');
    if (p === '/icon.svg') return res(app.icon_svg, 'image/svg+xml');
    const png = { '/icon-192.png': 'i192', '/icon-512.png': 'i512', '/apple-touch-icon.png': 'apple' }[p]; if (png) return res(bytes(png, app[png]), 'image/png');
    const f = Object.hasOwn(app.files || {}, p) && app.files[p]; if (f) return res(typeof f.text === 'string' ? f.text : bytes(p, f.b64), f.type, { 'Cache-Control': 'public, max-age=86400' });
    return res('Not found', 'text/plain', {}, 404);
  },
  async scheduled(event, env, ctx) { ctx.waitUntil((async () => { await ready(env); await answer(env); await tick(env); await daily(env); await env.DB.prepare("DELETE FROM cache WHERE src = 'tmdb' AND at < ?1").bind(Date.now() - 150 * 86400000).run(); })()); }
};
