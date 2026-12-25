/* Signing in, whose library is open, keeping it in step, and copies. The screens and helpers of app.js come in through "ui". */
function makeAccount(ui) {
  const { $, esc, mem, plural, toast, sheet, shut, btn, text, lst, form, open, draw, refresh, Trouble } = ui, json = k => { try { return JSON.parse(mem.get(k) || 'null'); } catch (e) { return null; } };
  let key = mem.get('key'), pass = mem.get('pass'), me = json('me'), who = me ? mem.get('who') || '' : '', ss = 'ok', why = '', boxes = [], fam = null, cop = null, faces = null, SI = { step: 'email', email: '', pw: '', shown: '', err: '', busy: false };
  const store = openStore(who), one = () => me && me.people.find(p => p.id === who), call = p => (p && p.name) || 'Me', setMe = m => { me = m; mem.set('me', m && JSON.stringify(m)); }, setKey = k => { key = k; mem.set('key', k); };
  let writes = Promise.resolve(); const track = p => { writes = Promise.all([writes, p.catch(() => {})]); return p; };   // so nothing is cut off when the page is loaded again
  async function ask(path, body, k = key) {
    let r; try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined, headers: k ? { Authorization: 'Bearer ' + k } : {}, body: body && JSON.stringify(body) }); } catch (e) { throw new Trouble('No signal. Try again when you have some.'); }
    return { status: r.status, d: await r.json().catch(() => ({ error: 'The server sent something odd. Try again.' })) };
  }
  /* the same, for buttons: gives the answer, or throws the server's own words */
  async function need(path, body, k) { const { status, d } = await ask(path, body, k); if (status === 401 && d.out) lost(); if (status !== 200) throw new Trouble(d.error || 'Something went wrong. Try again.'); if (d.me) setMe(d.me); return d; }
  function lost() { if (!key) return; setKey(null); ss = 'out'; refresh(); }
  const later = async p => { await writes; mem.set('who', p); location.reload(); };

  /* ---------- keeping in step ---------- */
  let sy = null, soon = 0;
  const syncFor = (lib, pid, st, on = {}) => makeSync({ lib, pid, ask: b => ask('sync', b), save: l => track(st.join(l)), over: l => track(st.put('mine', l)), ...on });
  let settled = ''; function state(s, err) { const first = s !== 'busy' && s !== settled; if (s !== 'busy') settled = s; ss = s; why = err || ''; if (s === 'out') { setKey(null); refresh(); } else if (s === 'gone') gone(); else if (first) { const p = ui.page().p; if (p === 'home' || p === 'library' || p === 'series') refresh(); } paint(); }
  const paint = () => { if ($('sync')) $('sync').textContent = line(); };
  const run = () => (sy && key ? sy.run() : Promise.resolve({ status: -1 }));
  const nudge = () => { if (!sy || !key) return; clearTimeout(soon); soon = setTimeout(run, 1200); paint(); };
  function line() {
    if (!me) return 'Saved on this phone only.'; const n = ui.lib.waiting(), w = plural(n, 'change'); if (!key || ss === 'out') return 'This phone is signed out. ' + (n ? w + ' not saved to your account yet.' : 'Your library is still here.');
    if (ss === 'busy') return 'Saving.'; if (ss === 'wait') return n ? w + ' waiting for signal.' : 'No signal. Everything up to now is saved.'; if (ss === 'bad') return why; return n ? w + ' to save.' : 'Everything is saved to your account.';
  }
  /* this library was deleted from another phone, or this phone is no longer allowed in */
  async function gone() { try { await need('me'); } catch (e) { return; } if (one()) return; await store.drop(); later(me.people[0].id); }
  /* changes made in another person's library on this phone are sent too, without opening it */
  async function others(then) {
    let left = 0; for (const p of me ? me.people : []) { if (p.id === who) continue; const st = openStore(p.id); try { const l = await st.all('mine'), lib = makeLib(); lib.merge(l.filter(r => r.id[0] !== '~')); if (lib.waiting()) { const x = syncFor(lib, p.id, st); x.load(l.find(r => r.id === '~sync')); if (key) await x.run(); left += lib.waiting(); } } catch (e) {} await writes; await st.close(); } if (then) then(left); return left;
  }
  async function begin(sync) {   // after the library has been read from the phone
    if (!me || !who) return; sy = syncFor(ui.lib, who, store, { state, changed: () => { refresh(); ui.fill(); } }); sy.load(sync); if (!key) { ss = 'out'; return; }
    await run(); others(); need('me').then(() => { if (one()) refresh(); else gone(); offer(); }).catch(() => {}); setInterval(() => { if (!document.hidden) run(); }, 45000);
  }

  /* ---------- signing in ---------- */
  const half = () => !!me && !who;   // the code was right, but the name or the old books were not answered yet
  const pending = () => { const c = json('code'); return c && Date.now() - c.at < 10 * 60000 ? c : null; };
  const field = (id, label, more) => `<label for="${id}">${label}</label><input class="field" id="${id}" ${more}>`, wrong = () => (SI.err ? `<p class="err" role="alert" style="margin-top:10px">${esc(SI.err)}</p>` : ''), go = t => `<button class="btn pri" id="sib"${SI.busy ? ' disabled' : ''}>${SI.busy ? 'One moment' : t}</button>`;
  const STEPS = {
    email: () => `<form class="card" id="sif"><h2>Sign in with your email</h2><p class="dim">Your library is then saved to your account, and shows on all your phones. There is no password to remember: you get a code by email.</p>${field('sie', 'Email', `type="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="200" required value="${esc(SI.email)}"`)}${SI.pw ? `<p class="dim" style="margin-top:14px">${SI.pw === 'first' ? 'This is the very first sign-in, so it' : 'Email is not working right now, so signing in'} needs the password you chose in Cloudflare (ADMIN_PASSWORD).</p>${field('sip', 'Password', 'type="password" autocomplete="current-password" required')}` : ''}${wrong()}${go('Get my code')}</form><div id="fib"${Face.can ? '' : ' hidden'}>${btn('facein', 'Sign in with ' + Face.NAME, { off: SI.busy })}</div>`,
    code: () => `<form class="card" id="sif"><h2>Type your code</h2>${SI.shown ? `<p>The email could not go out, so here is your code:</p><p class="big" id="shown">${esc(SI.shown)}</p>` : `<p class="dim">If ${esc(SI.email)} is on the family list, a code is on its way. It can take a minute. Look in Junk too.</p>`}${field('sic', 'Code', 'inputmode="numeric" autocomplete="one-time-code" maxlength="7" required')}${wrong()}${go('Sign in')}</form>${btn('sagain', 'Send a new code')}${btn('sother', 'Use a different email')}`,
    name: () => `<form class="card" id="sif"><h2>What is your first name?</h2><p class="dim">It shows whose library is open.</p>${field('sin', 'First name', 'autocomplete="given-name" maxlength="30" required')}${wrong()}${go('Continue')}</form>`,
    old: () => `<section class="card"><h2>Books already on this phone</h2><p>This phone has ${esc(SI.old)} from before you signed in. ${me.people.length > 1 ? 'Whose are they?' : 'Add them to your library?'}</p>${wrong()}${me.people.map((p, i) => btn('sold', me.people.length > 1 ? call(p) : 'Yes, add them', { c: i ? '' : 'pri', v: p.id, off: SI.busy })).join('')}${btn('sleave', 'Leave them out', { off: SI.busy })}<p class="sm dim" style="margin-top:10px">Left out, they stay on this phone, and show again when you sign out.</p></section>`
  };
  const oldOnes = async () => { const st = openStore(''), l = await st.all('mine').catch(() => []); await st.close(); return l.filter(r => r.id[0] !== '~'); };
  const contents = (l, zero) => { const b = l.all('books').length, m = l.all('movies').length, s = l.allSeries('books').length + l.allSeries('movies').length, a = [b || (zero && !m) ? plural(b, 'book') : '', m ? plural(m, 'movie') : '', s ? plural(s, 'series') : ''].filter(Boolean); return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || ''; };
  async function next() {   // what is still to be asked after the code
    SI.err = ''; SI.busy = false; if (!me.people[0].name && !me.only) { SI.step = 'name'; return draw(); } await writes; const l = makeLib(); l.merge(await oldOnes()); SI.old = contents(l); if (SI.old) { SI.step = 'old'; return draw(); } finish();
  }
  function finish(p) { const was = mem.get('last'); later(p || (me.people.some(x => x.id === was) ? was : me.people[0].id)); }
  const busy = async fn => { SI.busy = true; SI.err = ''; draw(); try { await fn(); } catch (e) { SI.err = e instanceof Trouble ? e.message : 'Something went wrong. Try again.'; if (!(e instanceof Trouble)) console.error(e); } SI.busy = false; if (ui.page().p === 'signin') draw(); };
  async function getCode() {
    if (SI.pwd) { const d = await need('in', { pw: SI.pwd }, null); pass = d.pass; mem.set('pass', pass); SI.pwd = ''; } const d = await need('auth/start', { email: SI.email }, pass);
    if (d.password) { SI.pw = d.password; pass = null; return; } SI.pw = ''; SI.shown = d.code || ''; SI.step = 'code'; mem.set('code', JSON.stringify({ email: SI.email, at: Date.now() }));
  }
  async function useCode(code) { const { status, d } = await ask('auth/verify', { email: SI.email, code }, null); if (status !== 200) { if (d.old) mem.set('code', null); throw new Trouble(d.error || 'Something went wrong. Try again.'); } await signedIn(d); }
  async function signedIn(d) { mem.set('code', null); if (me && who) mem.set('last', who); setKey(d.key); setMe(d.me); mem.set('who', null); await next(); }
  /* asked once on each phone, when the account has no Face ID yet */
  async function offer() { if (!key || !me || me.only || me.face !== 0 || mem.get('faceask') || !await Face.ready || !$('sheet').hidden || ui.page().p !== 'home') return; mem.set('faceask', '1'); $('toast').innerHTML = ''; sheet(`<h3 id="sh">Use ${Face.NAME} next time?</h3><p>Then you can sign in without an emailed code.</p><p class="dim">The check happens on your device. SagaPulse never sees your face or finger. Emailed codes keep working.</p>${btn('faceon', 'Turn it on', { c: 'pri' })}${btn('shut', 'Not now')}`); }
  const faceTry = async (fn, none) => { try { return await fn(); } catch (e) { if (e instanceof Trouble) throw e; if (!(e instanceof DOMException) && e.name !== 'NotAllowedError') console.error(e); throw new Trouble(Face.words(e, none)); } };
  function wire() {   // after a page is drawn
    if ($('fib') && !Face.can) Face.ready.then(y => { if (y && $('fib')) $('fib').hidden = false; });
    if ($('sif')) $('sif').onsubmit = e => { e.preventDefault(); if (SI.busy) return; const v = i => ($(i) ? $(i).value.trim() : ''); if (SI.step === 'email') { SI.email = v('sie'); SI.pwd = $('sip') ? $('sip').value : ''; busy(getCode); } else if (SI.step === 'code') { const c = v('sic'); busy(() => useCode(c)); } else { const n = v('sin'); if (n) busy(async () => { await need('me/name', { pid: me.people[0].id, name: n }); await next(); }); } };
    if ($('sic')) $('sic').oninput = e => { if (/^\d{3}\s?\d{3}$/.test(e.target.value.trim())) $('sif').requestSubmit(); };
    if ($('cpf')) $('cpf').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) fromFile(f); };
  }
  const start = () => { if (me && !who) { if (key) { next(); return true; } setMe(null); return false; } const c = !me && pending(); if (c) { SI.step = 'code'; SI.email = c.email; return true; } return false; };   // the phone closed the app while the code was being fetched

  /* ---------- pages ---------- */
  const when = t => new Date(t).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), face = p => `<span class="ib" aria-hidden="true">${esc((call(p)[0] || '?').toUpperCase())}</span>`;
  const people = pick => lst(me.people.map(p => `<li class="it"><button class="go" data-a="${pick || p.id !== who ? 'who' : 'person'}" data-v="${esc(p.id)}">${face(p)}${text(call(p), p.id === who ? '<span class="nx">Open now</span>' : p.kid ? 'Child' : 'You')}</button>${pick ? '' : `<button class="ib" data-a="person" data-v="${esc(p.id)}" aria-label="Change ${esc(call(p))}">⋯</button>`}</li>`));
  const PAGES = {
    signin: () => STEPS[SI.step](),
    people() {
      if (!me) return ''; if (me.only) return `<section class="card"><h2>${esc(call(one()))}'s phone</h2><p>This phone is kept to ${esc(call(one()))}'s library. To change that, sign out and sign in again.</p></section>`; if (me.owner && !fam) loadFam();
      return `<section class="card"><h2>Libraries on this account</h2><p class="dim">Tap a name to open that library. They never mix. What each one shares is up to you, on the family shelf.</p>${people()}</section>${btn('kid', 'Add a child')}` + (me.owner ? `<section class="card" style="margin-top:12px"><h2>Family with their own email</h2><p class="dim">Each one signs in with their own email. Nobody else can see their library, not even you, apart from what they put on the family shelf themselves.</p>${fam && fam.length ? lst(fam.map(f => `<li class="it"><button class="go" data-a="relative" data-v="${esc(f.email)}">${text(f.email, f.stopped ? 'Stopped' : f.joined ? 'Signed in' : 'Invited, not signed in yet')}<span class="nx" aria-hidden="true">›</span></button></li>`)) : ''}${btn('invite', 'Invite someone')}</section>` : '')
        + `<section class="card"${me.owner ? '' : ' style="margin-top:12px"'}><h2>Phones</h2><p>${me.phones === 1 ? 'Only this phone is' : me.phones + ' phones and computers are'} signed in to this account.</p>${me.phones > 1 ? btn('othersout', 'Sign out all the others') : ''}${btn('close', 'Delete my account', { c: 'bad' })}</section>`;
    },
    face() {
      if (!me || me.only) return ''; if (key && !faces) loadFaces(); const day = t => new Date(t).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
      return `<section class="card"><h2>Sign in with ${Face.NAME}</h2><p class="dim">The check happens on your device. SagaPulse never sees your face or finger. Emailed codes always keep working.</p>${faces && faces.length ? lst(faces.map(f => `<li class="it"><span class="go">${text(f.name, `Added ${day(f.at)}${f.last ? ', used ' + day(f.last) : ''}`)}</span>${btn('facedrop', 'Remove', { v: f.id, c: 'side' })}</li>`)) : `<p id="facemsg" style="margin-top:8px">${faces ? 'It is off.' : key ? 'Loading.' : 'Sign in to change this.'}</p>`}${Face.can ? btn('faceon', 'Turn it on for this device', { c: faces && faces.length ? '' : 'pri', off: !key }) : '<p style="margin-top:12px">This browser or device cannot do it. On an iPhone, use Safari or the Home Screen app.</p>'}</section>${faces && faces.length ? '<p class="sm dim">On Apple devices, one covers every device that shares your passwords.</p>' : ''}`;
    },
    backup() {
      if (me && key && !cop) loadCop(); const K = { auto: 'Made by itself', hand: 'Made by you', before: 'From just before going back' };
      return (me ? `<section class="card"><h2>Copies in your account</h2><p class="dim">A copy is made each day something changes. The newest 10 are kept, and 10 of your own.</p>${cop && cop.length ? lst(cop.map(c => `<li class="it"><button class="go" data-a="copy" data-v="${c.at}">${text(when(c.at), `${plural(c.n, 'title')}. ${K[c.kind] || ''}`)}<span class="nx" aria-hidden="true">›</span></button></li>`)) : `<p id="copmsg" style="margin-top:8px">${cop ? 'No copies yet.' : key ? 'Loading.' : 'Sign in to see them.'}</p>`}${btn('copynow', 'Make a copy now', { c: 'pri', off: !key })}</section>` : '')
        + `<section class="card"><h2>A copy in a file</h2><p class="dim">Holds everything in ${me ? esc(call(one())) + "'s" : 'your'} library: ticks, dates, ratings, notes, tags and series.</p>${btn('tofile', 'Save a file')}${btn('pickfile', 'Open a saved file')}<input type="file" id="cpf" accept=".json,application/json" hidden></section>`;
    }
  };
  const card = () => (half() ? banner() : !me ? `<section class="card"><h2>Your account</h2><p>Sign in to back up your library and see it on all your phones.</p><p id="sync" class="dim">${esc(line())}</p>${btn('signin', 'Sign in', { c: 'pri' })}${btn('go', 'Copies in a file', { v: 'backup' })}</section>`
    : `<section class="card"><h2>${esc(call(one()))}</h2>${me.email ? `<p class="dim">${esc(me.email)}</p>` : ''}<p id="sync" role="status">${esc(line())}</p>${key ? '' : btn('signin', 'Sign in again', { c: 'pri' })}${btn('go', me.only ? 'This phone' : 'People and phones', { v: 'people' })}${key ? btn('family', 'Family shelf') : ''}${key && !me.only && (Face.can || me.face) ? btn('go', 'Sign in with ' + Face.NAME, { v: 'face' }) : ''}${btn('go', 'Backup and restore', { v: 'backup' })}${btn('signout', 'Sign out')}</section>`);
  /* the note on Home: only when something is needed */
  function banner() {
    if (half()) return `<section class="card"><h2>Finish signing in</h2>${btn('signin', 'Carry on', { c: 'pri' })}</section>`; if (!me) return `<section class="card"><h2>Keep your library safe</h2><p class="dim">It is only on this phone. Sign in, and it is backed up and on all your phones.</p>${btn('signin', 'Sign in')}</section>`; if (!key || ss === 'out') return `<section class="card"><h2>This phone was signed out</h2><p>${esc(line())}</p>${btn('signin', 'Sign in again')}</section>`;
    return ui.lib.waiting() && sy && sy.at && Date.now() - sy.at > 3 * 864e5 ? `<section class="card"><h2>Not saved for a while</h2><p>Your account has nothing from this phone since ${esc(when(sy.at))}. ${esc(line())}</p>${btn('syncnow', 'Try now')}</section>` : '';
  }
  const loading = () => (me && who && key && !(sy && sy.at) ? ui.empty('Getting your library', ss === 'wait' ? 'No signal yet. It comes as soon as there is some.' : ss === 'bad' ? why : 'This takes a few seconds the first time.') : '');
  const chip = () => (me && me.people.length > 1 ? `<button class="ib" data-a="whose" aria-label="${esc(call(one()))}'s library is open. Change">${esc((call(one())[0] || '?').toUpperCase())}</button>` : '');
  const loadFam = async () => { fam = []; try { fam = (await need('me/family')).list; if (ui.page().p === 'people') refresh(); } catch (e) { toast(e.message); } }, loadCop = async () => { cop = []; try { cop = (await need('copies?pid=' + who)).list; if (ui.page().p === 'backup') refresh(); } catch (e) { cop = null; if ($('copmsg')) $('copmsg').textContent = e.message; } };
  const loadFaces = async () => { faces = []; try { faces = (await need('me/keys')).list; if (ui.page().p === 'face') refresh(); } catch (e) { faces = null; if ($('facemsg')) $('facemsg').textContent = e.message; } };
  Face.ready.then(y => { if (y && ui.page() && ui.page().p === 'settings') refresh(); });
  const tryIt = async (fn, done) => { try { await fn(); if (done) toast(done); } catch (e) { if (!(e instanceof Trouble)) console.error(e); toast(e instanceof Trouble ? e.message : 'Something went wrong. Try again.', null, 5000); } draw(); };

  /* ---------- copies ---------- */
  function preview(raw, title) {
    const c = readCopy(raw); if (!c) return toast('That is not a SagaPulse copy.', null, 5000); boxes = c.recs; const l = openCopy(c.recs);
    sheet(`<h3 id="sh">${esc(title || (c.at ? 'Copy from ' + when(c.at) : 'Saved copy'))}</h3><p>${c.who && !title ? '' : c.who ? esc(c.who) + "'s library. " : ''}It has ${esc(contents(l, true))}. ${me ? esc(call(one())) + "'s library" : 'Your library'} now has ${esc(contents(ui.lib, true))}.</p>${btn('back1', 'Bring back what is missing', { c: 'pri' })}${btn('back2', 'Go back to this copy')}<p class="sm dim" style="margin:12px 0 0">Bringing back only adds. Going back also takes away everything added or changed since.</p>`);
  }
  async function restore(all) {
    const l = boxes; shut(); if (key) { toast('One moment.', null, 20000); await run(); await ask('copies', { pid: who, kind: 'before' }).catch(() => {}); cop = null; }
    const n = ui.lib.all('books').length + ui.lib.all('movies').length, undo = ui.act(null, () => ui.lib.restore(l, all)), more = ui.lib.all('books').length + ui.lib.all('movies').length - n;
    toast(all ? 'Your library is back to that copy' : more ? `Brought back ${plural(more, 'title')}` : 'No titles were missing', all || more ? () => { undo(); draw(); toast('Undone'); } : null, 12000);
  }
  async function fromFile(f) { if (f.size > 3e7) return toast('That file is too big to be a SagaPulse copy.', null, 5000); let o = null; try { o = JSON.parse(await f.text()); } catch (e) {} preview(o, o && o.at ? 'File from ' + when(+o.at) : 'Saved file'); }
  async function toFile() {
    await give('', 'json', JSON.stringify({ app: 'sagapulse', at: Date.now(), who: me ? call(one()) : '', recs: ui.lib.copy() }), 'application/json');
  }
  /* hands over a file: the share sheet on a phone, a download on a computer */
  async function give(what, ext, body, type) {
    const n = `SagaPulse-${(call(one()).normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '') || 'library')}-${what}${ui.today()}.${ext}`, f = new File([body], n, { type });
    try { if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Saved ' + n, null, 5000);
  }

  /* ---------- buttons ---------- */
  const A = {
    signin() { shut(); if (half() && key) { open('signin'); return void next(); } SI = { ...SI, step: 'email', email: SI.email || (me && me.email) || '', err: '', pw: '', shown: '', busy: false }; open('signin'); },
    facein() { busy(async () => { await signedIn(await faceTry(() => Face.use(need), 'Not signed in. If you have not turned this on yet, use an emailed code first.')); }); },
    faceon() { shut(); tryIt(async () => { faces = (await faceTry(() => Face.add(need), 'Not turned on.')).list; setMe({ ...me, face: faces.length }); mem.set('faceask', '1'); }, `On. Next time, sign in with ${Face.NAME}`); },
    facedrop(v) { tryIt(async () => { faces = (await need('me/keydrop', { id: v })).list; setMe({ ...me, face: faces.length }); }, 'Removed. You can delete it from your saved passwords too'); },
    sagain() { SI.shown = ''; if (pass || !SI.pw) busy(async () => { await getCode(); toast('A new code is on its way'); }); }, sother() { mem.set('code', null); SI.step = 'email'; SI.shown = SI.err = ''; draw(); },
    /* move the library from before signing in. It is only taken away after every record is seen in its new place */
    sold(v) { busy(async () => { const l = (await oldOnes()).map(r => ({ ...r, s: {} })), a = openStore(''), b = openStore(v); await b.join(l); const have = new Set((await b.all('mine')).map(r => r.id)); if (!l.every(r => have.has(r.id))) throw new Trouble('This phone could not save that. Free up some space, then try again.'); await b.put('out', await a.all('out')); await a.clear('mine'); await a.clear('out'); await a.close(); await b.close(); finish(v); }); }, sleave() { finish(); },
    async signout() {
      let n = ui.lib.waiting(); if (key) { toast('One moment.', null, 20000); await run(); n = ui.lib.waiting(); } n += await others(); $('toast').innerHTML = '';
      sheet(`<h3 id="sh">Sign out?</h3><p>${n ? `<span class="note">${plural(n, 'change')} ${n === 1 ? 'is' : 'are'} not saved to your account yet, and would be lost. Try again when you have signal.</span>` : 'Everything is saved to your account. It is taken off this phone, and comes back when you sign in.'}</p>${n ? btn('shut', 'Stay signed in', { c: 'pri' }) + btn('signout2', 'Sign out and lose them', { c: 'bad' }) : btn('signout2', 'Sign out', { c: 'pri' })}`);
    },
    async signout2() { shut(); if (key) await ask('me/out', {}).catch(() => {}); await leave(); },
    syncnow() { run().then(r => { toast(line()); if (r.status === 200) draw(); }); },
    whose() { sheet(`<h3 id="sh">Whose library?</h3><div class="card pl">${people(true)}</div>${btn('go', 'People and phones', { v: 'people' })}`); }, who(v) { if (v === who) return shut(); mem.set('last', v); run(); later(v); },
    person(v) { const p = me.people.find(x => x.id === v); sheet(`<h3 id="sh">${esc(call(p))}</h3>${p.id === who ? '' : btn('who', 'Open this library', { c: 'pri', v })}${btn('pname', 'Change the name', { v })}${p.kid ? btn('ponly', `Keep this phone to ${call(p)} only`, { v }) + btn('pdrop', 'Delete this library', { c: 'bad', v }) : ''}`); },
    pname(v) { form('Change the name', 'First name', call(me.people.find(x => x.id === v)), 'Save', n => { shut(); tryIt(() => need('me/name', { pid: v, name: n }), 'Saved'); }); }, kid() { form('Add a child', 'First name', '', 'Add', n => { shut(); tryIt(() => need('me/kid', { name: n }), `Added ${n}. Tap the name to open the library`); }); },
    ponly(v) { const n = call(me.people.find(x => x.id === v)); sheet(`<h3 id="sh">Keep this phone to ${esc(n)}?</h3><p>Good for ${esc(n)}'s own phone or tablet. It then opens only ${esc(n)}'s library. To change it back, sign out and sign in with your email again.</p>${btn('ponly2', 'Yes, only ' + n, { c: 'pri', v })}`); },
    async ponly2(v) { shut(); await run(); if (ui.lib.waiting() + await others()) return toast('Some changes are not saved yet. Try again when you have signal.', null, 6000); const old = me.people; tryIt(async () => { await need('me/only', { pid: v }); for (const p of old) if (p.id !== v && p.id !== who) await openStore(p.id).drop(); if (who !== v) { await writes; await store.drop(); } caches.delete('sagapulse-covers').catch(() => {}); later(v); }); },
    pdrop(v) { const n = call(me.people.find(x => x.id === v)); sheet(`<h3 id="sh">Delete ${esc(n)}'s library?</h3><p>Everything in it goes, with its copies, on every phone. This cannot be undone.</p><p>To keep a copy, open the library first, then use Backup and restore, Save a file.</p>${btn('shut', 'Keep it', { c: 'pri' })}${btn('pdrop2', 'Delete it for good', { c: 'bad', v })}`); },
    pdrop2(v) { shut(); tryIt(async () => { await need('me/dropkid', { pid: v }); if (v === who) { await writes; await store.drop(); later(me.people[0].id); } else await openStore(v).drop(); }, 'Deleted'); },
    invite() { form('Invite someone', 'Their email', '', 'Invite', v => { shut(); tryIt(async () => { fam = (await need('me/invite', { email: v })).list; }, 'Done. Now tell them to open this site and sign in with that email'); }); $('fv').type = 'email'; $('fv').autocapitalize = 'off'; $('fv').maxLength = 200; },
    relative(v) { const f = fam.find(x => x.email === v); sheet(`<h3 id="sh" style="overflow-wrap:anywhere">${esc(v)}</h3><p>${f.stopped ? 'Stopped. Their library is kept, and comes back if you let them in again.' : f.joined ? 'Stopping signs out their phones. Their library is kept in case you let them in again.' : 'They have not signed in yet.'}</p>${f.stopped ? btn('letin', 'Let them in again', { c: 'pri', v }) : btn('stop', f.joined ? 'Stop their access' : 'Take back the invitation', { c: 'bad', v })}`); }, letin(v) { shut(); tryIt(async () => { fam = (await need('me/invite', { email: v })).list; }, 'They can sign in again'); }, stop(v) { shut(); tryIt(async () => { fam = (await need('me/stop', { email: v })).list; }, 'Done'); },
    othersout() { sheet(`<h3 id="sh">Sign out all the others?</h3><p>Only this phone stays signed in. Changes on the others that were not saved yet wait there until they sign in again.</p>${btn('othersout2', 'Sign them out', { c: 'pri' })}`); }, othersout2() { shut(); tryIt(() => need('me/others', {}), 'Only this phone is signed in now'); },
    close() { form('Delete my account', 'Type your email to confirm', '', 'Delete everything', v => { if (v.toLowerCase() !== me.email) return 'That is not the email of this account.'; shut(); tryIt(async () => { await need('me/close', { email: v }); await leave(); }); }, `<p class="note" style="margin-top:12px">This deletes ${me.people.length > 1 ? 'all ' + me.people.length + ' libraries' : 'your library'} and every copy, on every phone. It cannot be undone.</p>`); $('fv').type = 'email'; $('fv').autocapitalize = 'off'; $('ff').querySelector('.btn').className = 'btn bad'; },
    copynow() { tryIt(async () => { await run(); cop = (await need('copies', { pid: who })).list; }, 'Copy made'); }, copy(v) { tryIt(async () => preview(await need(`copies?pid=${who}&at=${v}`))); }, back1() { restore(false); }, back2() { restore(true); }, tofile() { toFile(); }, pickfile() { $('cpf').click(); }
  };
  async function leave() { await writes; for (const p of me ? me.people : []) if (p.id !== who) await openStore(p.id).drop(); if (who) await store.drop(); setKey(null); setMe(null); for (const k of ['who', 'last', 'code']) mem.set(k, null); await caches.delete('sagapulse-covers').catch(() => {}); location.reload(); }
  addEventListener('storage', e => { if (e.key === 'sagapulse-who' && e.newValue !== (who || null)) location.reload(); });   // the app is open twice, and the other one changed person

  return { give, need, get me() { return me; }, store, track, get who() { return who; }, get key() { return key || pass; }, get signed() { return !!key; }, get known() { return !!(key || me); }, now: () => (sy ? sy.now() : Date.now()), begin, start, run, nudge, others, banner, loading, chip, card, wire, PAGES, A, TITLE: { signin: () => 'Sign in', people: () => 'People and phones', face: () => (/^your/.test(Face.NAME) ? 'Fingerprint or face' : Face.NAME), backup: () => 'Backup and restore' },
    /* a lookup was refused */ refused() { if (key) { lost(); return !!pass; } pass = null; mem.set('pass', null); return false; } };
}
