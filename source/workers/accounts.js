/* SagaPulse accounts: emailed sign-in codes, Face ID (in passkeys.js), one library for each person, keeping phones in step, and dated copies.
   An account is one email address. It has its own person, plus any children added under it. Every library belongs to one person, and every
   question about a library checks that the person belongs to the account asking. Nobody can look into another account, the owner included.
   The one way to see anything of someone else's is the family shelf, below: only the lists that person turned on, and only titles. */
import { ID_OK, FIELD_OK, OWN, SHARES } from './rules.js';
import { PASS_TABLES, faceIn, keys } from './passkeys.js';
const CODE_MINUTES = 10, CODE_TRIES = 5, MAX_PHONES = 10, MAX_KIDS = 8, IDLE_DAYS = 180, MAILS_A_DAY = 40;   // 40: Cloudflare's allowance (200 emails a day, 3,000 a month) is shared with other apps
const PUT = 1500, PAGE = 4000, HOUR = 3600000, DAY = 86400000, KEEP = 10;
const EMAIL = /^[^\s@<>"',;:\\]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/;
export const J = (o, status = 200) => ({ o, status }), no = (error, status = 400, more) => J({ error, ...more }, status);
const rand = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sagapulse:' + t)))].map(x => x.toString(16).padStart(2, '0')).join('');
const nameOf = s => String(s == null ? '' : s).normalize('NFKC').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
const mailOf = s => { const e = String(s || '').trim().toLowerCase(); return EMAIL.test(e) ? e : null; };

export const TABLES = [
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, owner INTEGER NOT NULL DEFAULT 0, stopped INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, uid TEXT NOT NULL, name TEXT NOT NULL, kid INTEGER NOT NULL DEFAULT 0, gen TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, copyseq INTEGER NOT NULL DEFAULT 0, copyat INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS people_uid ON people (uid)',
  'CREATE TABLE IF NOT EXISTS logins (email TEXT PRIMARY KEY, code TEXT NOT NULL, own INTEGER NOT NULL, exp INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS sessions (th TEXT PRIMARY KEY, uid TEXT NOT NULL, only TEXT, device TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS invites (email TEXT PRIMARY KEY, at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS fields (pid TEXT NOT NULL, id TEXT NOT NULL, f TEXT NOT NULL, v TEXT NOT NULL, t INTEGER NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY (pid, id, f)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS fields_seq ON fields (pid, seq)',
  'CREATE TABLE IF NOT EXISTS copies (pid TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pid, at))',
  'CREATE TABLE IF NOT EXISTS copypart (pid TEXT NOT NULL, at INTEGER NOT NULL, i INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY (pid, at, i))',
  'CREATE TABLE IF NOT EXISTS shares (pid TEXT NOT NULL, k TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (pid, k)) WITHOUT ROWID',
  ...PASS_TABLES
];
/* counts tries in a window, in one step, so a burst cannot slip past. true when there have been too many */
export async function over(env, key, max, ms) {
  const now = Date.now(), r = await env.DB.prepare('INSERT INTO tries (k, n, till) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN till < ?3 THEN 1 ELSE n + 1 END, till = CASE WHEN till < ?3 THEN ?2 ELSE till END RETURNING n').bind(key, now + ms, now).first(); return r.n > max;
}
/* who is asking: the account, and the one person this phone is kept to, if any */
export async function who(env, request) {
  const m = /^Bearer ([a-f0-9]{48})$/.exec(request.headers.get('Authorization') || ''); if (!m) return null; const th = await sha('key:' + m[1]), now = Date.now();
  const r = await env.DB.prepare('SELECT s.th, s.only, s.last, u.id, u.email, u.owner FROM sessions s JOIN users u ON u.id = s.uid WHERE s.th = ?1 AND u.stopped = 0 AND s.last > ?2').bind(th, now - IDLE_DAYS * DAY).first(); if (!r) return null;
  if (now - r.last > HOUR) await env.DB.prepare('UPDATE sessions SET last = ?2 WHERE th = ?1').bind(th, now).run(); return r;
}
/* Cloudflare sends the email (the EMAIL setting on the Worker), so there is no key to keep */
const mailReady = env => !!(env.EMAIL && env.MAIL_FROM);
async function send(env, to, code) {
  try { await env.EMAIL.send({ from: { email: env.MAIL_FROM, name: 'SagaPulse' }, to, subject: 'Your SagaPulse code: ' + code, text: 'Your SagaPulse sign-in code is ' + code + '.\n\nIt works for ' + CODE_MINUTES + ' minutes. If you did not ask for it, you can ignore this email. Nobody can sign in without the code.' }); } catch (e) { console.error('mail', e.code || e.name); throw new Error('mail'); }
}

/* ---------- signing in ---------- */
/* boss: this phone has shown the site password. It is needed for the very first sign-in, and while email is not set up. */
async function start(env, b, ip, boss, sign) {
  const email = mailOf(b.email); if (!email) return no('That does not look like an email address.'); if (!env.ADMIN_PASSWORD) return no('The password has not been set in Cloudflare yet.', 503);
  if (await over(env, 'st:' + ip, 20, HOUR) || await over(env, 'se:' + email, 8, HOUR) || await over(env, 'sd:' + email, 20, DAY)) return no('Too many codes asked for. Wait an hour, then try again.', 429);
  const u = await env.DB.prepare('SELECT stopped FROM users WHERE email = ?1').bind(email).first(), owner = await env.DB.prepare('SELECT 1 AS x FROM users WHERE owner = 1').first(), inv = await env.DB.prepare('SELECT 1 AS x FROM invites WHERE email = ?1').bind(email).first();
  if (!owner && !u && !boss) return J({ password: 'first' }); if (!mailReady(env) && !boss) return J({ password: 'nomail' });
  if (!(u ? !u.stopped : inv || (!owner && boss))) return mailReady(env) ? J({ ok: true }) : no('That address has not been invited yet.', 403);   // with email on, a stranger cannot find out who is in the family
  const code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
  await env.DB.prepare('INSERT OR REPLACE INTO logins (email, code, own, exp, tries) VALUES (?1, ?2, ?3, ?4, 0)').bind(email, await sign('code:' + email + ':' + code), !owner && boss ? 1 : 0, Date.now() + CODE_MINUTES * 60000).run();
  if (!mailReady(env)) return J({ ok: true, code });
  if (await over(env, 'mails', MAILS_A_DAY, DAY)) return no('No more sign-in emails can go out today. Try again tomorrow.', 429);
  try { await send(env, email, code); } catch (e) { return boss ? J({ ok: true, code }) : no('The email could not be sent. Try again in a few minutes.', 502); } return J({ ok: true });
}
async function verify(env, b, ip, ua, sign) {
  const email = mailOf(b.email), code = String(b.code || '').replace(/\s/g, ''); if (!email || !/^\d{6}$/.test(code)) return no('The code has 6 numbers.'); if (await over(env, 've:' + ip, 40, HOUR)) return no('Too many tries. Wait an hour.', 429);
  /* the try is counted before the code is compared, and a right code works once */
  const row = await env.DB.prepare('UPDATE logins SET tries = tries + 1 WHERE email = ?1 AND tries < ?2 AND exp > ?3 RETURNING code, tries').bind(email, CODE_TRIES, Date.now()).first(); if (!row) return no('That code has run out. Ask for a new one.', 400, { old: true });
  if (row.code !== await sign('code:' + email + ':' + code)) return no(row.tries >= CODE_TRIES ? 'That code has run out. Ask for a new one.' : 'That code is not right. Check the newest email.', 400, { old: row.tries >= CODE_TRIES });
  const used = await env.DB.prepare('DELETE FROM logins WHERE email = ?1 AND code = ?2 RETURNING own').bind(email, row.code).first(); if (!used) return no('That code was used already. Ask for a new one.', 400, { old: true });
  const now = Date.now(), id = 'u' + rand(8);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, email, created) VALUES (?1, ?2, ?3) ON CONFLICT(email) DO NOTHING').bind(id, email, now),
    env.DB.prepare("INSERT INTO people (id, uid, name, gen, copyat, created) SELECT ?1, id, '', ?2, ?3, ?4 FROM users u WHERE email = ?5 AND NOT EXISTS (SELECT 1 FROM people WHERE uid = u.id AND kid = 0)").bind('p' + rand(8), rand(6), now - 19 * HOUR, now, email),
    env.DB.prepare('UPDATE users SET owner = 1 WHERE email = ?1 AND ?2 = 1 AND NOT EXISTS (SELECT 1 FROM users WHERE owner = 1)').bind(email, used.own)
  ]);
  return newPhone(env, (await env.DB.prepare('SELECT id FROM users WHERE email = ?1').bind(email).first()).id, ua);
}
/* both ways of signing in end here. Only the newest phones stay signed in */
async function newPhone(env, uid, ua) {
  const key = rand(24), th = await sha('key:' + key), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions (th, uid, device, created, last) VALUES (?1, ?2, ?3, ?4, ?4)').bind(th, uid, device(ua), now),
    env.DB.prepare('DELETE FROM sessions WHERE uid = ?1 AND th NOT IN (SELECT th FROM sessions WHERE uid = ?1 ORDER BY last DESC, created DESC LIMIT ?2)').bind(uid, MAX_PHONES)
  ]);
  const me = await env.DB.prepare('SELECT s.th, s.only, u.id, u.email, u.owner FROM sessions s JOIN users u ON u.id = s.uid WHERE s.th = ?1').bind(th).first(); return J({ key, me: await about(env, me) });
}
const device = ua => (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh/.test(ua) ? 'Mac or iPad' : /Windows/.test(ua) ? 'Windows' : 'Other');
async function about(env, u) {
  const p = (await env.DB.prepare('SELECT id, name, kid FROM people WHERE uid = ?1 AND (?2 IS NULL OR id = ?2) ORDER BY kid, created').bind(u.id, u.only || null).all()).results, n = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM sessions WHERE uid = ?1) AS n, (SELECT COUNT(*) FROM passkeys WHERE uid = ?1) AS k').bind(u.id).first();
  return { email: u.only ? '' : u.email, owner: !!u.owner && !u.only, only: u.only || null, phones: n.n, face: n.k, people: p.map(x => ({ id: x.id, name: x.name, kid: !!x.kid })) };
}

/* ---------- the account ---------- */
const mine = (env, u, pid) => env.DB.prepare('SELECT * FROM people WHERE id = ?1 AND uid = ?2 AND (?3 IS NULL OR id = ?3)').bind(String(pid || ''), u.id, u.only || null).first();
const wipePerson = (env, pid) => ['shares', 'fields', 'copies', 'copypart'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE pid = ?1`).bind(pid)).concat(env.DB.prepare('DELETE FROM sessions WHERE only = ?1').bind(pid), env.DB.prepare('DELETE FROM people WHERE id = ?1').bind(pid));
async function account(env, u, op, b, post, url, ua) {
  if (op === '' && !post) return J({ me: await about(env, u) }); if (op === 'out' && post) { await env.DB.prepare('DELETE FROM sessions WHERE th = ?1').bind(u.th).run(); return J({ ok: true }); }
  if (u.only) return no('This phone is kept to one library. Sign out, then in again, to change that.', 403);
  const done = async () => J({ me: await about(env, u) });
  if (op === 'keys' ? !post : post && /^key(start|add|drop)$/.test(op)) return keys(env, u, op, b, url, device(ua));
  if (op === 'family' && !post && u.owner) { const l = (await env.DB.prepare('SELECT email, 0 AS joined, 0 AS stopped FROM invites WHERE email NOT IN (SELECT email FROM users) UNION ALL SELECT email, 1, stopped FROM users WHERE id <> ?1 ORDER BY email').bind(u.id).all()).results; return J({ list: l.map(x => ({ email: x.email, joined: !!x.joined, stopped: !!x.stopped })) }); }
  if (!post) return null;
  if (op === 'name') { const p = await mine(env, u, b.pid), n = nameOf(b.name); if (!p || !n) return no('Type a first name.'); await env.DB.prepare('UPDATE people SET name = ?2 WHERE id = ?1').bind(p.id, n).run(); return done(); }
  if (op === 'kid') { const n = nameOf(b.name); if (!n) return no('Type a first name.'); const now = Date.now(), r = await env.DB.prepare('INSERT INTO people (id, uid, name, kid, gen, copyat, created) SELECT ?1, ?2, ?3, 1, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM people WHERE uid = ?2 AND kid = 1) < ?7 RETURNING id').bind('p' + rand(8), u.id, n, rand(6), now - 19 * HOUR, now, MAX_KIDS).first(); return r ? J({ me: await about(env, u), id: r.id }) : no(`You can add up to ${MAX_KIDS} children.`); }
  if (op === 'only') { const p = await mine(env, u, b.pid); if (!p) return no('No such person.', 404); await env.DB.prepare('UPDATE sessions SET only = ?2 WHERE th = ?1').bind(u.th, p.id).run(); return J({ me: await about(env, { ...u, only: p.id }) }); }
  if (op === 'others') { await env.DB.prepare('DELETE FROM sessions WHERE uid = ?1 AND th <> ?2').bind(u.id, u.th).run(); return done(); }
  if (op === 'dropkid') { const p = await mine(env, u, b.pid); if (!p || !p.kid) return no('No such person.', 404); await env.DB.batch(wipePerson(env, p.id)); return done(); }
  if (op === 'close') {
    if (mailOf(b.email) !== u.email) return no('Type your email address to confirm.'); const p = (await env.DB.prepare('SELECT id FROM people WHERE uid = ?1').bind(u.id).all()).results;
    await env.DB.batch([...p.flatMap(x => wipePerson(env, x.id)), env.DB.prepare('DELETE FROM sessions WHERE uid = ?1').bind(u.id), env.DB.prepare('DELETE FROM passkeys WHERE uid = ?1').bind(u.id), env.DB.prepare('DELETE FROM logins WHERE email = ?1').bind(u.email), env.DB.prepare('DELETE FROM invites WHERE email = ?1').bind(u.email), env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(u.id)]); return J({ ok: true });
  }
  if (!u.owner) return null; const email = mailOf(b.email);
  if (op === 'invite') { if (!email) return no('That does not look like an email address.'); if (email === u.email) return no('That is your own address.'); await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO invites (email, at) VALUES (?1, ?2)').bind(email, Date.now()), env.DB.prepare('UPDATE users SET stopped = 0 WHERE email = ?1').bind(email)]); return account(env, u, 'family', {}, false); }
  /* stopping someone signs their phones out. Their library is kept, so inviting them again brings it back */
  if (op === 'stop') { if (!email || email === u.email) return no('No such person.', 404); await env.DB.batch([env.DB.prepare('DELETE FROM invites WHERE email = ?1').bind(email), env.DB.prepare('DELETE FROM logins WHERE email = ?1').bind(email), env.DB.prepare('UPDATE users SET stopped = 1 WHERE email = ?1').bind(email), env.DB.prepare('DELETE FROM sessions WHERE uid = (SELECT id FROM users WHERE email = ?1)').bind(email)]); return account(env, u, 'family', {}, false); }
  return null;
}

/* ---------- keeping phones in step ----------
   A phone sends its changes as [record, field, value, time] and gets everyone else's since "cur". Each field is one row, and the newer time wins,
   decided inside the database in one step, so two phones at the same moment cannot lose each other's work. "gen" names this copy of the library:
   if it ever changes (the server lost or replaced it), the phone sends everything again. */
const good = x => Array.isArray(x) && x.length === 4 && typeof x[0] === 'string' && x[0].length <= 300 && ID_OK.test(x[0]) && typeof x[1] === 'string' && FIELD_OK.test(x[1]) && x[2] !== undefined && Number.isSafeInteger(x[3]) && x[3] > 0;
async function sync(env, u, b) {
  const p = await mine(env, u, b.pid), now = Date.now(); if (!p) return no('This library is not yours to open.', 403, { gone: true });
  const cur = Number.isSafeInteger(b.cur) && b.cur > 0 ? b.cur : 0, put = Array.isArray(b.put) ? b.put : []; if ((b.gen && b.gen !== p.gen) || cur > p.seq) return J({ now, gen: p.gen, reset: true });
  if (put.length > PUT || !put.every(good)) return no('Those changes could not be read.'); if (put.some(x => x[3] > now + 120000)) return no('clock', 409, { now });
  const rows = put.map(([id, f, v, t]) => [id, f, JSON.stringify(v), t]); if (rows.some(r => r[2].length > 100000)) return no('Those changes could not be read.');
  const get = 'SELECT id, f, v, t, seq FROM fields WHERE pid = ?1 AND seq > ?2 AND seq < ?3 ORDER BY seq LIMIT ' + (PAGE + 1); let got, top = p.seq;
  if (rows.length) {
    const r = await env.DB.batch([
      env.DB.prepare('UPDATE people SET seq = seq + 1 WHERE id = ?1 RETURNING seq').bind(p.id),
      env.DB.prepare(`INSERT INTO fields (pid, id, f, v, t, seq) SELECT ?1, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]'), (SELECT seq FROM people WHERE id = ?1) FROM json_each(?2) WHERE true
        ON CONFLICT (pid, id, f) DO UPDATE SET v = excluded.v, t = excluded.t, seq = excluded.seq WHERE excluded.t > fields.t OR (excluded.t = fields.t AND excluded.v > fields.v)`).bind(p.id, JSON.stringify(rows)),
      env.DB.prepare(get.replace('?3', '(SELECT seq FROM people WHERE id = ?1)')).bind(p.id, cur)]);
    top = r[0].results[0].seq; got = r[2].results;
  } else got = cur < p.seq ? (await env.DB.prepare(get).bind(p.id, cur, p.seq + 1).all()).results : [];
  /* one send is never cut in half: a full page stops before its last, maybe unfinished, number */
  let more = false; if (got.length > PAGE) { const cut = got[PAGE].seq; got = got.filter(x => x.seq < cut); top = cut - 1; more = true; }
  return J({ now, gen: p.gen, cur: top, more, got: got.map(x => [x.id, x.f, JSON.parse(x.v), x.t]) });
}

/* ---------- the family shelf ----------
   Off until a person, or a child's parent, turns a list on. A row in "shares" means on. What goes out: number, title, author and year of the titles in the
   lists that are on, and which of those lists each one is in. Owned books are a list of their own, off until turned on like the rest, and also say paper,
   ebook or audio. Never ratings, notes, dates, tags, lending, "didn't finish", or a title kept private. */
const NO = "('null', '0', '\"\"', 'false')", quoted = l => l.map(x => `'${x}'`).join(', '), pick = f => `MAX(CASE WHEN f = '${f}' THEN v END)`;
/* the same rules as view() and gone() in lib.js, worked out inside the database so that private things are never even read out of it */
const SHELF = `WITH r AS (SELECT id, ${pick('title')} AS title, ${pick('by')} AS maker, ${pick('year')} AS year, ${pick('added')} AS added, ${pick('status')} AS status, ${pick('priv')} AS priv, ${pick('owned')} AS owned, ${pick('format')} AS fmt, ${pick('del')} AS del, MAX(CASE WHEN f = 'del' THEN t END) AS delt, MAX(CASE WHEN f IN (${quoted(OWN)}) AND v NOT IN ${NO} THEN t END) AS ownt
    FROM fields WHERE pid = ?1 AND id >= 'i:' || ?2 || ':' AND id < 'i:' || ?2 || ';' AND f IN (${quoted(['title', 'by', 'year', 'added', 'priv', 'del', ...OWN])}) GROUP BY id),
  p AS (SELECT DISTINCT json_extract(item, '$') AS item FROM (SELECT ${pick('item')} AS item, ${pick('at')} AS at, ${pick('del')} AS del FROM fields WHERE pid = ?1 AND id >= 'p:i:' || ?2 || ':' AND id < 'p:i:' || ?2 || ';' AND f IN ('item', 'at', 'del') GROUP BY id) WHERE COALESCE(at, 'null') NOT IN ${NO} AND COALESCE(del, 'null') IN ${NO}),
  o AS (SELECT r.*, (?3 AND COALESCE(status, '') = '"now"') AS n, (?4 AND COALESCE(status, '') = '"want"') AS w, (?5 AND p.item IS NOT NULL) AS d, (?6 AND COALESCE(owned, 'null') NOT IN ${NO}) AS h FROM r LEFT JOIN p ON p.item = r.id)
  SELECT id, title, maker, year, n, w, d, h, CASE WHEN h THEN fmt END AS fmt FROM o WHERE (n OR w OR d OR h) AND COALESCE(added, 'null') NOT IN ${NO} AND COALESCE(priv, 'null') IN ${NO} AND (COALESCE(del, 'null') IN ${NO} OR COALESCE(ownt > delt, 0)) ORDER BY CAST(added AS REAL) DESC, id LIMIT 5000`;
const shown = (side, r) => { const fmt = JSON.parse(r.fmt || 'null'); return { ref: r.id.slice(side.length + 3), title: String(JSON.parse(r.title || '""') || ''), by: String(JSON.parse(r.maker || '""') || ''), year: JSON.parse(r.year || 'null') || null, in: [r.n && 'now', r.w && 'want', r.d && 'done', r.h && 'own'].filter(Boolean), ...(fmt ? { format: String(fmt) } : {}) }; };
async function family(env, u, q, b, post) {
  if (post) {
    if (u.only) return no('A parent chooses what is shared from this library.', 403); const p = await mine(env, u, b.pid); if (!p || !SHARES.includes(b.k) || typeof b.on !== 'boolean') return no('That could not be changed.', 404);
    await (b.on ? env.DB.prepare('INSERT OR IGNORE INTO shares (pid, k, at) VALUES (?1, ?2, ?3)').bind(p.id, b.k, Date.now()) : env.DB.prepare('DELETE FROM shares WHERE pid = ?1 AND k = ?2').bind(p.id, b.k)).run();
  } else if (q.get('pid')) {
    /* somebody who shares nothing gets the same answer as somebody who does not exist */
    const pid = q.get('pid'), side = q.get('side') === 'movies' ? 'movies' : 'books', l = (await env.DB.prepare('SELECT p.name, s.k FROM people p JOIN users u ON u.id = p.uid AND u.stopped = 0 JOIN shares s ON s.pid = p.id WHERE p.id = ?1').bind(pid).all()).results; if (!l.length) return no('Nothing is shared here any more.', 404);
    const has = k => (l.some(x => x.k === side + ':' + k) ? 1 : 0), on = SHARES.filter(k => l.some(x => x.k === k)), rows = on.some(k => k.startsWith(side)) ? (await env.DB.prepare(SHELF).bind(pid, side, has('now'), has('want'), has('done'), has('own')).all()).results : [];
    return J({ name: l[0].name, on, items: rows.map(r => shown(side, r)) });
  } else if (q.get('own')) {
    /* Borrow, don't buy: the owned books of everyone who shares that list, and nothing about their other lists */
    const l = (await env.DB.prepare("SELECT p.id, p.name FROM people p JOIN users u ON u.id = p.uid AND u.stopped = 0 JOIN shares s ON s.pid = p.id AND s.k = 'books:own' ORDER BY p.name COLLATE NOCASE, p.created, p.id").all()).results, r = l.length ? await env.DB.batch(l.map(p => env.DB.prepare(SHELF).bind(p.id, 'books', 0, 0, 0, 1))) : [];
    return J({ owners: l.map((p, i) => ({ id: p.id, name: p.name, items: r[i].results.map(x => shown('books', x)) })) });
  }
  const all = (await env.DB.prepare('SELECT p.id, p.name, p.kid, p.uid, s.k FROM people p JOIN users u ON u.id = p.uid AND u.stopped = 0 JOIN shares s ON s.pid = p.id ORDER BY p.name COLLATE NOCASE, p.created, p.id').all()).results, by = new Map();
  for (const x of all) { if (!by.has(x.id)) by.set(x.id, { id: x.id, name: x.name, kid: !!x.kid, on: [] }); by.get(x.id).on.push(x.k); } return J({ people: [...by.values()], can: !u.only });
}

/* ---------- dated copies of a library ---------- */
async function copyNow(env, p, kind) {
  const by = new Map(), at = Date.now(); let id = '', f = '';
  for (;;) { const l = (await env.DB.prepare('SELECT id, f, v FROM fields WHERE pid = ?1 AND (id, f) > (?2, ?3) ORDER BY id, f LIMIT 8000').bind(p.id, id, f).all()).results; for (const x of l) if (x.v !== 'null') { if (!by.has(x.id)) by.set(x.id, {}); by.get(x.id)[x.f] = JSON.parse(x.v); } if (l.length < 8000) break; ({ id, f } = l[l.length - 1]); }
  const recs = [...by].map(([id, v]) => ({ id, v })), n = recs.filter(r => r.id[0] === 'i' && r.v.added && (!r.v.del || r.v.status)).length, text = JSON.stringify(recs), st = [];
  for (let i = 0; i * 400000 < text.length; i++) st.push(env.DB.prepare('INSERT INTO copypart (pid, at, i, d) VALUES (?1, ?2, ?3, ?4)').bind(p.id, at, i, text.slice(i * 400000, (i + 1) * 400000)));
  await env.DB.batch([...st, env.DB.prepare('INSERT INTO copies (pid, at, kind, n) VALUES (?1, ?2, ?3, ?4)').bind(p.id, at, kind, n), env.DB.prepare("UPDATE people SET copyseq = ?2, copyat = CASE WHEN ?3 = 'auto' THEN ?4 ELSE copyat END WHERE id = ?1").bind(p.id, p.seq, kind, at),
    env.DB.prepare("DELETE FROM copies WHERE pid = ?1 AND (kind = 'auto') = (?2 = 'auto') AND at NOT IN (SELECT at FROM copies WHERE pid = ?1 AND (kind = 'auto') = (?2 = 'auto') ORDER BY at DESC LIMIT " + KEEP + ')').bind(p.id, kind), env.DB.prepare('DELETE FROM copypart WHERE pid = ?1 AND at NOT IN (SELECT at FROM copies WHERE pid = ?1)').bind(p.id)]);
  return at;
}
async function copies(env, u, q, b, post) {
  const p = await mine(env, u, post ? b.pid : q.get('pid')); if (!p) return no('This library is not yours to open.', 403);
  if (post) { if (await over(env, 'cp:' + p.id, 20, HOUR)) return no('That is a lot of copies. Try again later.', 429); await copyNow(env, p, b.kind === 'before' ? 'before' : 'hand'); }
  else if (q.get('at')) { const at = +q.get('at'), l = (await env.DB.prepare('SELECT d FROM copypart WHERE pid = ?1 AND at = ?2 ORDER BY i').bind(p.id, at).all()).results; return l.length ? J({ app: 'sagapulse', at, who: p.name, recs: JSON.parse(l.map(x => x.d).join('')) }) : no('That copy is gone.', 404); }
  return J({ list: (await env.DB.prepare('SELECT at, kind, n FROM copies WHERE pid = ?1 ORDER BY at DESC').bind(p.id).all()).results });
}
/* the timer: a copy of one changed library a minute, at most once a day each. Old codes and long unused phones are cleared. */
export async function daily(env) {
  const now = Date.now(), p = await env.DB.prepare('SELECT * FROM people WHERE seq > copyseq AND copyat < ?1 ORDER BY copyat LIMIT 1').bind(now - 20 * HOUR).first(); if (p) await copyNow(env, p, 'auto');
  await env.DB.batch([env.DB.prepare('DELETE FROM logins WHERE exp < ?1').bind(now), env.DB.prepare('DELETE FROM challenges WHERE exp < ?1').bind(now), env.DB.prepare('DELETE FROM tries WHERE till < ?1').bind(now), env.DB.prepare('DELETE FROM sessions WHERE last < ?1').bind(now - IDLE_DAYS * DAY)]);
}

/* every question about accounts and libraries. Gives back { o, status }, or null when it is not one of these. "out" is true when nobody is signed in. */
export async function accounts(env, request, p, url, o) { return /^(auth|me)(\/|$)|^(sync|copies|family)$/.test(p) ? await answer(env, request, p, url, o) || no('There is nothing here.', 404) : null; }
async function answer(env, request, p, url, { boss, sign }) {
  const post = request.method === 'POST', kind = /^(auth|me)(?:\/(\w+))?$|^(sync|copies|family)$/.exec(p); if (!kind) return null; let b = {};
  if (post) { const t = await request.text(); if (t.length > 3e6) return no('That is too much at once.', 413); try { b = JSON.parse(t || '{}') || {}; } catch (e) { return no('That could not be read.'); } }
  if (kind[1] === 'auth') { if (!post) return null; const ip = request.headers.get('CF-Connecting-IP') || 'x', ua = request.headers.get('User-Agent') || ''; if (/^pk(start|finish)$/.test(kind[2])) { const f = await faceIn(env, kind[2], b, url, ip); return f.r || newPhone(env, f.uid, ua); } return kind[2] === 'start' ? start(env, b, ip, boss, sign) : kind[2] === 'verify' ? verify(env, b, ip, ua, sign) : null; }
  const u = await who(env, request); if (!u) return no('Please sign in again.', 401, { out: true });
  if (kind[1] === 'me') return account(env, u, kind[2] || '', b, post, url, request.headers.get('User-Agent') || ''); if (kind[3] === 'copies') return copies(env, u, url.searchParams, b, post); if (kind[3] === 'family') return family(env, u, url.searchParams, b, post); return post ? sync(env, u, b) : null;
}
