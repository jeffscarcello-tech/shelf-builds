/* SagaPulse screens. The rules live in lib.js, so every page here works for either side: P.side says which. */
(() => {
const BUILD = '__BUILD__', LABEL = '__LABEL__', $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const mem = { get: k => { try { return localStorage.getItem('sagapulse-' + k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem('sagapulse-' + k) : localStorage.setItem('sagapulse-' + k, v); } catch (e) {} } };
const plural = (n, w) => n + ' ' + (n === 1 ? w : /ch$|sh$|x$/.test(w) ? w + 'es' : w === 'series' ? w : w + 's'), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const nice = d => (/^\d{4}-\d\d-\d\d$/.test(d || '') ? new Date(d + 'T12:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
let side = mem.get('side') === 'movies' ? 'movies' : 'books', page = { p: 'home' }, chan = null;
const S = () => SIDES[side], id = ref => 'i:' + side + ':' + ref;

/* ---------- the library, saved on the phone after every change ---------- */
const bad = () => toast('This phone could not save that. Free up some space, then try again.', null, 9000);
const lib = makeLib({ now: () => acc.now(), save: l => { acc.track(acc.store.join(l)).catch(bad); if (chan) chan.postMessage(l); acc.nudge(); }, saveOut: l => (l ? acc.store.put('out', l.map(([k, x]) => ({ k, x }))) : acc.store.clear('out')).catch(() => {}) });
const peek = new Map(), named = new Map();   // things only looked at, not kept: books by number, series names
const learnt = ref => { const b = peek.get(ref); if (b && !lib.out.has(side + ':' + ref)) lib.learn(side, b.id === ref ? b : { ...b, was: ref }); };   // what the search already told us is kept as soon as the book is
const info = ref => lib.get(side, ref) || lib.out.get(side + ':' + ref) || peek.get(ref);
/* do something, save it, show it, and offer Undo */
function act(msg, fn) { const { undo: back, got } = bdg.earn(side, fn), undo = () => { won = null; back(); }; cheer(got); for (const r of peek.keys()) if (lib.get(side, r)) learnt(r); draw(); fill(); if (msg) toast(msg, () => { undo(); draw(); toast('Undone'); }); else if (got.length) toast(''); return undo; }
/* the same without a message or Undo, for small changes on a page */
function quick(fn) { const { got } = bdg.earn(side, fn); cheer(got); if (got.length) toast(''); }
/* a new badge shows on top of whatever message comes next, for a few seconds */
let won = null; const cheer = got => { if (got.length) won = { h: bdg.news(got), till: Date.now() + 6000 }; };

/* ---------- small helpers ---------- */
let tt; function toast(m, undo, ms) { const t = $('toast'), w = won && won.till > Date.now() ? won.h : ''; if (w) ms = Math.max(ms || 0, 7000); t.innerHTML = w + (m ? `<div><span>${esc(m)}</span>${undo ? '<button>Undo</button>' : ''}</div>` : ''); if (undo) t.querySelector('button').onclick = () => { t.innerHTML = ''; won = null; undo(); }; clearTimeout(tt); tt = setTimeout(() => { t.innerHTML = ''; }, ms || (undo ? 7000 : 3200)); }
class Trouble extends Error {}
async function api(path, opt = {}) {
  let r; try { r = await fetch('/api/' + path, { cache: 'no-store', ...(opt.body ? { method: 'POST', body: opt.body } : {}), headers: acc.key ? { Authorization: 'Bearer ' + acc.key } : {} }); } catch (e) { throw new Trouble('No signal. Your library still works, and you can type things in yourself.'); }
  const d = await r.json().catch(() => ({ error: 'The server sent something odd. Try again.' }));
  if (r.status === 401 && d.locked) { if (acc.refused()) return api(path, opt); if (!opt.quiet) sheet(`<h3 id="sh">Sign in to look things up</h3><p>Your email is all it takes. Your library is then also backed up.</p>${btn('signin', 'Sign in', { c: 'pri' })}`); throw new Trouble('Sign in to look things up. You can still type things in yourself.'); }
  if (!r.ok) throw new Trouble(d.error || 'Something went wrong. Try again.'); return d;
}
/* pop-ups */
let back = null, onShut = null;
function sheet(h, closed) { if (onShut) { const f = onShut; onShut = null; f(); } if ($('sheet').hidden) back = document.activeElement; $('toast').innerHTML = ''; $('sb').innerHTML = h; $('sheet').hidden = false; $('sb').scrollTop = 0; onShut = closed || null; const t = $('sb').querySelector('h3'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
function shut() { Scan.stop(); if ($('sheet').hidden) return; $('sheet').hidden = true; $('sb').innerHTML = ''; const f = onShut; onShut = null; if (back && back.isConnected) back.focus({ preventScroll: true }); if (f) f(); }
$('sheet').onclick = e => { if (e.target === $('sheet')) shut(); }; document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });

/* ---------- pieces used on many pages ---------- */
const INK = { books: ['#1f5c43', '#7a3b1d', '#2f4b7c', '#6b2d4e', '#7a5a12', '#33585c', '#53432f', '#4d3a78'], movies: ['#8f1f18', '#1d3b72', '#5a2a6b', '#14535b', '#6f4312', '#3b3f58', '#7a2347', '#2d5130'] };
const ink = t => { let n = 0; for (const c of String(t)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return INK[side][n % 8]; };
const cover = (x, cls = '') => `<span class="cv ${cls}" style="--c:${ink(x.title)}" data-l="${esc((String(x.title).replace(/^(the|a|an) /i, '') || '?')[0].toUpperCase())}" aria-hidden="true"><b>${esc(x.title)}</b><i>${esc(String(x.by || '').split(',')[0])}</i>${x.cover ? `<img src="/cover?u=${encodeURIComponent(x.cover)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.parentNode && e.target.parentNode.classList.contains('cv')) e.target.remove(); }, true);
const chips = (l, max = 3) => (l.length ? `<span class="chips">${l.slice(0, max).map(t => `<span class="chip">${esc(t.name || t)}</span>`).join('')}${l.length > max ? `<span class="chip">+${l.length - max}</span>` : ''}</span>` : '');
/* every search box: an ✕ shows once something is typed */
const sbox = (id, more, value = '', style = '') => `<div class="sx"${style && ` style="${style}"`}><input class="field" id="${id}" type="search" enterkeyhint="search" autocomplete="off" ${more} value="${esc(value)}"><button type="button" class="cx" data-a="emptyq" data-v="${id}" aria-label="Clear the search"><span aria-hidden="true">✕</span></button></div>`;
const sortBox = (id, opts, cur) => `<label class="so"><span aria-hidden="true">Sort by</span><select class="field" id="${id}" aria-label="Sort by">${opts.map(([k, t]) => `<option value="${k}"${cur === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
/* one title in a list with a + beside it, or a ✓ when it is already in the library (or in the series being filled) */
const addRow = (b, into) => { const it = lib.find(side, b), inn = into && [...into.main, ...into.extras, ...into.coming].some(e => e.id === b.id || (it && e.item && e.item.id === it.id)), on = into ? inn : !!it, s = b.series && b.series[0];
  return `<li><div class="it">${go(it ? it.ref : b.id || b.ref, cover(b) + text(b.title, film() ? sub(b) : [esc(b.by), b.year].filter(Boolean).join(', '), it && it.status ? `<small class="nx">${esc(S().status[it.status])}</small>` : it ? '<small class="nx">In your library</small>' : ''))}<button class="chk plus" data-a="${on ? 'item' : 'plus'}" data-v="${esc(it ? it.ref : b.id || b.ref)}" aria-pressed="${on}" aria-label="${on ? esc(b.title) + (into ? ', in this series' : ', in your library') : 'Add ' + esc(b.title)}">${on ? '✓' : '+'}</button></div>${it && s && !into ? `<button class="lk" style="padding:0 16px 8px 68px" data-a="ser" data-v="${esc(s.id)}">Show the whole series: ${esc(s.name)}</button>` : ''}</li>`; };
const btn = (a, label, o = {}) => `<button class="btn ${o.c || ''}" data-a="${a}"${o.v != null ? ` data-v="${esc(o.v)}"` : ''}${o.on != null ? ` aria-pressed="${o.on}"` : ''}${o.off ? ' disabled' : ''}>${esc(label)}</button>`;
const seg = (a, opts, cur, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;
/* the small line under a title. Movies always show their year, so remakes are never mixed up */
const film = () => side === 'movies', yearOf = x => x.year || (/^tm/.test(x.ref || x.id || '') ? 'No date yet' : ''), sub = x => (film() ? [yearOf(x), esc(x.by)].filter(Boolean).join('. ') : esc(x.by));
const hm = m => (!m ? '' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '')), rated = x => (x.cert ? 'Rated ' + x.cert + (x.land === 'US' ? ' in the US' : '') : ''), facts = x => [hm(x.mins), esc(rated(x)).replace(/\S+-\S+/, '<span class="nb">$&</span>')].filter(Boolean).join('. ');
const soonWords = d => (d ? 'Coming ' + (/-01-01$/.test(d) ? d.slice(0, 4) : nice(d)) : 'Coming, no date yet');
const go = (ref, inner, x = '') => `<button class="go" data-a="item" data-v="${esc(ref)}">${inner}${x}</button>`;
const text = (t, small, more = '') => `<span class="l"><b>${esc(t)}</b>${small ? `<small>${small}</small>` : ''}${more}</span>`;
const empty = (h, p, b = '') => `<div class="card empty"><h2>${esc(h)}</h2><p class="dim">${esc(p)}</p>${b}</div>`;
const bar = s => `<span class="bar" role="img" aria-label="${s.done} of ${s.total} ${S().did}"><i style="width:${s.total ? s.done / s.total * 100 : 0}%"></i></span>`;
const count = s => (s.partial ? `${s.done} ${S().did} so far` : `${s.done} of ${s.total} ${S().did}`);
const stateLine = s => (s.partial || !s.total ? '' : s.state === 'complete' ? 'Complete!' : s.state === 'caught up' ? 'All caught up' : '');
const numOf = (e, i) => (e.pos != null ? e.pos : i != null ? i + 1 : '·');
/* where something new belongs. Extras and what is not out yet are not in the counted list */
const spot = (s, e) => (s.main.includes(e) ? place(s, e) : s.extras.includes(e) ? 'An extra' : e.pos != null ? S().one[0].toUpperCase() + S().one.slice(1) + ' ' + e.pos : 'New') + ' in ' + s.name;
const place = (s, e) => { const i = s.main.indexOf(e); return S().one[0].toUpperCase() + S().one.slice(1) + ' ' + numOf(e, i); };
const lst = l => `<ul class="list">${l.join('')}</ul>`;

/* ---------- the account: sign-in, whose library is open, sync, copies (account.js) ---------- */
const acc = makeAccount({ $, esc, mem, plural, toast, sheet, shut, btn, text, lst, form: (...a) => form(...a), empty, open: (...a) => open(...a), draw: () => draw(), refresh: () => refresh(), act: (...a) => act(...a), fill: () => { fill(); freshen(); }, page: () => page, today, Trouble, get lib() { return lib; } });

/* ---------- import, export, Do I own this, goal, year, pick my next (extras.js) ---------- */
const ex = makeExtras({ $, esc, plural, nice, toast, sheet, shut, btn, sbox, seg, text, lst, go, cover, chips, bar, count, place, empty, sub, hm, rated, facts, film, watchCard: ref => watchCard(ref), borrow: x => fam.borrow(x), borrowList: (q, l) => fam.borrowList(q, l), form: (...a) => form(...a), open: (...a) => open(...a), draw: () => draw(), refresh: () => refresh(), act: (...a) => act(...a), api: (...a) => api(...a), keep: (...a) => keep(...a), named, follow: () => freshen(), search: q => { AD().got = null; open('add'); search(q); }, page: () => page, today, Trouble, acc, S, L: () => L(), get side() { return side; }, get lib() { return lib; } });

/* ---------- badges (badges.js) ---------- */
const bdg = makeBadges({ esc, nice, btn, lst, text, get side() { return side; }, lib });

/* ---------- the family shelf (family.js) ---------- */
const fam = makeFamily({ $, esc, mem, plural, toast, btn, sbox, sortBox, seg, text, lst, cover, sub, empty, open: (...a) => open(...a), draw: () => draw(), refresh: () => refresh(), act: (...a) => act(...a), api: (...a) => api(...a), keep: (...a) => keep(...a), peek, info, owned: () => { if (page.p === 'own') ex.again(); if (page.p === 'own' || page.p === 'item') refresh(); }, page: () => page, Trouble, acc, S, get side() { return side; }, lib });

/* ---------- welcome card, Help, About, Report a problem (help.js) ---------- */
const hlp = makeHelp({ $, esc, mem, btn, sbox, toast, sheet, shut, plural, empty, api: (...a) => api(...a), acc, BUILD, LABEL, after: () => { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }, get side() { return side; }, get lib() { return lib; } });

/* ---------- pages ---------- */
const PAGES = {
  home() {
    const now = lib.list(side, { status: 'now' }), next = lib.nextUp(side), all = lib.all(side), note = acc.banner(); if (!all.length && !lib.allSeries(side).length) return acc.loading() || note + empty('Your library is empty', `Add a ${S().one} you have ${S().did}, or a whole series, and tick off the ones you have done.`, btn('tab', `Add your first ${S().one}`, { c: 'pri', v: 'add' }) + btn('datap', film() ? 'Bring my movies from Letterboxd' : 'Bring my books from Goodreads')) + fam.home();
    let h = note; const nws = lib.news(side); if (nws.length) h += `<section class="card"><h2>New in your series</h2>${lst(nws.slice(0, 12).map(({ s, e, kind, ref }) => `<li class="it">${go(ref, cover(e) + text(e.title, `<span class="nx">${kind === 'out' ? 'Out since ' + nice(e.date) : 'Announced'}</span>${kind === 'out' ? '' : '. ' + soonWords(e.date > today() ? e.date : '')}<span class="two">${esc(spot(s, e))}</span>`))}<button class="ib" data-a="newsx" data-v="${esc(e.id)}" aria-label="Put away the news about ${esc(e.title)}">✕</button></li>`))}${nws.length > 1 ? btn('newsall', 'Put these away') : ''}</section>`;
    if (now.length) h += `<section class="card"><h2>${esc(S().status.now)} now</h2>${lst(now.map(it => `<li class="it">${go(it.ref, cover(it) + text(it.title, sub(it)))}<button class="chk" data-a="finish" data-v="${esc(it.ref)}" aria-pressed="false" aria-label="Finished ${esc(it.title)}">✓</button></li>`))}</section>`;
    if (next.length) h += `<section class="card"><h2>Next up</h2>${lst(next.slice(0, 12).map(({ s, e }) => `<li class="it">${`<button class="go" data-a="ser" data-v="${esc(s.id)}">${cover(e)}${text(e.title, `${esc(place(s, e))} in ${esc(s.name)}`, bar(s) + `<small>${count(s)}</small>`)}</button>`}${film() ? `<button class="chk" data-a="begin" data-v="${esc(e.id)}" data-s="${esc(s.id)}" aria-pressed="false" aria-label="Watched ${esc(e.title)} today">✓</button>` : `<button class="ib" data-a="begin" data-v="${esc(e.id)}" data-s="${esc(s.id)}" aria-label="Start ${esc(e.title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg></button>`}</li>`))}</section>`;
    if (!now.length && !next.length) h += empty('Nothing on the go', film() ? 'Tick off part of a series, and the next one to watch shows here.' : 'When you start a book or tick off part of a series, it shows here.', btn('tab', `Find a ${S().one}`, { c: 'pri', v: 'add' }));
    return h + ex.home() + bdg.home() + fam.home() + `<section class="card"><h2>Your ${S().many}</h2><div class="stat">${S().order.slice(0, 3).map(k => `<button data-a="show" data-v="${k}"><b>${lib.list(side, { status: k }).length}</b><span>${esc(S().status[k])}</span></button>`).join('')}</div></section>`;
  },
  library() {
    const f = L(), all = lib.all(side); if (!all.length) return acc.loading() || empty('No ' + S().many + ' yet', `Add one you have ${S().did} or want to.`, btn('tab', `Add a ${S().one}`, { c: 'pri', v: 'add' }));
    return `${sbox('lq', `aria-label="Search my ${S().many}" placeholder="Search my ${S().many}"`, f.q, 'margin-top:0')}<div class="pk" style="margin-top:10px" role="group" aria-label="Show">${[['', 'All'], ...S().order.map(k => [k, S().status[k]]), ...[['own', 'I own'], ['lent', 'Lent out']].filter(([k]) => f.status === k || all.some(it => lib.has(it, k)))].map(([k, t]) => `<button data-a="fstat" data-v="${k}" aria-pressed="${f.status === k}">${esc(t)}</button>`).join('')}${f.tags.map(k => `<button data-a="funtag" data-v="${esc(k)}" aria-pressed="true" aria-label="Stop filtering by ${esc((lib.tag(side, k) || {}).name)}">${esc((lib.tag(side, k) || {}).name)} ✕</button>`).join('')}</div>
      <div class="row wr" style="margin-top:10px">${sortBox('ls', [['added', 'Newest added'], ['oldest', 'Oldest added'], ['title', 'Title, A to Z'], ['titlez', 'Title, Z to A'], ['by', S().by + ', A to Z'], ['rating', 'Best rated'], ['finished', 'Last ' + S().did], ['year', 'Newest year'], ['yearold', 'Oldest year']], f.sort)}${btn('go', 'Browse by tag', { v: 'tags' })}</div>
      <div class="row" style="margin-top:10px">${btn('grid', f.grid ? 'Show as a list' : 'Show covers')}${btn('select', f.sel ? 'Done selecting' : 'Select several')}</div><div id="res" style="margin-top:14px"></div>`;
  },
  series() {
    const how = mem.get('sortser-' + side) || 'going', l = lib.seriesList(side, how); if (!l.length) return acc.loading() || empty('No series yet', `Find a series and tick off the ${S().many} you have ${S().did}. It always shows what is next.`, btn('tab', 'Find a series', { c: 'pri', v: 'add' }) + ex.foundBtn() + btn('newser', 'Make my own series'));
    return (l.length > 1 ? `<div style="margin-bottom:12px">${sortBox('ss', [['going', 'Started first'], ['name', 'Name, A to Z'], ['added', 'Newest added'], ['left', 'Fewest left'], ['touch', 'Last ' + S().did]], how)}</div>` : '') + `<section class="card">${lst(l.map(s => `<li class="it"><button class="go" data-a="ser" data-v="${esc(s.id)}">${cover(s.next || s.main[0] || { title: s.name })}${text(s.name, '', bar(s) + `<small class="two">${[count(s), stateLine(s) || (s.next && s.done ? 'Next: ' + esc(s.next.title) : ''), s.coming.length ? s.coming.length + ' coming' : ''].filter(Boolean).join('. ')}</small>`)}</button></li>`))}</section>${btn('tab', 'Find a series', { c: 'pri', v: 'add' })}${ex.foundBtn()}${btn('newser', 'Make my own series')}`;
  },
  add() {
    const a = AD(), into = page.into && lib.series(side, page.into);
    let h = into ? `<div class="card"><h2>Adding to ${esc(into.name)}</h2><p class="dim">Tap + on each ${S().one} that belongs.</p>${btn('back', 'Done')}</div>` : '';
    h += `<form class="card" id="af"><label for="aq">${film() ? 'Title or series' : 'Title, author or series'}</label>${sbox('aq', `autocapitalize="words" placeholder="${film() ? 'The Hunger Games' : 'Dungeon Crawler Carl'}"`, a.q)}<div id="hints" role="group" aria-label="Suggestions">${hintList()}</div><p class="vh" id="hsay" role="status"></p><div class="row"><button class="btn pri" id="ab"${a.busy ? ' disabled' : ''}>${a.busy ? 'Looking' : 'Search'}</button>${film() ? '' : btn('scan', 'Scan').replace('<button', '<button type="button"')}</div><button type="button" class="lk c" data-a="hand">Type it in myself</button>${a.err ? `<p class="err" role="alert">${esc(a.err)}</p>` : ''}</form>`;
    const d = a.got, row = b => addRow(b, into);
    const mine = (a.mine || []).map(k => lib.get(side, k)).filter(Boolean), shown = d ? d.books.filter(b => !mine.some(m => (lib.find(side, b) || {}).id === m.id)) : [];   // mine is fixed at search time, so nothing jumps when I tap +
    if (mine.length) h += `<section class="card"><h2>In your library</h2>${lst(mine.map(m => row({ ...m, id: m.ref })))}</section>`;
    if (d && d.fixed) h += `<p class="note" style="margin:0 4px 12px" role="status">Showing results for <b>${esc(d.fixed)}</b>.</p>`;
    if (d && d.trouble) h += `<p class="note" style="margin:0 4px 12px">${esc(d.trouble)} These come from the backup source, which does not know about series.</p>`;
    if (d && d.series.length && !into) h += `<section class="card"><h2>Series</h2>${lst(d.series.map(s => `<li class="it"><button class="go" data-a="ser" data-v="${esc(s.id)}">${text(s.name, [esc(s.by), s.main ? plural(s.main, S().one) : ''].filter(Boolean).join(', '))}<span class="nx" aria-hidden="true">›</span></button></li>`))}</section>`;
    if (shown.length) h += `<section class="card"><h2>${esc(S().name)}</h2>${lst(shown.map(row))}</section>`;
    if (d && !shown.length && !mine.length && !d.series.length) h += empty('Nothing found', 'Check the spelling, or try fewer words. You can also type it in yourself.');
    return h;
  },
  item() {
    const ref = page.ref, it = lib.get(side, ref), x = info(ref); if (!x) { fetchBook(ref); return `<div class="card"><p class="dim">${page.err ? esc(page.err) : 'Loading.'}</p></div>`; }
    const ser = [...lib.inSeries(side, ref).map(s => ({ id: s.id, name: s.name, pos: (([...s.main, ...s.extras, ...s.coming].find(e => e.id === ref || (e.item && e.item.ref === ref))) || {}).pos })), ...(x.series || [])].filter((s, i, a) => a.findIndex(y => y.id === s.id) === i).slice(0, 5);
    let h = `<section class="card"><div class="hero">${cover(x, 'big')}<div><h2 tabindex="-1">${esc(x.title)}</h2><p class="dim">${(film() ? [yearOf(x), esc(x.by), facts(x), /^tm/.test(ref) && lib.out.has(side + ':' + ref) && !(x.date && x.date <= today()) ? soonWords(x.date) : ''] : [esc(x.by), x.year]).filter(Boolean).join('<br>')}</p></div></div>${ser.map(s => `<button class="lk" style="display:block;margin-top:6px" data-a="ser" data-v="${esc(s.id)}">${s.pos != null && s.pos !== '' ? 'Number ' + s.pos + ' in ' : 'Part of '}${esc(s.name)}\u00a0›</button>`).join('')}</section>`;
    h += `<section class="card"><h2>${it && (it.status || it.done) ? 'My status' : 'Add it as'}</h2><div class="st4">${S().order.map(k => btn('stat', S().status[k], { v: k, on: !!it && it.status === k })).join('')}</div>`;
    if (it && it.done) h += `<p style="margin-top:12px">${esc(S().did[0].toUpperCase() + S().did.slice(1))} ${it.plays.length === 1 ? 'once' : it.plays.length === 2 ? 'twice' : it.plays.length + ' times'}</p>`;
    if (it && (it.start || it.status === 'now')) h += `<label for="ds">Started</label><input class="field" type="date" id="ds" data-d="start" value="${esc(it.start)}" max="${today()}">`;
    if (it) h += it.plays.map((p, i) => `<label for="d${i}">${film() ? 'Watched' : 'Finished'}${it.plays.length > 1 ? ' (' + (i + 1) + ')' : ''}${p.date ? '' : ', date unknown'}</label><div class="row dr" style="margin-top:6px!important"><input class="field" type="date" id="d${i}" data-d="${esc(p.id)}" value="${esc(p.date)}" max="${today()}">${it.plays.length > 1 ? `<button class="ib" style="flex:0 0 52px;height:52px" data-a="unplay" data-v="${esc(p.id)}" aria-label="Remove this time">✕</button>` : ''}</div>${film() ? (p.date ? '' : btn('ptoday', 'It was today', { v: p.id })) + `<label for="w${i}">Watched with</label><input class="field" id="w${i}" data-w="${esc(p.id)}" list="ppl" maxlength="60" autocomplete="off" placeholder="Anyone?" value="${esc(p.who)}">` : ''}`).join('') + (film() ? `<datalist id="ppl">${lib.company(side).map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : '') + (it.done && it.status !== 'now' ? btn('again', S().again) : '');
    h += '</section>'; if (film()) { if (/^tm/.test(ref)) h += watchCard(ref); } else h += fam.card({ ...x, ref }, it) + `<section class="card"><h2>At the library</h2><a class="btn" href="${esc(librarySearch(x))}" target="_blank" rel="noopener noreferrer">Find at my library</a><a class="btn" href="${esc(libbySearch(x))}" target="_blank" rel="noopener noreferrer">Find in Libby</a><p class="sm dim" style="margin-top:8px">The first opens the Winnipeg Public Library catalogue. Libby has the library's ebooks and audiobooks. Sign in there to borrow or place a hold. SagaPulse never sees your card number or PIN.</p></section>`; if (it) {
      h += `<section class="card"><h2>My rating${it.rating ? ': ' + String(it.rating).replace('.5', '½').replace(/^0½/, '½') + (it.rating > 1 ? ' stars' : ' star') : ''}</h2><div class="stars">${[1, 2, 3, 4, 5].map(n => { const f = it.rating >= n ? 1 : it.rating === n - .5 ? .5 : 0; return `<button data-a="star" data-v="${n}" aria-label="${n === 1 ? '1 star' : n + ' stars'}${f === 1 && it.rating === n ? ', chosen. Tap for half' : f === .5 ? ', half chosen. Tap to clear' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="g${n}"><stop offset="${f * 100}%" stop-color="var(--acc)"/><stop offset="${f * 100}%" stop-color="transparent"/></linearGradient></defs><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4-5.7-3.2-5.7 3.2 1.2-6.4L2.800 9.500l6.4-.8z" fill="url(#g${n})" stroke="var(--acc)" stroke-width="1.6" stroke-linejoin="round"/></svg></button>`; }).join('')}</div><p class="sm dim">Tap the same star again for a half.</p><label for="nt" style="margin-top:12px">My note</label><textarea class="field" id="nt" rows="1" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="Just for you">${esc(it.note)}</textarea></section>`;
      h += `<section class="card"><h2>Tags</h2><div class="pk">${it.tags.map(t => `<button data-a="tagshow" data-v="${esc(t.key)}">${esc(t.name)}</button>`).join('')}<button data-a="tagedit" class="nx">${it.tags.length ? 'Change' : 'Add tags'}</button></div></section>`;
      h += `<section class="card"><button class="sw" role="switch" aria-checked="${it.owned}" data-a="own"><span>I own it</span></button><div class="lb" style="margin:8px 0 6px">Format</div>${seg('fmt', Object.entries(S().fmt), it.format, 'Format')}${film() ? '' : ex.lending(it)}</section>`;
    }
    if (x.desc) h += `<section class="card"><h2>About this ${S().one}</h2><p class="desc${page.more ? '' : ' cut'}" id="desc">${esc(x.desc)}</p>${x.desc.length > 180 && !page.more ? '<button class="lk" data-a="more">Show more</button>' : ''}</section>`;
    if (!it && x.tags && x.tags.length) h += `<section class="card"><h2>Suggested tags</h2>${chips(x.tags, 12)}</section>`;
    h += `<section class="card"><h2>More</h2>${it && acc.signed ? `<button class="sw" role="switch" aria-checked="${it.priv}" data-a="priv"><span>Keep it off the family shelf</span></button>` : ''}${it ? btn('addto', 'Add to one of my series') + btn('fix', 'Fix the title or ' + S().by.toLowerCase()) + btn('del', 'Remove from my library', { c: 'bad' }) : ''}${x.link ? `<a class="btn" href="${esc(x.link)}" target="_blank" rel="noopener">See it on ${/openlibrary/.test(x.link) ? 'Open Library' : film() ? 'TMDB' : 'Hardcover'}</a>` : ''}</section>`; return h + likeCard(ref);
  },
  ser() {
    const s = lib.series(side, page.sid, named.get(page.sid)); if (!s.own && s.at < Date.now() - 7 * 864e5) fetchSeries(page.sid);
    if (s.partial && !s.main.length) return `<div class="card"><h2>${esc(s.name)}</h2><p class="${page.err ? 'err' : 'dim'}">${esc(page.err || 'Loading the whole series.')}</p>${page.err ? btn('retry', 'Try again', { c: 'pri' }) : ''}</div>`;
    const row = (e, i, extra) => { const nx = s.next && s.next.id === e.id, st = e.item && e.item.status, small = [e.year || (e.date || '').slice(0, 4), nx ? '<span class="nx">Next up</span>' : '', st === 'now' ? 'Reading now' : st === 'want' && !nx ? 'On my list' : st === 'quit' ? esc(S().status.quit) : ''].filter(Boolean).join('. '); return `<li class="it${nx ? ' nxt' : ''}">${go(e.item ? e.item.ref : e.id, `<span class="no">${numOf(e, extra ? null : i)}</span>` + cover(e) + text(e.title, small))}<button class="chk" data-a="tick" data-v="${esc(e.id)}" aria-pressed="${!!(e.item && e.item.done)}" aria-label="${esc(e.title)}, ${S().did}">✓</button></li>`; };
    const soon = e => `<li class="it">${go(e.item ? e.item.ref : e.id, `<span class="no">${numOf(e, null)}</span>` + cover(e) + text(e.title, soonWords(e.date > today() ? e.date : '')))}</li>`;
    const rest = s.main.filter(e => !e.item || (!e.item.done && !e.item.status)), left = s.main.filter(e => !(e.item && e.item.done));
    let h = `<section class="card"><h2 style="font-size:1.375rem;font-weight:900" tabindex="-1">${esc(s.name)}</h2>${s.by ? `<p class="dim">${esc(s.by)}</p>` : ''}<p class="big" style="margin-top:8px">${count(s)}</p>${bar(s)}<p class="dim">${[stateLine(s), s.extrasDone ? plural(s.extrasDone, 'extra') + ' ' + S().did : '', s.coming.length ? s.coming.length + ' coming' : '', s.next && !s.partial ? 'Next: ' + esc(s.next.title) : ''].filter(Boolean).join('. ')}</p>${s.partial ? `<p class="note">${esc(page.err || 'Only your own show here until the full list is loaded.')}</p>` : ''}`;
    h += (s.on ? '' : btn('keep', 'Add to my series', { c: 'pri' })) + (left.length && !s.partial ? `<div class="row">${btn('all', `I've ${S().did} them all`)}${rest.length ? btn('rest', 'Add the rest to my list') : ''}</div>` : ''); h += '</section>';
    if (s.main.length) h += `<section class="card">${lst(s.main.map((e, i) => row(e, i)))}</section>`; else if (s.own) h += empty('Nothing in it yet', `Search for the ${S().many} that belong and tap +.`, btn('addin', 'Add ' + S().many, { c: 'pri' }));
    if (s.coming.length) h += `<section class="card"><h2>Coming, not counted</h2>${lst(s.coming.map(soon))}</section>`; if (s.extras.length) h += `<section class="card"><h2>Extras, not counted</h2>${lst(s.extras.map((e, i) => row(e, i, true)))}</section>`;
    if (s.offer.length) h += `<section class="card"><h2>Might belong too</h2><p class="dim">Tap + to add one, or ✕ if it doesn't belong. Your choice is kept.</p>${lst(s.offer.map(e => `<li class="it">${go(e.item ? e.item.ref : e.id, cover(e) + text(e.title, yearOf(e)))}<button class="ib" data-a="offerno" data-v="${esc(e.id)}" aria-label="${esc(e.title)} does not belong">✕</button><button class="chk plus" data-a="offeryes" data-v="${esc(e.id)}" aria-pressed="false" aria-label="Add ${esc(e.title)} to this series">+</button></li>`))}</section>`;
    return h + (s.on ? `<section class="card"><h2>This series</h2>${s.main.some(e => e.item) ? btn('tagser', 'Tag the whole series') : ''}${btn('go', 'Change or reorder it', { v: 'edit' })}${btn('unfollow', s.own ? 'Delete this series' : 'Remove from my series', { c: 'bad' })}</section>` : '');
  },
  edit() {
    const s = lib.series(side, page.sid), r = (e, i, n, main) => `<li class="it"><button class="go" data-a="entry" data-v="${esc(e.id)}"><span class="no">${numOf(e, main ? i : null)}</span>${text(e.title, 'Tap to change')}</button>${n ? `<button class="mv" data-a="mv" data-v="${esc(e.id)}" data-d="-1" aria-label="Move ${esc(e.title)} up"${i ? '' : ' disabled'}>▲</button><button class="mv" data-a="mv" data-v="${esc(e.id)}" data-d="1" aria-label="Move ${esc(e.title)} down"${i < n - 1 ? '' : ' disabled'}>▼</button>` : ''}</li>`;
    return `<section class="card"><h2>${esc(s.name)}</h2><p class="dim">Your changes are kept, even when the list is looked up again.</p><div class="row">${btn('addin', 'Add a ' + S().one)}${btn('rename', 'Rename')}</div>${s.ordered ? `<div class="lb" style="margin:14px 0 6px">Show it in</div>${seg('ordmode', [['', 'My order'], ['rel', film() ? 'Release order' : 'Series order']], s.rel ? 'rel' : '', 'Show it in')}` : ''}${s.changed && !s.own ? btn('reset', 'Undo all my changes') : ''}</section>${[['In order', s.main, 1], ['Coming', s.coming], ['Extras', s.extras]].map(([t, l, n]) => (l.length ? `<section class="card"><h2>${t}</h2>${lst(l.map((e, i) => r(e, i, n && !s.rel && l.length, n)))}</section>` : '')).join('')}`;
  },
  tags() { const l = lib.tiles(side); return (l.length ? `<div class="tt">${l.map(t => `<button data-a="tagshow" data-v="${esc(t.key)}"><b>${esc(t.name)}</b><small class="sm dim">${plural(t.count, S().one)}</small><span class="fan">${t.items.map(i => cover(i)).join('')}</span></button>`).join('')}</div>` : empty('No tags in use yet', `Tags are filled in for you when you add a ${S().one}.`)) + `<div style="margin-top:14px">${btn('go', 'Change my tags', { v: 'tagman' })}</div>`; },
  tagman() {
    const n = new Map(lib.tiles(side).map(t => [t.key, t.count])), l = lib.tags(side);
    return `<form class="card" id="tf"><label for="tn">New tag</label><input class="field" id="tn" maxlength="30" autocomplete="off" placeholder="${film() ? 'Movie night' : 'Beach reads'}"><button class="btn pri">Make tag</button></form><section class="card"><h2>${S().one[0].toUpperCase() + S().one.slice(1)} tags</h2>${lst(l.map(t => `<li class="it" style="min-height:56px"><button class="go" style="min-height:56px" data-a="tag" data-v="${esc(t.key)}">${text(t.name, t.hidden ? 'Hidden' : n.get(t.key) ? plural(n.get(t.key), S().one) : 'Not used')}<span class="nx" aria-hidden="true">›</span></button></li>`))}</section>`;
  },
  ...acc.PAGES, ...ex.PAGES, ...bdg.PAGES, ...fam.PAGES, ...hlp.PAGES,
  settings() {
    const th = mem.get('theme') || 'auto', tx = mem.get('text') || 'n';
    return acc.card() + `<section class="card"><h2>Look</h2><div class="lb" style="margin-bottom:6px">Text size</div>${seg('text', [['n', 'Normal'], ['l', 'Large'], ['xl', 'Largest']], tx, 'Text size')}<div class="lb" style="margin-bottom:6px">Colours</div>${seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], th, 'Colours')}</section>
      <section class="card"><h2>What is in it</h2><p>${Object.entries(SIDES).map(([k, d]) => `${plural(lib.all(k).length, d.one)} and ${k === 'movies' ? plural(lib.allSeries(k).length, 'movie series') : plural(lib.allSeries(k).length, 'book series')}.`).join('<br>')}</p>${btn('datap', 'Import and export')}${btn('tagsp', 'Change my tags')}${btn('wipe', 'Clear information from the web')}<p class="sm dim" style="margin-top:8px">Covers, descriptions and series lists are fetched again. Your own ticks, ratings, notes and tags stay.</p></section>
      <section class="card"><h2>Lookups</h2><p id="src" class="dim">Tap to see if the book and movie sources are working.</p>${btn('src', 'Check the sources')}</section>
      <section class="card"><h2>Version</h2><p>${esc(LABEL)} <span class="nb">(${BUILD})</span></p>${btn('check', 'Check for updates')}${btn('report', 'Report a problem')}</section>
      <section class="card"><h2>Help and credits</h2>${btn('go', 'Help', { v: 'help' })}${btn('go', 'About and credits', { v: 'about' })}</section>`;
  }
};
const TITLE = { ...acc.TITLE, ...ex.TITLE, ...bdg.TITLE, ...fam.TITLE, ...hlp.TITLE, item: () => S().one[0].toUpperCase() + S().one.slice(1), ser: () => 'Series', edit: () => 'Change series', tags: () => 'Browse by tag', tagman: () => 'My tags', settings: () => 'Settings' };
const TABS = ['home', 'library', 'series', 'add'];

/* ---------- the library list: search redraws only the results, so typing is never interrupted ---------- */
const libs = {}, adds = {}, L = () => libs[side] || (libs[side] = { q: '', status: '', tags: [], sort: mem.get('sort-' + side) || 'added', grid: mem.get('grid-' + side) !== 'list', n: 60, sel: null }), AD = () => adds[side] || (adds[side] = { q: '', done: '', got: null, err: '', busy: false, hint: null });
let eye = null;
function results() {
  const f = L(), box = $('res'); if (!box) return; f.tags = f.tags.filter(k => lib.tags(side).some(t => t.key === k)); const l = lib.list(side, f), cut = l.slice(0, f.n); if (eye) eye.disconnect();
  const mark = it => (it.status === 'now' ? '▶' : it.done ? '✓' : ''), on = it => !!f.sel && f.sel.has(it.id);
  box.className = f.sel ? 'sel' : ''; box.innerHTML = `<p class="dim sm" style="margin:0 2px 10px" role="status">${f.sel ? plural(f.sel.size, S().one) + ' selected' : plural(l.length, S().one)}</p>` + (!l.length ? empty('Nothing matches', 'Try fewer words, or take off a filter.', btn('fclear', 'Show everything')) : f.grid || f.sel ? `<div class="grid">${cut.map(it => `<button class="tile" data-a="${f.sel ? 'pick' : 'item'}" data-v="${esc(it.ref)}"${f.sel ? ` aria-pressed="${on(it)}"` : ''} aria-label="${esc(it.title)}${film() && it.year ? ', ' + it.year : ''}${it.status ? ', ' + esc(S().status[it.status]) : ''}">${cover(it, 'g')}${f.sel ? '<em>✓</em>' : mark(it) ? `<em>${mark(it)}</em>` : ''}<small>${esc(it.title)}</small>${film() ? `<span class="yr">${yearOf(it)}</span>` : ''}</button>`).join('')}</div>` : `<section class="card">${lst(cut.map(it => `<li class="it" style="padding-right:0">${go(it.ref, cover(it) + text(it.title, [sub(it), it.status ? esc(S().status[it.status]) : '', it.rating ? it.rating + '★' : ''].filter(Boolean).join('. '), chips(it.tags)))}</li>`))}</section>`) + (l.length > f.n ? '<div id="eye" style="height:1px"></div>' : '');
  if (f.sel) box.insertAdjacentHTML('beforeend', `<div id="selbar"><div class="row">${btn('selall', 'Select all ' + l.length)}${btn('tagsel', 'Tag them', { c: 'pri', off: !f.sel.size })}</div></div>`);
  if ($('eye')) { eye = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { f.n += 60; results(); } }, { root: $('main'), rootMargin: '600px' }); eye.observe($('eye')); }
}

/* ---------- drawing and moving between pages ---------- */
function look() { const th = mem.get('theme') || 'auto', d = document.documentElement; d.dataset.side = side; d.dataset.theme = th === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : th; d.dataset.text = mem.get('text') || 'n'; document.querySelector('meta[name=theme-color]').content = getComputedStyle(d).getPropertyValue('--bg').trim(); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', look);
/* the note is as tall as what is in it */
const grow = () => { const n = $('nt'); if (n) { n.style.height = 'auto'; n.style.height = n.scrollHeight + 2 + 'px'; } }; addEventListener('resize', grow);
function draw() {
  look(); const tab = TABS.includes(page.p), f = document.activeElement, key = f && f.dataset && f.dataset.a ? [f.dataset.a, f.dataset.v, f.dataset.d] : null, top = $('main').scrollTop;
  $('brand').innerHTML = (tab ? '<img src="/icon.svg?v=__BUILD__" alt=""><h1>SagaPulse</h1>' : `<button class="ib" data-a="back" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1>${esc(TITLE[page.p]())}</h1>`) + (tab ? acc.chip() : '') + (page.p === 'settings' ? '' : '<button class="ib" data-a="go" data-v="settings" aria-label="Settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg></button>');
  $('sides').hidden = !tab; for (const b of $('sides').children) b.setAttribute('aria-pressed', b.dataset.v === side); for (const b of document.querySelectorAll('.tab')) b.dataset.v === page.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  for (const b of $('sides').children) { const n = b.dataset.v !== side && lib.news(b.dataset.v).length; b.classList.toggle('dot', !!n); n ? b.setAttribute('aria-label', `${SIDES[b.dataset.v].name}, ${n} new in your series`) : b.removeAttribute('aria-label'); }
  { const b = document.querySelector('.tab[data-v=home]'), n = lib.news(side).length; let i = b.querySelector('i'); if (!n && i) i.remove(); if (n) { if (!i) { i = document.createElement('i'); i.setAttribute('aria-hidden', 'true'); b.append(i); } i.textContent = n > 9 ? '9+' : n; b.setAttribute('aria-label', `Home, ${n} new in your series`); } else b.removeAttribute('aria-label'); }
  $('view').innerHTML = PAGES[page.p]();
  if (page.p === 'library') { results(); if ($('lq')) { $('lq').oninput = e => { L().q = e.target.value; L().n = 60; results(); }; $('ls').onchange = e => { L().sort = e.target.value; mem.set('sort-' + side, e.target.value); results(); }; } }
  if ($('ss')) $('ss').onchange = e => { mem.set('sortser-' + side, e.target.value); draw(); };
  if ($('af')) $('af').onsubmit = e => { e.preventDefault(); $('aq').blur(); search($('aq').value); }; if ($('aq')) { $('aq').oninput = e => { AD().q = e.target.value; hint(); }; $('af').onkeydown = hintKeys; }
  if ($('tf')) $('tf').onsubmit = e => { e.preventDefault(); const n = $('tn').value; if (!tagKey(n)) return; const have = lib.tagNamed(side, n); if (have && !have.hidden) return toast(`You already have ${have.name}`); $('tn').blur(); act(`Made the tag ${n.trim()}`, () => lib.newTag(side, n)); };
  for (const i of document.querySelectorAll('[data-d]')) if (i.type === 'date') i.onchange = () => { const k = i.dataset.d, v = i.value && i.value > today() ? today() : i.value; quick(() => (k === 'start' ? lib.edit(id(page.ref), { start: v || null }) : lib.edit(k, { date: v }))); draw(); };
  for (const i of document.querySelectorAll('[data-w]')) i.onchange = () => { quick(() => lib.edit(i.dataset.w, { with: i.value.trim().replace(/;/g, ',') || null })); toast('Saved'); };
  if ($('nt')) { grow(); $('nt').oninput = grow; $('nt').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }; $('nt').onchange = e => { lib.act(() => lib.edit(id(page.ref), { note: e.target.value.replace(/\s+/g, ' ').trim() || null })); toast('Note saved'); }; }
  watchLike(); acc.wire(); ex.wire(); fam.wire(); hlp.wire(); $('main').scrollTop = top; if (key && !(f && f.isConnected) && $('sheet').hidden) { const n = [...document.querySelectorAll(`[data-a="${key[0]}"]`)].find(b => b.dataset.v === key[1] && b.dataset.d === key[2]); if (n) n.focus({ preventScroll: true }); }
}
/* something arrived in the background: show it, but never while someone is typing */
let late = false; const refresh = () => { if (page.p === 'help') return; if (/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '') || (L().sel && page.p === 'library')) late = true; else draw(); };
document.addEventListener('focusout', () => setTimeout(() => { if (late && !/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) { late = false; draw(); } }, 150));
function open(p, o) { note(); page = { ...o, p, tab: TABS.includes(p) ? p : page.tab, side }; history.pushState(page, ''); show(0); }
const note = () => { page.top = $('main').scrollTop; history.replaceState(page, ''); };
function show(top) { shut(); draw(); $('main').scrollTop = top; const h = $('view').querySelector('h2[tabindex]'); if (h) h.focus({ preventScroll: true }); }
addEventListener('popstate', e => { page = e.state && e.state.p ? { ...e.state } : { p: 'home', tab: 'home', side }; side = page.side || side; show(page.top || 0); });

/* ---------- lookups ---------- */
async function search(q) {
  const a = AD(), sd = side; q = q.trim(); a.q = q; a.err = ''; if (q.length < 2) { a.err = 'Type at least 2 letters.'; return draw(); }
  const num = q.replace(/[\s-]/g, ''); if (!film() && /^(\d{9}[\dXx]|\d{13})$/.test(num)) return code(num);
  a.hint = null; a.busy = true; a.done = q; a.got = null; a.mine = lib.list(sd, { q, sort: 'title', loose: false }).slice(0, 5).map(i => i.ref); draw(); try { a.got = await api('look?side=' + sd + '&q=' + encodeURIComponent(q)); keep(a.got.books); for (const s of a.got.series) named.set(s.id, { name: s.name, by: s.by }); } catch (e) { a.err = e.message; } a.busy = false; if (side === sd && page.p === 'add') draw();
}
/* suggestions while typing: what is in the library at once, then what the sources know. One question at a time, and always the newest words next, so fast typing never piles up */
const heard = new Map(); let hintT = 0, hinting = false;
const hintKey = (q, sd = side) => sd + ':' + q.trim().toLowerCase().replace(/\s+/g, ' ');
function hintList() {
  const a = AD(), q = (a.hint || '').trim(); if (q.length < 2 || page.p !== 'add') return ''; const got = heard.get(hintKey(q)) || a.last || { books: [], series: [], authors: [] }, into = page.into;
  const mine = lib.list(side, { q, sort: 'title' }).slice(0, 3), l = got.books.filter(b => !mine.some(m => (lib.find(side, b) || {}).id === m.id)).slice(0, 6);
  const row = (act, v, pic, t, small) => `<li><button type="button" class="hn" data-a="${act}" data-v="${esc(v)}">${pic}${text(t, small)}</button></li>`, sign = c => `<span class="hi" aria-hidden="true"><svg viewBox="0 0 24 24">${c}</svg></span>`;
  const h = [...mine.map(m => row('hbook', m.ref, cover(m), m.title, [sub(m), `<span class="nx">${esc(m.status ? S().status[m.status] : 'In your library')}</span>`].filter(Boolean).join('. '))), ...(into ? [] : got.series.map(s => row('hser', s.id, sign('<path d="M5 4v16M10 4v16M15 5l4 15"/>'), s.name, 'Series' + (s.by ? ' by ' + esc(s.by) : '')))), ...l.map(b => row('hbook', b.id, cover(b), b.title, film() ? sub(b) : [esc(b.by), b.year].filter(Boolean).join(', '))), ...got.authors.map(n => row('hwho', n, sign('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>'), n, S().by))];
  return h.length ? (got.fixed && !mine.length ? `<p class="sm dim">Did you mean <b>${esc(got.fixed)}</b>?</p>` : '') + `<ul>${h.join('')}</ul>` : '';
}
function paintHints(done) { const b = $('hints'); if (!b) return; b.innerHTML = hintList(); const n = b.querySelectorAll('.hn').length; if (done && $('hsay')) $('hsay').textContent = n ? plural(n, 'suggestion') : 'No suggestions'; }
function hint() { const a = AD(); a.hint = a.q; clearTimeout(hintT); if (a.q.trim().length < 3) a.last = null; paintHints(); hintT = setTimeout(askHint, 280); }
async function askHint() {
  const a = AD(), sd = side, q = (a.hint || '').trim(), k = hintKey(q); if (hinting || q.length < 3 || /^[\d\s-]{9,}$/.test(q) || !acc.key || !navigator.onLine) return; if (heard.has(k)) { a.last = heard.get(k); return paintHints(true); }
  hinting = true; let d = null; try { d = await api('hint?side=' + sd + '&q=' + encodeURIComponent(q), { quiet: true }); } catch (e) {} hinting = false;   // no list is no trouble: Search still works, and says what is wrong
  if (d) { if (d.full && side === sd) keep(d.books); if (heard.size > 200) heard.clear(); heard.set(k, d); } if (side !== sd || page.p !== 'add') return; const now = (a.hint || '').trim(); if (now.length >= 3 && d) { a.last = d; paintHints(hintKey(now) === k); } if (now && hintKey(now) !== k) askHint();
}
const hideHints = () => { clearTimeout(hintT); AD().hint = null; AD().last = null; paintHints(); };
function hintKeys(e) {
  const l = [...document.querySelectorAll('#hints .hn')], i = l.indexOf(document.activeElement); if (e.key === 'Escape' && l.length) { hideHints(); $('aq').focus(); return e.preventDefault(); } if (!l.length || !/^Arrow(Up|Down)$/.test(e.key) || (i < 0 && document.activeElement !== $('aq'))) return;
  e.preventDefault(); const j = i + (e.key === 'ArrowDown' ? 1 : -1); j < 0 ? $('aq').focus() : l[Math.min(j, l.length - 1)].focus();
}
/* similar titles, at the bottom of a book's or movie's page: asked only when somebody scrolls near it, so opening a page costs no lookups, kept until the app is closed, and never saved. What is already read, watched or given up on is left out */
const like = new Map(), likeKey = ref => side + ':' + ref;
function likeInner(ref) {
  const w = like.get(likeKey(ref)); if (!w || w.busy) return '<p class="dim">Looking.</p>'; if (w.err) return `<p class="dim">${esc(w.err)}</p>${btn('lagain', 'Try again', { v: ref })}`;
  const l = w.books.filter(b => { const it = lib.find(side, b); return !it || !(it.done || it.status === 'quit'); }), n = w.all ? l.length : 5; return l.length ? lst(l.slice(0, n).map(b => addRow({ ...b, series: [] }))) + (l.length > n ? btn('lmore', 'Show more', { v: ref }) : '') : `<p class="dim">${w.books.length ? `You have ${S().did} the similar ones we know of.` : `No similar ${S().many} found for this one.`}</p>`;
}
function likeCard(ref) { return `<section class="card" id="like" data-ref="${esc(ref)}"><h2>Similar ${S().many}</h2><div id="liki">${likeInner(ref)}</div></section>`; }
async function askLike(ref, x) {
  const sd = side, k = likeKey(ref); like.set(k, { busy: true }); let w; if (!acc.key) w = { err: 'Sign in to see similar ones.' }; else try { w = await api('similar?side=' + sd + '&id=' + encodeURIComponent(ref) + '&t=' + encodeURIComponent(x.title || '') + '&a=' + encodeURIComponent(String(x.by || '').split(',')[0]) + '&y=' + (x.year || ''), { quiet: true }); if (side === sd) keep(w.books); } catch (e) { w = { err: navigator.onLine ? e.message : 'This needs a signal.' }; }
  like.set(k, w); paintLike(ref, sd);
}
let likeEye = null;
function watchLike() { if (likeEye) likeEye.disconnect(); const c = $('like'); if (!c || like.has(likeKey(c.dataset.ref))) return; likeEye = new IntersectionObserver(e => { if (!e.some(x => x.isIntersecting)) return; likeEye.disconnect(); const ref = c.dataset.ref, x = info(ref); if (c.isConnected && x && !like.has(likeKey(ref))) askLike(ref, x); }, { root: $('main'), rootMargin: '250px' }); likeEye.observe(c); }
function paintLike(ref, sd = side) { if (side === sd && $('like') && $('like').dataset.ref === ref) $('liki').innerHTML = likeInner(ref); }
/* remember what was looked at. "was" means the source calls this book by a newer number now */
function keep(l) { for (const b of l) { peek.set(b.id, b); if (b.was) peek.set(b.was, b); for (const s of b.series || []) if (!named.has(s.id)) named.set(s.id, { name: s.name, by: film() ? '' : b.by }); } }
async function code(c) {
  const a = AD(), had = !page.into && lib.byCode(side, isbn13(c)); a.err = ''; if (had && page.p === 'add') { open('item', { ref: had.ref }); return toast('You already have this one'); } a.busy = true; if (page.p === 'add') draw();
  try { const d = await api('code?side=books&c=' + encodeURIComponent(c)); keep([d.book]); a.busy = false; const it = lib.find(side, d.book); if (it) lib.learnCodes(side, it.ref, [isbn13(c)]); if (page.p === 'add') { if (page.into) { a.mine = []; a.got = { books: [d.book], series: [] }; draw(); } else { open('item', { ref: it ? it.ref : d.book.id }); toast(it ? 'You already have this one' : 'Found it. Tap how you want to add it.'); } } }
  catch (e) { a.busy = false; a.err = e.message; if (page.p === 'add') draw(); }
}
const asking = new Set();
async function fetchBook(ref) { if (page.err || asking.has(ref)) return; const me = page, sd = side; asking.add(ref); try { const d = await api('books?side=' + sd + '&ids=' + encodeURIComponent(ref)); keep(d.books); if (!d.books.length) me.err = `This ${SIDES[sd].one} could not be found.`; } catch (e) { me.err = e.message; } asking.delete(ref); if (page === me) draw(); }
async function fetchSeries(sid, quiet, sd = side) {
  if (asking.has(sid) || (page.err && !quiet)) return; const me = sd === side ? page : null; asking.add(sid);
  try { const d = await api('list?side=' + sd + '&id=' + encodeURIComponent(sid), { quiet }); if (d.items.length) lib.learnSeries(sd, sid, d.items, d.offer); else if (page === me) me.err = 'The source has no list for this series.'; } catch (e) { if (page === me) me.err = e.message; }
  asking.delete(sid); if (page === me ? page.sid === sid : TABS.includes(page.p)) refresh();
}
/* where to watch: asked only when a movie is opened, kept until the app is closed, and never saved. JustWatch must be named wherever it shows */
const wtw = new Map();
function watchInner(ref) {
  const w = wtw.get(ref); if (!w || w.busy) return '<p class="dim">Looking.</p>'; if (w.err) return `<p class="dim">${esc(w.err)}</p>${btn('wagain', 'Try again', { v: ref })}`;
  const l = [['Streaming', w.stream], ['Free', w.free], ['Rent', w.rent], ['Buy', w.buy]].filter(x => x[1].length); return (l.length ? `<dl class="wt">${l.map(([n, x]) => `<dt>${n}</dt><dd>${esc(x.join(', '))}</dd>`).join('')}</dl>` : '<p>Not on any service in Canada that we know of.</p>') + `<p class="sm dim">Information from JustWatch.</p>${w.link ? `<a class="btn" href="${esc(w.link)}" target="_blank" rel="noopener">Links to these, on TMDB</a>` : ''}`;
}
function watchCard(ref) { if (!wtw.has(ref)) askWatch(ref); return `<section class="card" id="wtw" data-ref="${esc(ref)}"><h2>Where to watch in Canada</h2><div id="wti">${watchInner(ref)}</div></section>`; }
async function askWatch(ref) {
  wtw.set(ref, { busy: true }); let w; try { w = await api('watch?side=movies&id=' + encodeURIComponent(ref), { quiet: true }); } catch (e) { w = { err: navigator.onLine ? e.message : 'This needs a signal.' }; }
  wtw.set(ref, w); if ($('wtw') && $('wtw').dataset.ref === ref) $('wti').innerHTML = watchInner(ref);
}
/* covers, descriptions and tags for what does not have them yet: 40 books or 20 movies at a time, quietly */
let filling = false; const missed = new Set();
async function fill() {
  if (filling || !acc.key || !navigator.onLine) return; filling = true;
  try { for (const [sd, pre, most] of side === 'movies' ? [['movies', 'tm', 20], ['books', 'hc', 40]] : [['books', 'hc', 40], ['movies', 'tm', 20]]) for (let i = 0; i < 100; i++) {
    const l = lib.need(sd, 30 * 864e5).filter(r => r.startsWith(pre) && !missed.has(r)).slice(0, most); if (!l.length) break;
    const d = await api('books?side=' + sd + '&ids=' + l.join(','), { quiet: true }); for (const b of d.books) lib.learn(sd, b); for (const r of l) if (!d.books.some(b => b.id === r || b.was === r)) missed.add(r); refresh();
  }
  for (let i = 0; i < 40; i++) { const l = lib.needCodes('books', 90 * 864e5).filter(r => !missed.has('n' + r)).slice(0, 40); if (!l.length) break; const d = await api('isbns?ids=' + l.join(','), { quiet: true }); for (const r of l) { missed.add('n' + r); lib.learnCodes('books', r, d.list[r] || [], true); } } } catch (e) { if (!(e instanceof Trouble)) console.error(e); } filling = false;
}
/* series lists that are missing (a new phone) or a week old: one after another, so a big library never asks for everything at once */
let freshing = false, triedOn = ''; const tried = new Set();
async function freshen() {
  if (freshing || !acc.key || !navigator.onLine) return; freshing = true; const now = side; if (triedOn !== today()) { tried.clear(); triedOn = today(); }
  /* the side being looked at first, then the other one, so its news shows too */
  for (const sd of [now, now === 'books' ? 'movies' : 'books']) { let old = 0; for (const s of lib.allSeries(sd).filter(s => !s.own && s.at < Date.now() - 7 * 864e5).sort((a, b) => a.at - b.at)) { if (tried.has(s.id) || (s.at && ++old > 4) || side !== now || !navigator.onLine) continue; tried.add(s.id); await fetchSeries(s.id, true, sd); } } freshing = false; fill(); if (side !== now) freshen();
}

/* ---------- celebrations ---------- */
function party() { if (calm()) return; const b = document.createElement('div'); b.id = 'party'; b.innerHTML = Array.from({ length: 46 }, (_, i) => { const a = Math.random() * 6.28, r = 90 + Math.random() * 260; return `<i style="background:${['#f0ab3f', '#1f8a5c', '#ff7a66', '#5b8def', '#f4ead2'][i % 5]};--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r + 160)}px;--r:${Math.round(Math.random() * 900 - 450)}deg"></i>`; }).join(''); document.body.append(b); setTimeout(() => b.remove(), 1800); }
const pop = v => { const b = document.querySelector(`[data-a="tick"][data-v="${CSS.escape(v)}"]`); if (b) b.classList.add('pop'); };
/* change ticks in a series, then cheer if that finished it */
function ticks(sid, list, on, msg, date) {
  const was = lib.series(side, sid, named.get(sid)), undo = act(null, () => { if (!was.on) lib.follow(side, { id: sid, name: was.name, by: was.by }); lib.tick(side, list, on, sid, date); }), s = lib.series(side, sid), full = on && was.state === 'going' && s.state !== 'going' && !s.partial;
  if (list.length === 1 && on) pop(list[0].id); if (full) { party(); msg = s.state === 'complete' ? `You finished ${s.name}!` : `All caught up on ${s.name}`; } if (msg) toast(msg, () => { undo(); draw(); toast('Undone'); });
}

/* ---------- pop-ups for tags and series ---------- */
/* one tag picker for one book, several, or a whole series. A tag shows as on when every one of them has it. */
function tagSheet(ids, title) {
  const paint = first => { const its = ids.map(i => lib.get(side, i.slice(side.length + 3))).filter(Boolean), l = lib.tags(side).filter(t => !t.hidden), h = `<h3 id="sh">${esc(title)}</h3><div class="pk">${l.map(t => `<button data-t="${esc(t.key)}" aria-pressed="${its.length > 0 && its.every(it => it.tags.some(x => x.key === t.key))}">${esc(t.name)}</button>`).join('')}</div><form id="ntf"><label for="ntn">New tag</label><input class="field" id="ntn" maxlength="30" autocomplete="off"><button class="btn">Make and add it</button></form><button class="btn pri" data-a="shut">Done</button>`; if (first) sheet(h); else { const y = $('sb').scrollTop; $('sb').innerHTML = h; $('sb').scrollTop = y; } $('ntf').onsubmit = e => { e.preventDefault(); const n = $('ntn').value; if (!tagKey(n)) return; act(ids.length > 1 ? `Tagged ${plural(ids.length, S().one)} ${n.trim()}` : null, () => { const k = lib.newTag(side, n); for (const i of ids) lib.tagItem(side, i, k, true); }); paint(); }; };
  paint(true); $('sb').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const k = b.dataset.t, on = b.getAttribute('aria-pressed') !== 'true', n = lib.tag(side, k).name; act(ids.length > 1 ? (on ? `Tagged ${plural(ids.length, S().one)} ${n}` : `Took ${n} off ${plural(ids.length, S().one)}`) : null, () => { for (const i of ids) lib.tagItem(side, i, k, on); }); paint(); const x = $('sb').querySelector(`[data-t="${CSS.escape(k)}"]`); if (x) x.focus({ preventScroll: true }); };
}
const form = (h, label, value, ok, fn, more = '') => { sheet(`<h3 id="sh">${esc(h)}</h3><form id="ff"><label for="fv">${esc(label)}</label><input class="field" id="fv" maxlength="80" autocomplete="off" value="${esc(value)}"><p class="err" id="fe" role="alert" hidden style="margin:10px 0 0"></p><button class="btn pri">${esc(ok)}</button></form>${more}`); $('sb').onclick = null; $('ff').onsubmit = e => { e.preventDefault(); const v = $('fv').value.trim(); if (!v) return; const err = fn(v); if (err) { $('fe').textContent = err; $('fe').hidden = false; } }; };
const cur = () => lib.series(side, page.sid, named.get(page.sid)), one = ref => lib.get(side, ref), entry = (v, s = cur()) => [...s.main, ...s.extras, ...s.coming].find(e => e.id === v);

/* ---------- what every button does ---------- */
/* tapping the ✕ must not take the keyboard away */
document.addEventListener('mousedown', e => { if (e.target.closest('.cx,.hn')) e.preventDefault(); });
const A = {
  emptyq(v) { const q = $(v); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); $(v).focus(); },
  /* suggestions */
  hbook(v) { const into = page.into, a = AD(); clearTimeout(hintT); if (!into) return open('item', { ref: v }); hideHints(); a.err = ''; a.mine = lib.get(side, v) ? [v] : []; a.got = { books: [], series: [] }; if (a.mine.length) return draw(); const me = page; a.busy = true; draw(); api('books?side=' + side + '&ids=' + encodeURIComponent(v)).then(d => { keep(d.books); a.got = { books: d.books, series: [] }; }, e => { a.err = e.message; }).then(() => { a.busy = false; if (page === me) draw(); }); },
  hser(v) { const s = ((AD().last || {}).series || []).find(x => x.id === v); if (s) named.set(s.id, { name: s.name, by: s.by }); clearTimeout(hintT); open('ser', { sid: v }); }, hwho(v) { $('aq').blur(); search(v); },
  lagain(v) { askLike(v, info(v)); paintLike(v); }, lmore(v) { like.get(likeKey(v)).all = true; paintLike(v); },
  ...acc.A, ...ex.A, ...fam.A, ...hlp.A, side(v) { side = v; mem.set('side', v); const t = TABS.includes(page.p) ? page.p : 'home'; page = { p: t, tab: t, side }; history.replaceState(page, ''); show(0); freshen(); },
  sidein(v) { side = v; mem.set('side', v); page.side = v; history.replaceState(page, ''); draw(); },
  tab(v) { if (page.p === v && !page.into) { $('main').scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); return; } open(v); },
  go(v) { open(v, { sid: page.sid }); }, back() { history.state && history.state.root ? A.tab('home') : history.back(); }, item(v) { open('item', { ref: v }); }, ser(v) { open('ser', { sid: v }); }, shut() { shut(); },
  datap() { open('data'); }, tagsp() { open('tagman'); }, wagain(v) { wtw.delete(v); askWatch(v); $('wti').innerHTML = watchInner(v); }, more() { page.more = true; draw(); }, retry() { page.err = null; draw(); },
  /* home */
  newsx(v) { const l = lib.news(side).filter(x => x.e.id === v); if (l.length) act(`Put away ${l[0].e.title}`, () => lib.putAway(side, l)); }, newsall() { const l = lib.news(side).slice(0, 12); act(`Put away ${plural(l.length, 'new title')}`, () => lib.putAway(side, l)); },
  finish(v) { const it = one(v); act(`Finished ${it.title}`, () => lib.setStatus(it, 'done')); },
  begin(v, b) { const s = lib.series(side, b.dataset.s), e = s.next; if (film()) return ticks(s.id, [e], true, `Watched ${e.title} today`, today()); act(`Started ${e.title}`, () => { const i = e.item ? e.item.id : lib.add(side, e); lib.edit(i, { ['in:' + s.id]: e.pos ?? '' }); lib.setStatus(lib.get(side, i.slice(side.length + 3)), 'now'); }); },
  show(v) { Object.assign(L(), { status: v, tags: [], q: '', sel: null }); open('library'); },
  /* library */
  fstat(v) { L().status = v; L().n = 60; draw(); }, funtag(v) { L().tags = L().tags.filter(t => t !== v); draw(); }, fclear() { Object.assign(L(), { q: '', status: '', tags: [] }); draw(); }, grid() { L().grid = !L().grid; mem.set('grid-' + side, L().grid ? 'grid' : 'list'); draw(); },
  tagshow(v) { const f = L(); f.tags = page.p === 'tags' && f.tags.length && !f.tags.includes(v) ? [...f.tags, v] : [v]; if (page.p !== 'tags') Object.assign(f, { q: '', status: '' }); f.n = 60; f.sel = null; open('library'); },
  select() { L().sel = L().sel ? null : new Set(); draw(); }, pick(v) { const s = L().sel, i = id(v); s.has(i) ? s.delete(i) : s.add(i); const y = $('main').scrollTop; results(); $('main').scrollTop = y; const b = document.querySelector(`[data-a="pick"][data-v="${CSS.escape(v)}"]`); if (b) b.focus({ preventScroll: true }); }, selall() { L().sel = new Set(lib.list(side, L()).map(i => i.id)); results(); }, tagsel() { tagSheet([...L().sel], 'Tag ' + plural(L().sel.size, S().one)); },
  /* add */
  plus(v) { const b = peek.get(v) || info(v); if (page.into) { const s = lib.series(side, page.into); act(`Added to ${s.name}`, () => lib.addTo(side, page.into, { ...b, id: v })); if (film()) learnt(v); } else act(`Added to ${S().status.want}`, () => lib.add(side, b, 'want')); },
  hand() {
    sheet(`<h3 id="sh">Type it in</h3><form id="hf"><label for="ht">Title</label><input class="field" id="ht" maxlength="200" autocomplete="off" required value="${esc(/^[\d -]+$/.test(AD().q) ? '' : AD().q)}"><label for="hb">${S().by}</label><input class="field" id="hb" maxlength="120" autocomplete="off"><label for="hy">Year</label><input class="field" id="hy" inputmode="numeric" maxlength="4" autocomplete="off"><button class="btn pri">Add it</button></form>`);
    $('hf').onsubmit = e => { e.preventDefault(); const t = $('ht').value.trim(), y = +$('hy').value; if (!t) return; const b = { title: t, by: $('hb').value.trim(), year: y > 0 ? y : null, hand: 1 }, have = lib.find(side, b), into = page.into; let i; shut(); act(have ? null : `Added ${t}`, () => { i = lib.add(side, b, into ? null : 'want'); if (into) lib.addTo(side, into, { ...b, id: i.slice(side.length + 3) }); }); if (!into) open('item', { ref: i.slice(side.length + 3) }); if (have) toast('You already have this one'); };
  },
  scan() { sheet('<h3 id="sh">Scan a barcode</h3><video id="cam" playsinline muted autoplay></video><p id="camMsg" role="status">Starting the camera.</p>'); Scan.start($('cam'), m => { if ($('camMsg')) $('camMsg').textContent = m; }, c => { shut(); AD().q = c; code(c); }); },
  /* one book or movie */
  stat(v) {
    const it = one(page.ref), n = S().status[v]; if (!it) { const b = info(page.ref); act(`Added to ${n}`, () => { const i = lib.add(side, b, v); if (i !== id(page.ref)) page.ref = i.slice(side.length + 3); }); return; }
    if (it.status === v) return; if (!it.done || v === 'done') return void act(`Moved to ${n}`, () => lib.setStatus(it, v));
    sheet(`<h3 id="sh">You have ${S().did} this</h3><p>Should it still count as ${S().did}?</p>${btn('stat2', film() ? (v === 'want' ? 'Yes, I want to watch it again' : 'Yes, keep it counted') : `Yes, I'm going to ${n === S().status.now ? 'read it again' : 'keep it counted'}`, { c: 'pri', v: 'k' + v })}${btn('stat2', `No, I marked it by mistake`, { v: 'm' + v })}`);
  },
  stat2(v) { shut(); act(`Moved to ${S().status[v.slice(1)]}`, () => lib.setStatus(one(page.ref), v.slice(1), { mistake: v[0] === 'm' })); },
  again() { const it = one(page.ref); act(`${S().again}: ${plural(it.plays.length + 1, 'time')} now`, () => lib.addPlay(it.id, today())); },
  ptoday(v) { act('Watched today', () => lib.edit(v, { date: today() })); },
  unplay(v) { act('Removed that time', () => lib.edit(v, { del: 1 })); },
  star(v) { const it = one(page.ref), n = +v; quick(() => lib.edit(it.id, { rating: it.rating === n ? n - .5 : it.rating === n - .5 ? null : n })); draw(); }, own() { const it = one(page.ref); lib.act(() => lib.edit(it.id, { owned: it.owned ? null : 1 })); draw(); }, fmt(v) { const it = one(page.ref); quick(() => lib.edit(it.id, { format: it.format === v ? null : v })); draw(); },
  priv() { const it = one(page.ref); lib.act(() => lib.edit(it.id, { priv: it.priv ? null : 1 })); draw(); toast(it.priv ? 'Follows what you share again' : 'Kept off the family shelf' + (navigator.onLine ? '' : ' as soon as there is signal')); },
  tagedit() { tagSheet([id(page.ref)], 'Tags'); }, del() { const it = one(page.ref); act(`Removed ${it.title}`, () => lib.remove(it.id)); if (!info(page.ref)) A.back(); },
  fix() { const it = one(page.ref); sheet(`<h3 id="sh">Fix the title or ${S().by.toLowerCase()}</h3><form id="hf"><label for="ht">Title</label><input class="field" id="ht" maxlength="200" required value="${esc(it.title)}"><label for="hb">${S().by}</label><input class="field" id="hb" maxlength="120" value="${esc(it.by)}"><label for="hy">Year</label><input class="field" id="hy" inputmode="numeric" maxlength="4" value="${esc(it.year || '')}"><button class="btn pri">Save</button></form>`); $('hf').onsubmit = e => { e.preventDefault(); const t = $('ht').value.trim(), f = { title: t, by: $('hb').value.trim(), year: +$('hy').value || null, fixed: 1 }; if (!t) return; shut(); act('Saved', () => lib.edit(it.id, f)); }; },
  addto() { const l = lib.allSeries(side).sort((a, b) => b.own - a.own || a.name.localeCompare(b.name)); sheet(`<h3 id="sh">Add to a series</h3>${l.map(s => btn('addto2', s.name, { v: s.id })).join('')}${btn('newser', 'Make a new series', { c: 'pri' })}`); },
  addto2(v) { const it = one(page.ref), s = lib.series(side, v); shut(); act(`Added to ${s.name}`, () => lib.addTo(side, v, it)); },
  /* series */
  newser() { const it = page.p === 'item' ? one(page.ref) : null; form('Make a series', 'Name', '', 'Make it', v => { let i; shut(); act(null, () => { i = lib.makeSeries(side, v); if (it) lib.addTo(side, i, it); }); open('ser', { sid: i }); }); },
  keep() { const s = cur(); act(`Added to your series`, () => lib.follow(side, s)); }, addin() { AD().got = AD().hint = null; AD().mine = []; AD().done = AD().q = ''; open('add', { into: page.sid, sid: page.sid }); },
  tick(v) { const e = entry(v), on = !(e.item && e.item.done); if (!on && e.item.plays.some(p => p.date)) return ticks(page.sid, [e], false, `Took the tick off ${e.title}`); ticks(page.sid, [e], on); },
  all() { const s = cur(), l = s.main.filter(e => !(e.item && e.item.done)); ticks(page.sid, l, true, `Ticked ${plural(l.length, S().one)}`); },
  rest() { const s = cur(), l = s.main.filter(e => !e.item || (!e.item.done && !e.item.status)); act(`Added ${plural(l.length, S().one)} to ${S().status.want}`, () => { if (!s.on) lib.follow(side, s); for (const e of l) { const i = e.item ? e.item.id : lib.add(side, e, 'want'); lib.edit(i, { status: 'want', ['in:' + s.id]: e.pos ?? '' }); } }); },
  unfollow() { const s = cur(); act(s.own ? `Deleted ${s.name}` : `Removed ${s.name}. Your ${S().many} stay.`, () => lib.unfollow(side, s.id)); if (s.own) A.back(); },
  tagser() { const s = cur(), l = [...s.main, ...s.extras].filter(e => e.item).map(e => e.item.id); tagSheet(l, `Tag ${plural(l.length, S().one)} of this series`); },
  rename() { const s = cur(); form('Rename this series', 'Name', s.name, 'Save', v => { shut(); act('Renamed', () => lib.rename(side, s.id, v)); }); }, reset() { act('Back to the original list', () => lib.resetSeries(side, page.sid)); },
  mv(v, b) { const l = cur().main.map(e => e.id), i = l.indexOf(v), j = i + +b.dataset.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; lib.act(() => lib.setOrder(side, page.sid, l)); draw(); const n = [...document.querySelectorAll('[data-a="mv"]')].find(x => x.dataset.v === v && x.dataset.d === b.dataset.d); if (n && !n.disabled) n.focus({ preventScroll: true }); },
  entry(v) {
    const s = cur(), e = entry(v, s), kind = s.extras.includes(e) ? 'extra' : 'main', soon = s.coming.includes(e), idx = s.main.indexOf(e); let k = kind, w = soon ? 'soon' : 'out';
    sheet(`<h3 id="sh">${esc(e.title)}</h3><form id="ef">${film() ? '' : `<label for="en">Number in the series</label><input class="field" id="en" inputmode="decimal" maxlength="6" autocomplete="off" value="${esc(e.pos ?? '')}">`}${idx >= 0 ? `<label for="ep">Place in my order (1 to ${s.main.length})</label><input class="field" id="ep" inputmode="numeric" maxlength="4" autocomplete="off" value="${idx + 1}">` : ''}<div class="lb" style="margin-bottom:6px">Counts as</div><div class="seg" role="group" aria-label="Counts as"><button type="button" data-k="main">Main ${S().one}</button><button type="button" data-k="extra">Extra</button></div><div class="lb" style="margin-bottom:6px">Is it out?</div><div class="seg" role="group" aria-label="Is it out"><button type="button" data-w="out">Out now</button><button type="button" data-w="soon">Coming</button></div><button class="btn pri">Save</button></form>${btn('unentry', 'Take it out of this series', { c: 'bad', v })}`);
    const paint = () => { for (const b of $('sb').querySelectorAll('[data-k]')) b.setAttribute('aria-pressed', b.dataset.k === k); for (const b of $('sb').querySelectorAll('[data-w]')) b.setAttribute('aria-pressed', b.dataset.w === w); }; paint(); $('sb').onclick = x => { const b = x.target.closest('[data-k],[data-w]'); if (!b) return; if (b.dataset.k) k = b.dataset.k; else w = b.dataset.w; paint(); };
    $('ef').onsubmit = x => { x.preventDefault(); const t = $('en') ? $('en').value.trim().replace(',', '.') : String(e.pos ?? ''), n = t === '' ? null : +t, f = {}, to = $('ep') ? Math.round(+$('ep').value) - 1 : idx; if (n !== null && !(n >= 0)) return toast('The number needs to be like 3 or 2.5'); if (n !== (e.pos ?? null)) f.pos = n; if (k !== kind) f.main = k === 'main' ? 1 : 0; if (w !== (soon ? 'soon' : 'out')) f.out = w === 'out' ? 1 : 0; shut(); act('Saved', () => { lib.change(side, page.sid, v, f); if (idx >= 0 && to !== idx && to >= 0) { const l = s.main.map(y => y.id); l.splice(idx, 1); l.splice(Math.min(to, l.length), 0, v); lib.setOrder(side, page.sid, l); } }); };
  },
  offeryes(v) { const s = cur(), e = s.offer.find(x => x.id === v); act(`Added to ${s.name}`, () => { if (!s.on) lib.follow(side, s); lib.addTo(side, s.id, e); }); }, offerno(v) { const s = cur(); act('Not shown again', () => { if (!s.on) lib.follow(side, s); lib.change(side, s.id, v, { del: 1 }); }); },
  ordmode(v) { const s = cur(); act(v ? 'In release order' : 'In your order', () => lib.edit('s:' + side + ':' + s.id, { rel: v ? 1 : null })); },
  unentry(v) { shut(); act('Taken out of this series', () => lib.removeFrom(side, page.sid, v)); },
  /* tags */
  tag(v) { const t = lib.tag(side, v); sheet(`<h3 id="sh">${esc(t.name)}</h3>${btn('trename', 'Rename', { v })}${btn('tmerge', 'Merge into another tag', { v })}${btn('thide', t.hidden ? 'Show it again' : 'Hide it', { v })}${btn('tdel', 'Delete it', { c: 'bad', v })}<p class="sm dim" style="margin:12px 0 0">Deleting a tag never deletes a ${S().one}.</p>`); },
  trename(v) { form('Rename this tag', 'Name', lib.tag(side, v).name, 'Save', n => { let r; const c = lib.tagNamed(side, n); if (c && c.key !== v) return `You already have ${c.name}. Merge them instead.`; shut(); act('Renamed', () => { r = lib.renameTag(side, v, n); }); }); },
  tmerge(v) { const t = lib.tag(side, v); sheet(`<h3 id="sh">Merge ${esc(t.name)} into</h3><div class="pk">${lib.tags(side).filter(x => x.key !== v).map(x => `<button data-a="tmerge2" data-v="${esc(x.key)}" data-f="${esc(v)}">${esc(x.name)}</button>`).join('')}</div>`); }, tmerge2(v, b) { const f = b.dataset.f, n = lib.tag(side, f).name; shut(); act(`Merged ${n} into ${lib.tag(side, v).name}`, () => lib.mergeTag(side, f, v)); },
  thide(v) { const t = lib.tag(side, v); shut(); act(t.hidden ? `${t.name} shows again` : `Hid ${t.name}`, () => lib.hideTag(side, v, !t.hidden)); }, tdel(v) { const t = lib.tag(side, v); shut(); act(`Deleted ${t.name}`, () => lib.deleteTag(side, v)); },
  /* settings */
  text(v) { mem.set('text', v); draw(); }, theme(v) { mem.set('theme', v); draw(); },
  wipe() { lib.clearOut(); peek.clear(); missed.clear(); tried.clear(); wtw.clear(); like.clear(); heard.clear(); caches.delete('sagapulse-covers').catch(() => {}); caches.keys().then(ks => ks.filter(k => k.startsWith('sagapulse-posters-')).forEach(k => caches.delete(k))).catch(() => {}); toast('Cleared. It comes back when there is signal.'); draw(); fill(); freshen(); },
  async src() { $('src').textContent = 'Checking.'; try { const d = await api('state'); if ($('src')) $('src').innerHTML = d.sources.map(s => `<span style="display:block" class="${s.key && !s.err ? '' : 'note'}">${esc(s.name)}: ${esc(!s.key ? 'its key has not been added in Cloudflare' : s.err || 'working' + (s.daily ? ', ' + s.daily : ''))}</span>`).join(''); } catch (e) { if ($('src')) $('src').textContent = e.message; } },
  async check() { try { const b = await live(); b === BUILD ? toast(`You have the latest version (${BUILD})`) : update(b); } catch (e) { toast(e instanceof TypeError ? 'Checking for updates needs a connection' : 'Could not check right now'); } }, update() { update(newer); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const f = A[b.dataset.a]; if (f) f(b.dataset.v, b); });

/* ---------- updates: the server says which version is newest ---------- */
let newer = null, looked = 0;
async function live() { const r = await fetch('/api/health?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('health'); const b = (await r.json()).build; if (!b) throw new Error('health'); return WhatsNew.now(b); }
/* the saved copies are left alone here: the new service worker saves its own first, then clears the old one, so there is always one to open with no signal */
async function update(b) { mem.set('updTo', JSON.stringify({ b, at: Date.now(), n: ((JSON.parse(mem.get('updTo') || 'null') || {}).b === b ? 1 : 0) })); try { const r = await navigator.serviceWorker.getRegistration(); if (r) await Promise.race([r.update(), new Promise(k => setTimeout(k, 4000))]); } catch (e) {} location.reload(); }
async function quiet() { if (Date.now() - looked < 8000 || document.hidden) return; looked = Date.now(); try { const b = await live(); if (b !== BUILD) { newer = b; if (mem.get('updSeen') !== b) { const ls = await WhatsNew.get(b), bar = $('upd').querySelector('.in'); WhatsNew.banner(bar, bar.querySelector('span'), ls); mem.set('updSeen', b); $('upd').hidden = false; } } } catch (e) {} }
{ const told = WhatsNew.after(() => Scan.live), t = JSON.parse(mem.get('updTo') || 'null'); if (t) { if (t.b === BUILD) { mem.set('updTo', null); if (!told) setTimeout(() => toast('Updated to ' + BUILD), 400); } else if (!t.n && Date.now() - t.at < 120000) setTimeout(() => update(t.b), 6000); else mem.set('updTo', null); } }

/* ---------- start ---------- */
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (Scan.live) shut(); } else { quiet(); fill(); freshen(); refresh(); acc.run(); } if (document.hidden) acc.run(); });
addEventListener('online', () => { if (page.err) { page.err = null; refresh(); } quiet(); acc.run().then(() => { fill(); freshen(); acc.others(); }); });
(async () => {
  page = { p: 'home', tab: 'home', side, root: true }; history.replaceState(page, ''); look(); let sync = null;
  try { const [m, o] = await Promise.all([acc.store.all('mine'), acc.store.all('out')]); lib.merge(m.filter(r => r.id[0] !== '~')); sync = m.find(r => r.id === '~sync'); for (const x of o) lib.out.set(x.k, x.x); lib.touch(); const old = lib.expire(140 * 864e5); if (old.length) acc.store.del('out', old).catch(() => {}); } catch (e) { toast('This browser will not save anything (a private window?). Your changes are lost when you close it.', null, 12000); }
  const mid = acc.start(); if (mid) open('signin'); else draw(); hlp.begin(mid);
  if ('BroadcastChannel' in window) { chan = new BroadcastChannel('sagapulse-' + acc.who); chan.onmessage = e => { lib.merge(e.data); refresh(); }; }   // the same library open twice
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.addEventListener('controllerchange', quiet)).catch(() => {});
  setTimeout(quiet, 2500); await acc.begin(sync); fam.warm(); fill(); freshen();
})();
window.__saga = { lib, acc, hlp, bdg, fam };
})();
