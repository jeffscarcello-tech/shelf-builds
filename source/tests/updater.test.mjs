// The updater with two sites: each database gets only its own folder's build, and a missing live folder never holds the test site back.
import { makeD1, fakeWorld, updater, checker } from './harness.mjs'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ok = checker(), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), text = fs.readFileSync(path.join(root, 'live/app.json'), 'utf8'), name = fs.readFileSync(path.join(root, 'live/build.txt'), 'utf8').trim(), as = b => ({ b, t: text.replaceAll(name, b) });
const T = as('sp-20990101a'), L = as('sp-20980101a'), files = (t, l) => ({ ...(t && { 'test/build.txt': t.b + '\n', 'test/app.json': t.t }), ...(l && { 'live/build.txt': l.b + '\n', 'live/app.json': l.t }) });
const meta = (db, k) => db.prepare('SELECT v FROM appmeta WHERE k = ?1').bind(k).first().then(r => r && r.v), run = async env => { const w = []; await updater.scheduled({}, env, { waitUntil: p => w.push(p) }); await Promise.all(w); };
const env = { TEST_DB: makeD1(), LIVE_DB: makeD1() };
fakeWorld(files(T, null)); await run(env); ok(await meta(env.TEST_DB, 'ghbuild') === T.b, 'test installs without a live folder'); ok(!await meta(env.LIVE_DB, 'ghbuild') && /nothing_to_install/.test(await meta(env.LIVE_DB, 'ghlast')), 'live stays empty');
fakeWorld(files(T, L)); await run(env); ok(await meta(env.TEST_DB, 'ghbuild') === T.b, 'test keeps its own build'); ok(await meta(env.LIVE_DB, 'ghbuild') === L.b, 'live gets the live build');
const N = as('sp-20990102a'); fakeWorld(files(N, L)); await run(env); ok(await meta(env.TEST_DB, 'ghbuild') === N.b && await meta(env.LIVE_DB, 'ghbuild') === L.b, 'a new test build leaves live alone');
const page = await (await updater.fetch(new Request('https://x/'), env, {})).json(); ok(page.sites.live.installed === L.b && page.sites.test.installed === N.b, 'the status page shows both');
ok.end('Updater');
