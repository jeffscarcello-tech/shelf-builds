/* Sign in with Face ID, Touch ID, a fingerprint or Windows Hello (a passkey). The device keeps the private key and does the face check. Here is only the
   public key, and a challenge used once for every sign-in. A passkey works on this exact web address only, so a new address means turning it on again.
   Emailed codes always keep working. The checks come from CrankPulse, where they are tested and in use. */
import { J, no, over, sha } from './accounts.js';
const MAX = 10, MINUTES = 5;
export const PASS_TABLES = [
  'CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, uid TEXT NOT NULL, k TEXT NOT NULL, cnt INTEGER NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, last INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS passkeys_uid ON passkeys (uid)',
  'CREATE TABLE IF NOT EXISTS challenges (ch TEXT PRIMARY KEY, kind TEXT NOT NULL, uid TEXT NOT NULL, exp INTEGER NOT NULL)'
];
const enc = s => new TextEncoder().encode(s), b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), digest = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const unb = s => { if (typeof s !== 'string' || !/^[A-Za-z0-9_-]{1,8000}$/.test(s)) throw new Error('b64'); return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); };
const sameBytes = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
/* the small part of CBOR that passkeys use. Gives [value, next position] */
function cbor(b, o, depth) {
  if (o >= b.length || depth > 6) throw new Error('cbor'); const major = b[o] >> 5, low = b[o] & 31; let n = low; o++;
  if (low >= 24) { const k = { 24: 1, 25: 2, 26: 4 }[low]; if (!k || o + k > b.length) throw new Error('cbor'); n = 0; for (let i = 0; i < k; i++) n = n * 256 + b[o++]; }
  if (major === 0) return [n, o]; if (major === 1) return [-1 - n, o];
  if (major === 2 || major === 3) { if (o + n > b.length) throw new Error('cbor'); const v = b.slice(o, o + n); return [major === 2 ? v : new TextDecoder().decode(v), o + n]; }
  if (major === 4) { const a = []; for (let i = 0; i < n; i++) { const r = cbor(b, o, depth + 1); a.push(r[0]); o = r[1]; } return [a, o]; }
  if (major === 5) { const m = new Map(); for (let i = 0; i < n; i++) { const k = cbor(b, o, depth + 1), v = cbor(b, k[1], depth + 1); m.set(k[0], v[0]); o = v[1]; } return [m, o]; }
  if (major === 7 && low < 24) return [null, o]; throw new Error('cbor');
}
async function challenge(env, kind, uid) { const ch = b64u(crypto.getRandomValues(new Uint8Array(32))); await env.DB.prepare('INSERT INTO challenges (ch, kind, uid, exp) VALUES (?1, ?2, ?3, ?4)').bind(await sha('pk:' + ch), kind, uid, Date.now() + MINUTES * 60000).run(); return ch; }
/* what the browser signed: the right kind, our own address, and a challenge we gave out, used once */
async function client(env, url, cdj, kind, uid) {
  const c = JSON.parse(new TextDecoder().decode(cdj)); if (c.type !== 'webauthn.' + kind || c.origin !== url.origin || c.crossOrigin === true || typeof c.challenge !== 'string') throw new Error('client');
  if (!await env.DB.prepare('DELETE FROM challenges WHERE ch = ?1 AND kind = ?2 AND uid = ?3 AND exp > ?4 RETURNING ch').bind(await sha('pk:' + c.challenge), kind, uid, Date.now()).first()) throw new Error('challenge');
}
/* the device's part: made for this address, by a person (1) who passed the face, finger or passcode check (4) */
async function device(ad, url) { if (ad.length < 37 || !sameBytes(ad.slice(0, 32), await digest(enc(url.hostname))) || (ad[32] & 5) !== 5) throw new Error('authdata'); return { flags: ad[32], count: ((ad[33] << 24) | (ad[34] << 16) | (ad[35] << 8) | ad[36]) >>> 0 }; }
function publicKey(k) {
  if (!(k instanceof Map)) throw new Error('key'); const by = (v, n) => { if (!(v instanceof Uint8Array) || (n ? v.length !== n : v.length < 256 || v.length > 512)) throw new Error('key'); return b64u(v); };
  if (k.get(1) === 2 && k.get(3) === -7 && k.get(-1) === 1) return { kty: 'EC', crv: 'P-256', x: by(k.get(-2), 32), y: by(k.get(-3), 32) };
  if (k.get(1) === 3 && k.get(3) === -257 && k.get(-2) instanceof Uint8Array && k.get(-2).length <= 4) return { kty: 'RSA', n: by(k.get(-1)), e: b64u(k.get(-2)) }; throw new Error('key');
}
const load = k => crypto.subtle.importKey('jwk', k, k.kty === 'EC' ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
/* a phone's signature is two numbers in DER. The check here wants them as 64 plain bytes */
function plain(d) {
  const out = new Uint8Array(64); let o = 2; if (d[0] !== 0x30 || d[1] !== d.length - 2) throw new Error('der');
  for (const at of [32, 64]) { if (d[o] !== 2) throw new Error('der'); const n = d[o + 1]; let v = d.slice(o + 2, o + 2 + n); if (!n || v.length !== n) throw new Error('der'); o += 2 + n; while (v.length > 32 && v[0] === 0) v = v.slice(1); if (v.length > 32) throw new Error('der'); out.set(v, at - v.length); }
  if (o !== d.length) throw new Error('der'); return out;
}
const BAD = 'That did not work. Try again, or use an emailed code.';
/* signing in. Gives { uid } when the answer is right, or { r } to send back */
export async function faceIn(env, op, b, url, ip) {
  if (await over(env, 'pk:' + ip, 120, 3600000)) return { r: no('Too many tries. Wait an hour, or use an emailed code.', 429) }; if (op === 'pkstart') return { r: J({ challenge: await challenge(env, 'get', ''), rpId: url.hostname }) }; let row, count;
  try {
    const cdj = unb(b.cdj), ad = unb(b.ad), sig = unb(b.sig); unb(b.id); await client(env, url, cdj, 'get', ''); count = (await device(ad, url)).count;
    row = await env.DB.prepare('SELECT p.id, p.k, p.cnt, u.id AS uid FROM passkeys p JOIN users u ON u.id = p.uid WHERE p.id = ?1 AND u.stopped = 0').bind(b.id).first(); if (!row) return { r: no('That one was removed, or no longer works here. Use an emailed code.', 400) };
    if (b.uh && new TextDecoder().decode(unb(b.uh)) !== row.uid) throw new Error('user'); const k = JSON.parse(row.k), h = await digest(cdj), data = new Uint8Array(ad.length + 32); data.set(ad); data.set(h, ad.length);
    if (!await crypto.subtle.verify(k.kty === 'EC' ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5', await load(k), k.kty === 'EC' ? plain(sig) : sig, data) || ((count || row.cnt) && count <= row.cnt)) throw new Error('signature');   // a counter that does not grow means a copied key (Apple's stay at 0)
  } catch (e) { return { r: no(BAD) }; }
  await env.DB.prepare('UPDATE passkeys SET cnt = ?2, last = ?3 WHERE id = ?1').bind(row.id, count, Date.now()).run(); return { uid: row.uid };
}
/* the signed-in part: keys (list), keystart, keyadd, keydrop */
export async function keys(env, u, op, b, url, name) {
  const all = async () => (await env.DB.prepare('SELECT id, name, at, last FROM passkeys WHERE uid = ?1 ORDER BY at').bind(u.id).all()).results, list = async () => J({ list: await all() }); if (op === 'keys') return list();
  if (await over(env, 'pu:' + u.id, 40, 3600000)) return no('Too many tries. Wait an hour.', 429); if (op === 'keydrop') { await env.DB.prepare('DELETE FROM passkeys WHERE id = ?1 AND uid = ?2').bind(String(b.id || ''), u.id).run(); return list(); }
  const have = await all(); if (have.length >= MAX) return no('That is the most one account can have. Remove an old one first.');
  if (op === 'keystart') return J({ challenge: await challenge(env, 'create', u.id), rpId: url.hostname, uh: b64u(enc(u.id)), email: u.email, have: have.map(p => p.id) });
  let id, k, count;
  try {
    const cdj = unb(b.cdj), ao = unb(b.ao); await client(env, url, cdj, 'create', u.id); const m = cbor(ao, 0, 0)[0], ad = m instanceof Map && m.get('authData'); if (!(ad instanceof Uint8Array)) throw new Error('attestation');
    const a = await device(ad, url); if (!(a.flags & 0x40) || ad.length < 56) throw new Error('no key'); const n = (ad[53] << 8) | ad[54]; if (!n || n > 1023 || 55 + n >= ad.length) throw new Error('id');
    id = b64u(ad.slice(55, 55 + n)); if (id !== b.id) throw new Error('id'); k = publicKey(cbor(ad, 55 + n, 0)[0]); await load(k); count = a.count;
  } catch (e) { return no(BAD); }
  return await env.DB.prepare('INSERT INTO passkeys (id, uid, k, cnt, name, at, last) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0) ON CONFLICT(id) DO NOTHING RETURNING id').bind(id, u.id, JSON.stringify(k), count, name, Date.now()).first() ? list() : no(BAD);
}
