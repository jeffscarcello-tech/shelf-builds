/* The family shelf: what others chose to share, and what this library shares. The server decides what may be seen (accounts.js); nothing of someone else's is ever saved on this phone.
   A list is on only while the server says so, so turning one on or off needs a signal. The screens and helpers of app.js come in through "ui". */
function makeFamily(ui) {
  const { $, esc, plural, toast, btn, sbox, sortBox, seg, text, lst, cover, sub, empty, open, draw, refresh, acc, mem, lib, Trouble } = ui, OLD = 60000;
  let all = null, busy = false, err = '', at = 0, moving = false, Q = { q: '', k: '', n: 40 }; const shelves = new Map(), asked = new Set();
  const S = () => ui.S(), lists = () => [...S().order.filter(k => k !== 'quit'), ...(ui.side === 'books' ? ['own'] : [])], label = k => (k === 'own' ? 'Owned books' : S().status[k]), kinds = on => on.filter(k => k.startsWith(ui.side + ':')).map(k => k.split(':')[1]).sort((a, b) => lists().indexOf(a) - lists().indexOf(b)), names = on => kinds(on).map(label).join(', '), who = p => p.name || 'Someone', words = e => (e instanceof Trouble ? e.message : (console.error(e), 'Something went wrong. Try again.'));
  const sides = () => seg('sidein', [['books', 'Books'], ['movies', 'Movies']], ui.side, 'Books or movies') + '<div style="height:12px"></div>', here = () => (acc.me ? acc.me.people.find(p => p.id === acc.who) : null) || {};
  const got = d => { all = d; at = Date.now(); err = ''; };
  async function load() { if (busy || Date.now() - at < OLD) return; busy = true; try { got(await acc.need('family')); } catch (e) { err = words(e); at = Date.now(); } busy = false; if (ui.page().p === 'family') refresh(); }
  /* one person's shelf, asked for again once it is a minute old, so something no longer shared goes away */
  async function shelf(pid, side) {
    const k = pid + ':' + side, x = shelves.get(k) || { d: null, err: '', at: 0 }; shelves.set(k, x); if (x.busy || Date.now() - x.at < OLD) return x; x.busy = true;
    try { x.d = await acc.need(`family?pid=${encodeURIComponent(pid)}&side=${side}`); x.err = ''; } catch (e) { x.d = null; x.err = words(e); } x.at = Date.now(); x.busy = false; const p = ui.page(); if (p.p === 'shelf' && p.pid === pid && ui.side === side) refresh(); return x;
  }
  /* ---------- Borrow, don't buy: who in the family owns a book. The whole list is asked for at once, so a search in a shop is quick. It is kept only until the app is closed ---------- */
  const FMT = { paper: 'on paper', ebook: 'as an ebook', audio: 'as an audiobook' }, own = { at: 0, busy: false, l: null, err: '' };
  async function owners() {
    if (own.busy || !acc.signed || Date.now() - own.at < (own.err ? 5000 : OLD)) return; own.busy = true;
    try { own.l = (await acc.need('family?own=1')).owners.filter(p => p.id !== acc.who).map(p => { const refs = new Map(), keys = new Map(); for (const x of p.items) { x.k = bookKey(x.title, x.by); x.h = norm(x.title) + ' ' + norm(x.by); refs.set(x.ref, x); if (x.k && !keys.has(x.k)) keys.set(x.k, x); } return { ...p, refs, keys }; }); own.err = ''; mem.set('famown', own.l.length ? '1' : null); } catch (e) { own.l = null; own.err = navigator.onLine && !/No signal/.test(e.message) ? words(e) : 'That needs a signal.'; }
    own.at = Date.now(); own.busy = false; ui.owned();
  }
  /* what the family can say about one book: { who: [names], line }. "" while nobody shares what they own (the phone remembers just that yes or no, so a missing signal is mentioned only when it matters). It never says "nobody owns it", because not everyone shares */
  function borrow(x) {
    if (!acc.signed || ui.side !== 'books' || !x) return { who: [], line: '' }; owners(); if (own.err) return { who: [], line: !mem.get('famown') ? '' : `Could not check what the family owns. ${own.err}` }; if (!own.l) return { who: [], line: 'Checking the family.', wait: true }; if (!own.l.length) return { who: [], line: '' };
    const k = bookKey(x.title, x.by), l = own.l.map(p => ({ p, x: p.refs.get(x.ref || x.id) || p.keys.get(k) })).filter(y => y.x); return l.length ? { who: l.map(y => who(y.p)), line: l.map(y => who(y.p) + ' owns it' + (FMT[y.x.format] ? ' ' + FMT[y.x.format] : '')).join('. ') + '. Ask before you buy.' } : { who: [], line: 'Nobody in the family is sharing a copy.' };
  }
  /* on a book's page, when it is not mine. Nothing at all while nobody shares, or before the first answer is in */
  const card = (x, it) => { if (it && it.owned) return ''; const b = borrow(x); return !b.line || b.wait ? '' : `<section class="card"><h2>In the family</h2><p class="${b.who.length ? 'nx' : 'dim'}">${esc(b.line)}</p></section>`; };
  /* typing in "Do I own this?": the family's books that match and are not already in the list above. One line for a book, however many own it */
  function borrowList(q, mine) {
    if (!acc.signed) return { l: [], line: '' }; owners(); if (own.err) return { l: [], line: !mem.get('famown') ? '' : `Could not check what the family owns. ${own.err}` }; if (!own.l) return { l: [], line: 'Checking the family.' };
    const w = norm(q).split(' ').filter(Boolean), l = [], seen = new Set(); if (w.length) for (const p of own.l) for (const x of p.items) { if (seen.has(x.ref) || seen.has(x.k) || !w.every(y => x.h.includes(y))) continue; const it = inMine(x); if (it && (it.owned || mine.has(it.id))) continue; seen.add(x.ref); if (x.k) seen.add(x.k); l.push(x); } return { l, line: '' };
  }
  const home = () => (acc.signed ? `<section class="card"><h2>Family shelf</h2><p class="dim">See what the family is sharing, and choose what you share.</p>${btn('family', 'Open the family shelf')}</section>` : '');
  const PAGES = {
    family() {
      if (!acc.signed) return empty('Sign in first', 'The family shelf is for people who are signed in.', btn('signin', 'Sign in', { c: 'pri' })); load();
      if (!all) return `<div class="card"><p class="${err ? 'err' : 'dim'}">${esc(err || 'Loading.')}</p>${err ? btn('famretry', 'Try again', { c: 'pri' }) : ''}</div>`;
      const m = S().many, me = here(), mine = (all.people.find(p => p.id === acc.who) || { on: [] }).on, others = all.people.filter(p => p.id !== acc.who && kinds(p.on).length), kept = lib.all(ui.side).filter(it => it.priv).length;
      let h = sides() + `<section class="card"><h2>Shared by the family</h2>${others.length ? lst(others.map(p => `<li class="it"><button class="go" data-a="shelf" data-v="${esc(p.id)}"><span class="ib" aria-hidden="true">${esc(who(p)[0].toUpperCase())}</span>${text(who(p), esc(names(p.on)))}<span class="nx" aria-hidden="true">›</span></button></li>`)) : `<p class="dim">Nobody else is sharing ${m} yet. Each person turns it on for themselves.</p>`}</section>`;
      h += `<section class="card"><h2>${me.kid ? esc(who(me)) + ' shares' : 'You share'}</h2>`; if (!all.can) return h + `<p>${kinds(mine).length ? esc(names(mine)) : `No ${m}.`}</p><p class="dim">A parent chooses what is shared from this library.</p></section>`;
      return h + `<p class="dim">Off until you turn it on. Everyone on the family list can then see it, children too.</p>${lists().map(k => `<button class="sw" role="switch" aria-checked="${mine.includes(ui.side + ':' + k)}" data-a="share" data-v="${ui.side}:${k}"><span>${esc(label(k))}</span></button>`).join('')}<p class="sm dim" style="margin-top:8px">They see ${ui.side === 'movies' ? 'titles, years' : 'titles, authors'} and covers, also of ${m} added later. Never ratings, notes, dates or tags, or what you ${ui.side === 'movies' ? 'own' : 'lend'} or didn't finish.${ui.side === 'movies' ? '' : ' Owned books also say paper, ebook or audio, so the family can borrow before they buy.'}</p><p class="sm dim">To keep one ${S().one} private, open it and turn on Keep it off the family shelf.${kept ? ` ${plural(kept, S().one)} ${kept === 1 ? 'is' : 'are'} kept private.` : ''}</p>${kinds(mine).length ? btn('shelf', 'See it as the family does', { v: acc.who }) : ''}</section>`;
    },
    shelf() {
      const pid = ui.page().pid, me = pid === acc.who; if (!acc.signed) return PAGES.family(); shelf(pid, ui.side); const x = shelves.get(pid + ':' + ui.side);
      if (!x.d) return sides() + `<div class="card"><p class="${x.err ? 'err' : 'dim'}">${esc(x.err || 'Loading.')}</p>${x.err ? btn('famretry', 'Try again', { c: 'pri' }) : ''}</div>`;
      const ks = kinds(x.d.on), l = lists().filter(k => ks.includes(k)); if (!l.length) return sides() + empty(`No ${S().many} shared`, me ? `The family sees none of your ${S().many}.` : `${who(x.d)} is not sharing ${S().many}.`); if (!l.includes(Q.k)) Q.k = '';
      return sides() + (me ? '<p class="note" style="margin:0 4px 12px">This is what the family sees.</p>' : '') + `${sbox('shq', 'aria-label="Search this shelf" placeholder="Search this shelf"', Q.q, 'margin-top:0')}${l.length > 1 ? `<div class="pk" style="margin-top:10px" role="group" aria-label="Show">${[['', 'All'], ...l.map(k => [k, label(k)])].map(([k, t]) => `<button data-a="shk" data-v="${k}" aria-pressed="${Q.k === k}">${esc(t)}</button>`).join('')}</div>` : ''}<div style="margin-top:10px">${sortBox('shs', [['added', 'Newest added'], ['oldest', 'Oldest added'], ['title', 'Title, A to Z'], ['by', S().by + ', A to Z']], mem.get('sortshelf') || 'added')}</div><div id="shr" style="margin-top:14px"></div>`;
    }
  };
  const now = () => { const p = ui.page(), x = p.p === 'shelf' && shelves.get(p.pid + ':' + ui.side); return x && x.d ? x.d.items : []; }, item = ref => now().find(x => x.ref === ref);
  /* a title typed in by hand has a number only its owner's library knows, so it is taken over as typed in */
  const plain = x => ({ ...(/^(hc|tm|ol)/i.test(x.ref) ? { id: x.ref } : { hand: 1 }), title: x.title, by: x.by, year: x.year }), inMine = x => lib.find(ui.side, { ...x, id: x.ref });
  /* it comes newest first */
  const order = l => { const how = mem.get('sortshelf'), t = (a, b) => norm(a.title).localeCompare(norm(b.title), 'en', { numeric: true }); return how === 'oldest' ? l.reverse() : how === 'title' ? l.sort(t) : how === 'by' ? l.sort((a, b) => lastName(a.by).localeCompare(lastName(b.by)) || t(a, b)) : l; };
  function results() {
    const box = $('shr'); if (!box) return; const me = ui.page().pid === acc.who, w = norm(Q.q).split(' ').filter(Boolean), l = order(now().filter(x => (!Q.k || x.in.includes(Q.k)) && w.every(y => (norm(x.title) + ' ' + norm(x.by)).includes(y)))), cut = l.slice(0, Q.n);
    box.innerHTML = `<p class="dim sm" style="margin:0 2px 10px" role="status">${plural(l.length, S().one)}</p>` + (!l.length ? empty(Q.q || Q.k ? 'Nothing matches' : 'Nothing here yet', Q.q || Q.k ? 'Try fewer words, or tap All.' : `${S().many[0].toUpperCase() + S().many.slice(1)} show here as they are added.`) : `<section class="card">${lst(cut.map(x => { const o = ui.info(x.ref) || {}, it = !me && inMine(x), b = { ...x, by: x.by || o.by || '', cover: o.cover };
      return `<li class="it"><button class="go" data-a="famitem" data-v="${esc(x.ref)}">${cover(b)}${text(x.title, [sub(b), x.in.map(k => (k === 'own' ? 'Owned' + (FMT[x.format] ? ' ' + FMT[x.format] : '') : esc(S().status[k]))).join(', ')].filter(Boolean).join('. '), it ? `<small class="nx">${it.status ? 'Yours: ' + esc(S().status[it.status]) : 'In your library'}</small>` : '')}</button>${me ? '' : `<button class="chk plus" data-a="${it ? 'famitem' : 'famadd'}" data-v="${esc(x.ref)}" aria-pressed="${!!it}" aria-label="${esc(x.title)}${it ? ', in your library' : ', add to ' + esc(S().status.want)}">${it ? '✓' : '+'}</button>`}</li>`; }))}</section>`) + (l.length > cut.length ? btn('shmore', 'Show more') : ''); covers(cut);
  }
  /* covers for what is on the screen, asked for once and kept only until the app is closed */
  async function covers(l) {
    const side = ui.side, pre = side === 'movies' ? 'tm' : 'hc', most = side === 'movies' ? 20 : 40, want = l.map(x => x.ref).filter(r => r.startsWith(pre) && !ui.info(r) && !asked.has(r)); if (!want.length) return; for (const r of want) asked.add(r);
    for (let i = 0; i < want.length; i += most) { const ids = want.slice(i, i + most); try { const d = await ui.api(`books?side=${side}&ids=${ids.join(',')}`, { quiet: true }); if (ui.side !== side) { for (const r of want.slice(i)) asked.delete(r); return; } ui.keep(d.books); results(); } catch (e) { for (const r of want.slice(i)) asked.delete(r); return; } }
  }
  const A = {
    family() { at = 0; open('family'); }, shelf(v) { Q = { q: '', k: '', n: 40 }; for (const s of ['books', 'movies']) { const x = shelves.get(v + ':' + s); if (x) x.at = 0; } open('shelf', { pid: v }); },
    famretry() { at = 0; err = ''; for (const x of shelves.values()) if (!x.d) { x.at = 0; x.err = ''; } draw(); }, shk(v) { Q.k = v; Q.n = 40; draw(); }, shmore() { Q.n += 40; results(); },
    famitem(v) { const x = item(v), it = x && ui.page().pid !== acc.who && inMine(x); if (!x) return; if (!it && !ui.info(v) && !/^(hc|tm)/.test(v)) ui.peek.set(v, plain(x)); open('item', { ref: it ? it.ref : v }); },
    famown(v) { const x = (own.l || []).map(p => p.refs.get(v)).find(Boolean), it = x && inMine(x); if (!x) return; if (!it && !ui.info(v) && !/^hc/.test(v)) ui.peek.set(v, plain(x)); open('item', { ref: it ? it.ref : v }); },
    famadd(v) { const x = item(v); if (!x) return; ui.act(`Added to ${S().status.want}`, () => lib.add(ui.side, /^(hc|tm)/.test(v) && ui.info(v) || plain(x), 'want')); },
    /* before a list goes on, everything on this phone is sent first, so a title just made private is private on the server too */
    async share(k) {
      if (moving) return; moving = true; const on = !(all.people.find(p => p.id === acc.who) || { on: [] }).on.includes(k), n = label(k.split(':')[1]);
      try { if (on) { toast('One moment.', null, 20000); await acc.run(); if (lib.waiting()) throw new Trouble('Some changes are not saved yet. Try again when you have signal.'); } got(await acc.need('family', { pid: acc.who, k, on })); shelves.clear(); toast(on ? `The family can now see: ${n}` : `Not shared any more: ${n}`); } catch (e) { toast((on ? 'Not turned on. ' : 'Still shared. ') + words(e), null, 7000); } moving = false; if (ui.page().p === 'family') draw();
    }
  };
  return { home, card, borrow, borrowList, warm: () => { if (!own.at) owners(); }, PAGES, A, TITLE: { family: () => 'Family shelf', shelf: () => { const p = ui.page().pid, x = all && all.people.find(y => y.id === p); return p === acc.who ? 'My shelf' : x ? who(x) : 'Family shelf'; } }, wire() { if ($('shr')) results(); if ($('shs')) $('shs').onchange = e => { mem.set('sortshelf', e.target.value); Q.n = 40; results(); }; if ($('shq')) $('shq').oninput = e => { Q.q = e.target.value; Q.n = 40; results(); }; } };
}
