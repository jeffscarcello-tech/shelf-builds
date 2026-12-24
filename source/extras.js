/* Book extras: bring a list in, save it out, "Do I own this?", lending, the yearly goal and summary, "Pick my next". The screens and helpers of app.js come in through "ui". */
function makeExtras(ui) {
  const { $, esc, plural, nice, toast, sheet, shut, btn, seg, text, lst, go, cover, chips, bar, count, place, empty, form, open, draw, act, api, today, S } = ui, one = ref => ui.lib.get(ui.side, ref), page = () => ui.page(), yr = () => +today().slice(0, 4), cap = s => s[0].toUpperCase() + s.slice(1);
  const stars = n => String(n).replace('.5', '½').replace(/^0½/, '½') + '★';

  /* ---------- Home: the tools, the goal and what is lent out ---------- */
  function home() {
    const lib = ui.lib, y = yr(), p = lib.pace(ui.side, y), lent = lib.list(ui.side, { status: 'lent' });
    return `<section class="card"><div class="row">${btn('go', 'Pick my next ' + S().one, { v: 'pick' })}${btn('go', 'Do I own this?', { v: 'own' })}</div></section>`
      + `<section class="card"><h2>My ${y} goal</h2>${p.goal ? goalLine(p, y) + btn('yearp', `My ${y} so far`, { v: y }) : `<p class="dim">${p.read ? cap(plural(p.read, S().one)) + ` ${S().did} this year.` : `How many ${S().many} this year?`}</p><div class="row">${btn('goal', 'Set a goal', { v: y })}${btn('yearp', `My ${y} so far`, { v: y })}</div>`}</section>`
      + (lent.length ? `<section class="card"><h2>Lent out</h2>${lst(lent.slice(0, 5).map(it => `<li class="it">${go(it.ref, cover(it) + text(it.title, lentLine(it)))}${btn('unlend', 'It\'s back', { c: 'side', v: it.ref })}</li>`))}${lent.length > 5 ? btn('show', `See all ${lent.length}`, { v: 'lent' }) : ''}</section>` : '');
  }
  const paceWords = p => (p.read >= p.goal ? (p.read > p.goal ? `Goal reached, and ${p.read - p.goal} more` : 'Goal reached!') : p.over ? `${p.goal - p.read} short of the goal` : p.diff < 0 ? `${-p.diff} behind` : p.diff ? `${p.diff} ahead` : 'Right on track');
  const goalLine = (p, y) => `<p class="big">${p.read} of ${plural(p.goal, S().one)}</p><span class="bar" role="img" aria-label="${p.read} of ${p.goal}"><i style="width:${Math.min(100, p.read / p.goal * 100)}%"></i></span><p>${paceWords(p)}${p.over || p.read >= p.goal || y > yr() ? '' : `<span class="dim">. ${p.expect} expected by today</span>`}</p>`;

  /* ---------- lending ---------- */
  const lentLine = it => `Lent to ${esc(it.lent)}${it.lentAt ? ' on ' + nice(it.lentAt) : ''}`;
  const lending = it => (it.lent ? `<p style="margin-top:14px"><b>${lentLine(it)}</b></p>${btn('unlend', 'It\'s back', { v: it.ref })}` : it.owned ? btn('lend', 'Lend it to someone') : '');

  /* ---------- Do I own this? Answers from the phone first, so it works in a shop with no signal ---------- */
  const O = { q: '', hit: null, msg: '', busy: false };
  const ownWords = it => (it.lent ? [`Yes, but ${it.lent} has it`, it.lentAt ? 'Lent on ' + nice(it.lentAt) + '.' : ''] : it.owned ? ['Yes, you own it', it.format ? `Yours is ${it.format === 'paper' ? 'on paper' : it.format === 'ebook' ? 'an ebook' : 'an audiobook'}.` : ''] : ['No, you don\'t own it', it.done ? `You have ${S().did} it.` : it.status ? `It is under ${S().status[it.status]}.` : 'It is in your library.']);
  function own() {
    const h = O.hit; let r = '';
    if (O.busy) r = '<section class="card"><p class="dim">Looking.</p></section>'; else if (O.msg) r = `<section class="card" role="status"><h2>${esc(O.msg[0])}</h2><p class="dim">${esc(O.msg[1])}</p></section>`;
    else if (h) {
      const it = one(h.ref), x = it || h.book, [a, b] = it ? ownWords(it) : ['No, you don\'t own it', 'It is not in your library.'], s = ui.lib.inSeries(ui.side, h.ref)[0];
      r = `<section class="card" role="status"><p class="big">${esc(a)}</p><p class="dim">${esc(b)}</p><div class="hero" style="margin-top:12px">${cover(x, 'big')}<div><h2>${esc(x.title)}</h2><p class="dim">${[esc(x.by), x.year].filter(Boolean).join('<br>')}</p></div></div>${s ? `<p style="margin-top:12px">${esc(s.name)}: ${count(s)}.${s.next && !s.partial ? ` Next is ${esc(s.next.title)}.` : ''}</p>` : ''}${it && it.owned ? '' : btn('gotit', 'I own it now', { c: 'pri' })}${it ? btn('item', 'Open it', { v: it.ref }) : btn('wantit', 'Add to ' + S().status.want)}</section>`;
    }
    return `<div class="card"><label for="oq">Title or ${S().by.toLowerCase()}</label><input class="field" id="oq" type="search" enterkeyhint="search" autocomplete="off" value="${esc(O.q)}">${btn('ownscan', 'Scan the barcode', { c: 'pri' })}</div>${r}<div id="ores"></div>`;
  }
  function ownList() {
    const box = $('ores'); if (!box) return; if (O.q.trim().length < 2) { box.innerHTML = O.hit || O.msg || O.busy ? '' : '<p class="dim" style="margin:0 4px">Checks the books on this phone, even with no signal.</p>'; return; }
    const l = ui.lib.list(ui.side, { q: O.q, sort: 'title' }).sort((a, b) => b.owned - a.owned);
    box.innerHTML = l.length ? `<section class="card">${lst(l.slice(0, 30).map(it => { const [a, b] = ownWords(it); return `<li class="it" style="padding-right:0">${go(it.ref, cover(it) + text(it.title, esc(it.by), `<small class="${it.owned ? 'nx' : ''}">${esc(a)}. ${esc(b)}</small>`))}</li>`; }))}</section>` : empty('Not in your library', `No ${S().one} of yours matches that.`, btn('lookup', 'Look it up'));
  }
  async function ownCode(c) {
    O.q = ''; O.msg = ''; O.hit = null; const n = isbn13(c), it = ui.lib.byCode(ui.side, n); if (it) { O.hit = { ref: it.ref }; return draw(); }
    O.busy = true; draw(); try { const d = await api('code?side=books&c=' + encodeURIComponent(c), { quiet: true }); ui.keep([d.book]); const have = ui.lib.find(ui.side, d.book); if (have) ui.lib.learnCodes(ui.side, have.ref, [n]); O.hit = { ref: have ? have.ref : d.book.id, book: d.book, code: n }; }
    catch (e) { O.msg = navigator.onLine && !/No signal/.test(e.message) ? ['Could not tell', e.message + ' Try the title.'] : ['Not found on this phone', 'With no signal the number cannot be looked up. Type the title to be sure.']; } O.busy = false; if (page().p === 'own') draw();
  }

  /* ---------- pick my next: plain chance, no clever guessing ---------- */
  const K = { from: '', tag: '', own: false, cur: null, seen: new Set() };
  function choose(l) { let rest = l.filter(x => !K.seen.has(x.ref)); if (!rest.length) { K.seen.clear(); rest = l.length > 1 ? l.filter(x => x.ref !== K.cur) : l; } const x = rest[Math.floor(Math.random() * rest.length)]; K.cur = x ? x.ref : null; if (x) K.seen.add(x.ref); return x; }
  function pick() {
    const lib = ui.lib, l = lib.picks(ui.side, K), x = l.find(y => y.ref === K.cur) || choose(l), tg = lib.tiles(ui.side).sort((a, b) => a.name.localeCompare(b.name));
    return (x ? `<section class="card"><p class="nx">${x.s ? `${esc(place(x.s, x.e))} in ${esc(x.s.name)}` : 'On your ' + S().status.want + ' list'}</p><div class="hero" style="margin-top:10px">${cover(x.e, 'big')}<div><h2 tabindex="-1">${esc(x.e.title)}</h2><p class="dim">${[esc(x.e.by), x.e.year].filter(Boolean).join('<br>')}</p>${chips(x.item ? x.item.tags : [])}</div></div>${x.s ? bar(x.s) + `<p class="dim">${count(x.s)}</p>` : ''}${btn('pickgo', 'Start it', { c: 'pri' })}<div class="row">${btn('another', 'Show another', { off: l.length < 2 })}${btn('item', 'About it', { v: x.ref })}</div></section>`
      : empty('Nothing to pick from', K.from || K.tag || K.own ? 'Try fewer limits below.' : `Add ${S().many} to ${S().status.want}, or tick off part of a series.`, K.from || K.tag || K.own ? btn('pickall', 'Take the limits off', { c: 'pri' }) : btn('tab', `Add a ${S().one}`, { c: 'pri', v: 'add' })))
      + `<section class="card"><h2>Pick from</h2>${seg('pfrom', [['', 'Both'], ['list', 'My list'], ['series', 'My series']], K.from, 'Pick from')}<label for="pt" style="margin-bottom:6px">Tag</label><select class="field" id="pt"><option value="">Any tag</option>${tg.map(t => `<option value="${esc(t.key)}"${t.key === K.tag ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select><button class="sw" role="switch" aria-checked="${K.own}" data-a="pown" style="margin-top:10px"><span>Only ones I own</span></button><p class="dim sm">${plural(l.length, S().one)} to pick from</p></section>`;
  }

  /* ---------- a year: the goal and a simple summary ---------- */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function year() {
    const lib = ui.lib, y = page().y || yr(), now = yr(), p = lib.pace(ui.side, y), d = lib.yearOf(ui.side, y), first = Math.min(now, ...lib.years(ui.side)), max = Math.max(1, ...d.months), end = now + (today().slice(5, 7) === '12' ? 1 : 0), later = y > now;   // next year's goal can be set from December
    let h = `<section class="card"><div class="row dr" style="align-items:center"><button class="mv" style="flex:none" data-a="yearto" data-v="${y - 1}" aria-label="${y - 1}"${y > first ? '' : ' disabled'}>‹</button><h2 style="text-align:center;font-size:1.375rem;font-weight:900" tabindex="-1">${y}</h2><button class="mv" style="flex:none" data-a="yearto" data-v="${y + 1}" aria-label="${y + 1}"${y < end ? '' : ' disabled'}>›</button></div>`;
    h += `<div style="margin-top:12px">${p.goal ? goalLine(p, y) : later ? '<p class="dim">No goal yet.</p>' : `<p class="big">${plural(p.read, S().one)} ${S().did}</p>`}</div>${y >= now ? btn('goal', p.goal ? 'Change the goal' : `Set a goal for ${y}`, { v: y, c: p.goal ? '' : 'pri' }) : ''}</section>`; if (later) return h;
    if (!d.list.length) return h + empty('Nothing dated yet', `Only ${S().many} with a finish date in ${y} count here. "Date unknown" ones still count as ${S().did}.`);
    h += `<section class="card"><h2>By month</h2><div class="mon" role="img" aria-label="${esc(d.months.map((n, i) => (n ? MON[i] + ' ' + n : '')).filter(Boolean).join(', '))}">${d.months.map((n, i) => `<span><b>${n || ''}</b><i style="height:${n / max * 88}px"></i><small>${MON[i][0]}</small></span>`).join('')}</div></section>`;
    if (d.tags.length || d.by.length || d.rating) h += `<section class="card">${d.tags.length ? `<h2>Top tags</h2><ul class="cnt">${d.tags.map(([t, n]) => `<li><span>${esc(t)}</span><b>${n}</b></li>`).join('')}</ul>` : ''}${d.by.length ? `<h2 class="hd">Most ${S().did}</h2><ul class="cnt">${d.by.map(([t, n]) => `<li><span>${esc(t)}</span><b>${n}</b></li>`).join('')}</ul>` : ''}${d.rating ? `<h2 class="hd">My average rating</h2><p>${d.rating.toFixed(1)} out of 5</p>` : ''}</section>`;
    if (d.best.length) h += `<section class="card"><h2>My favourites</h2>${lst(d.best.map(it => `<li class="it" style="padding-right:0">${go(it.ref, cover(it) + text(it.title, `${esc(it.by)} ${stars(it.rating)}`))}</li>`))}</section>`;
    return h + `<section class="card"><h2>All ${d.list.length}</h2>${lst([...d.list].reverse().slice(0, page().all ? 9999 : 20).map(x => `<li class="it" style="padding-right:0">${go(x.it.ref, cover(x.it) + text(x.it.title, `${nice(x.date).replace(/, \d{4}$/, '')}${x.n > 1 ? `, ${x.n} times this year` : ''}`))}</li>`))}${d.list.length > 20 && !page().all ? btn('yearall', 'Show them all') : ''}</section>`;
  }

  /* ---------- bring a list in ---------- */
  let I = null;
  const data = () => `<section class="card"><h2>Bring my ${S().many} in</h2><p>From Goodreads, or any list saved as CSV with a Title column. You see everything before it is added.</p><div class="lb" style="margin-top:12px">Get the file from Goodreads</div><ol class="steps"><li>Open <a href="https://www.goodreads.com/review/import" target="_blank" rel="noopener">goodreads.com/review/import</a> in a web browser and sign in. The Goodreads app cannot do it.</li><li>Tap Export Library, and wait for the link to your file.</li><li>Tap the link to save the file. Come back here and choose it.</li></ol>${btn('imfile', 'Choose the file', { c: 'pri' })}<input type="file" id="imf" accept=".csv,.txt,.tsv,text/csv,text/comma-separated-values,text/plain" hidden></section>
    <section class="card"><h2>Save my ${S().many} out</h2><p>A CSV file with every ${S().one}: status, dates, ratings, notes, tags, series and who has it. Opens in Excel, Numbers or Google Sheets.</p>${btn('csvout', `Save ${plural(ui.lib.all(ui.side).length, S().one)}`, { off: !ui.lib.all(ui.side).length })}<p class="sm dim" style="margin-top:8px">To back up everything, use Backup and restore in Settings.</p></section>`;
  async function read(f) {
    if (f.size > 2e7) return toast('That file is too big to be a book list.', null, 5000); const buf = await f.arrayBuffer(), z = new Uint8Array(buf, 0, Math.min(2, buf.byteLength)); if (z[0] === 0x50 && z[1] === 0x4b) return toast('That is an Excel or zip file. In Excel, save it as CSV first.', null, 6000);
    const r = readList(parseCsv(decodeText(buf)), ui.side, today()); if (!r) return toast('No Title column found in that file.', null, 6000); if (!r.items.length) return toast('That list is empty.', null, 5000);
    I = { ...r, side: ui.side, off: new Set(), n: 40, at: 0, busy: false, err: '' }; open('import'); lookup();
  }
  /* finds the real book behind each line: all by number and exact title first, then one search each for the rest */
  async function lookup() {
    const me = I, step = async (l, hard) => { const d = await api('match' + (hard ? '?hard=1' : ''), { quiet: true, body: JSON.stringify(l.map(r => ({ c: r.isbn, t: r.title, a: r.by }))) }); d.list.forEach((x, i) => { if (x) { l[i].ref = x.id; l[i].real = { title: x.title, by: x.by, year: x.year }; } }); };
    me.busy = true; me.err = ''; paint(); try {
      for (const r of me.items) { const it = !r.ref && ui.lib.mineOf(me.side, r); if (it) r.ref = it.ref; }
      for (const hard of [false, true]) { const l = me.items.filter(r => !r.ref && !r.tried && (!hard || r.by)), k = hard ? 4 : 40; me.of = l.length; me.at = 0; me.hard = hard; if (hard) me.of = Math.min(l.length, 200); for (let i = 0; i < l.length && i < (hard ? 200 : 1e9); i += k) { if (I !== me) return; paint(); const b = l.slice(i, i + k); await step(b, hard); if (hard) for (const r of b) r.tried = true; me.at = i + b.length; } }
    } catch (e) { me.err = e.message; if (!(e instanceof ui.Trouble)) console.error(e); } me.busy = false; if (I === me && page().p === 'import') draw();
  }
  const busyLine = () => (I.hard ? `Searching for the harder ones: ${I.at} of ${I.of}.` : `Finding covers and series: ${I.at} of ${I.of}.`), paint = () => { if (page().p !== 'import') return; if ($('imb')) $('imb').textContent = busyLine(); else draw(); };
  function importing() {
    if (!I) return empty('No file chosen', 'Choose the file from Goodreads again.', btn('datap', 'Import and export', { c: 'pri' }));
    const on = I.items.filter(r => !I.off.has(r)), have = I.busy ? [] : I.items.filter(r => (r.had = !!ui.lib.mineOf(I.side, r))), lost = I.items.filter(r => !r.ref).length, st = S().order.map(k => [S().status[k], on.filter(r => r.status === k).length]).filter(x => x[1]);
    let h = `<section class="card"><h2 tabindex="-1">${plural(I.items.length, S().one)} in the file</h2><p>${st.map(([n, c]) => `${esc(n)} ${c}`).join(', ')}</p>`;
    h += I.busy ? `<p class="dim" id="imb" role="status">${busyLine()}</p>${btn('imstop', 'Skip this step')}` : `${have.length ? `<p>${have.length} already here. They keep what you have, and only gaps are filled.</p>` : ''}${lost ? `<p class="dim">${lost} not found online. They come in with the title and author, but no cover or series.</p>` : ''}${I.err ? `<p class="note">${esc(I.err)}</p>${btn('imagain', 'Try looking them up again')}` : ''}${I.skipped ? `<p class="dim">${plural(I.skipped, 'line')} without a title left out.</p>` : ''}${I.cut ? `<p class="dim">${plural(I.cut, 'long note')} cut to 200 letters.</p>` : ''}${btn('imgo', `Bring in ${plural(on.length, S().one)}`, { c: 'pri', off: !on.length })}`; h += '</section>';
    if (I.busy) return h; if (I.shelves.length) h += `<section class="card"><h2>Turn my shelves into tags</h2><p class="dim">Tap one to leave it out.</p><div class="pk" style="margin-top:10px">${I.shelves.slice(0, 80).map((s, i) => `<button data-a="imshelf" data-v="${i}" aria-pressed="${s.on}">${esc(s.tag)} (${s.n})</button>`).join('')}</div><div class="row">${btn('imshelves', 'All of them', { v: 1 })}${btn('imshelves', 'None', { v: '' })}</div></section>`;
    return h + `<section class="card"><h2>Check the list</h2><p class="dim">Take the tick off any you don't want.</p>${lst(I.items.slice(0, I.n).map((r, i) => { const t = (r.real || r).title; return `<li class="it"><span class="go">${text(t, [esc((r.real || r).by), esc(S().status[r.status] || ''), r.dates.length ? nice(r.dates[r.dates.length - 1]) : '', r.rating ? stars(r.rating) : ''].filter(Boolean).join('. '), (norm(t) !== norm(r.title) ? `<small>In the file: ${esc(r.title)}</small>` : '') + (r.had ? '<small class="nx">Already here</small>' : r.ref ? '' : '<small>Not found online</small>'))}</span><button class="chk" data-a="imrow" data-v="${i}" aria-pressed="${!I.off.has(r)}" aria-label="Bring in ${esc(t)}">✓</button></li>`; }))}${I.items.length > I.n ? btn('immore', 'Show more') : ''}</section>`;
  }
  function bringIn() {
    const me = I, lib = ui.lib, rows = me.items.filter(r => !me.off.has(r)); let n; const undo = act(null, () => { const keys = new Map(); for (const s of me.shelves) if (s.on && rows.some(r => r.shelves.includes(s.name))) keys.set(s.name, lib.newTag(me.side, s.tag)); n = lib.bring(me.side, rows, s => keys.get(s)); });
    I = null; Object.assign(ui.L(), { status: '', tags: [], q: '', sel: null }); open('library'); toast(`Added ${plural(n.added, S().one)}${n.had ? `. ${n.had} ${n.had === 1 ? 'was' : 'were'} already here` : ''}`, () => { undo(); draw(); toast('Undone'); }, 15000);
  }

  /* ---------- series my books belong to, that I do not follow yet ---------- */
  const foundBtn = () => { const n = ui.lib.foundSeries(ui.side).length; return n ? btn('go', `Series in my library (${n})`, { v: 'found' }) : ''; };
  function found() { const l = ui.lib.foundSeries(ui.side); return l.length ? `<section class="card"><p>Your ${S().many} belong to these. Add one to see what comes next.</p>${lst(l.slice(0, 100).map(s => `<li class="it"><button class="go" data-a="ser" data-v="${esc(s.id)}">${cover(s.item)}${text(s.name, `${esc(s.by)}. ${s.done ? `${s.done} ${S().did}` : plural(s.n, S().one)}`)}</button><button class="chk plus" data-a="foundadd" data-v="${esc(s.id)}" aria-pressed="false" aria-label="Add ${esc(s.name)}">+</button></li>`))}</section>${btn('foundall', `Add all ${l.length}`)}` : empty('All added', `Every series your ${S().many} belong to is on your Series page.`, btn('tab', 'See my series', { c: 'pri', v: 'series' })); }
  const follow = (l, msg) => { act(msg, () => { for (const s of l) ui.lib.follow(ui.side, s); }); ui.follow(); };

  function wire() {
    if ($('oq')) { ownList(); $('oq').oninput = e => { O.q = e.target.value; if (O.hit || O.msg) { O.hit = null; O.msg = ''; const y = e.target.selectionStart; draw(); $('oq').focus(); try { $('oq').setSelectionRange(y, y); } catch (x) {} } else ownList(); }; $('oq').onkeydown = e => { if (e.key === 'Enter') { const c = isbn13(O.q); e.target.blur(); if (c) ownCode(c); } }; }
    if ($('pt')) $('pt').onchange = e => { K.tag = e.target.value; K.seen.clear(); draw(); };
    if ($('imf')) $('imf').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) read(f).catch(x => { console.error(x); toast('That file could not be read.', null, 5000); }); };
  }
  const A = {
    lend() { const it = one(page().ref); form(`Lend ${it.title}`, 'Who has it?', '', 'Save', v => { shut(); act(`Lent to ${v}`, () => ui.lib.edit(it.id, { lent: v.slice(0, 40), lentat: today(), owned: 1 })); }); $('fv').maxLength = 40; },
    unlend(v) { const it = one(v); act(`${it.title} is back`, () => ui.lib.edit(it.id, { lent: null, lentat: null })); },
    ownscan() { sheet('<h3 id="sh">Scan a barcode</h3><video id="cam" playsinline muted autoplay></video><p id="camMsg" role="status">Starting the camera.</p>'); Scan.start($('cam'), m => { if ($('camMsg')) $('camMsg').textContent = m; }, c => { shut(); ownCode(c); }); },
    gotit() { const h = O.hit, it = one(h.ref); act('Marked as yours', () => { const i = it ? it.id : ui.lib.add(ui.side, h.book, 'want'); ui.lib.edit(i, { owned: 1 }); }); if (h.code) ui.lib.learnCodes(ui.side, h.ref, [h.code]); draw(); }, wantit() { const h = O.hit; act('Added to ' + S().status.want, () => ui.lib.add(ui.side, h.book, 'want')); if (h.code) ui.lib.learnCodes(ui.side, h.ref, [h.code]); },
    lookup() { ui.search(O.q); },
    pfrom(v) { K.from = v; K.seen.clear(); draw(); }, pown() { K.own = !K.own; K.seen.clear(); draw(); }, pickall() { Object.assign(K, { from: '', tag: '', own: false }); draw(); }, another() { choose(ui.lib.picks(ui.side, K)); draw(); },
    pickgo() { const lib = ui.lib, x = lib.picks(ui.side, K).find(y => y.ref === K.cur); if (!x) return draw(); K.cur = null; K.seen.clear(); const undo = act(null, () => { const i = x.item ? x.item.id : lib.add(ui.side, x.e); if (x.s) lib.edit(i, { ['in:' + x.s.id]: x.e.pos ?? '' }); lib.setStatus(lib.get(ui.side, i.slice(ui.side.length + 3)), 'now'); }); open('home'); toast(`Started ${x.e.title}`, () => { undo(); draw(); toast('Undone'); }); },
    goal(v) { const y = +v, n = ui.lib.goal(ui.side, y); form(`My goal for ${y}`, `How many ${S().many}?`, n || '', 'Save', x => { const k = Math.round(+x); if (!(k >= 1 && k <= 9999)) return 'Type a number, like 24.'; shut(); act(`Goal set: ${plural(k, S().one)} in ${y}`, () => ui.lib.setGoal(ui.side, y, k)); }, n ? btn('nogoal', 'Take the goal away', { v: y, c: 'bad' }) : ''); $('fv').inputMode = 'numeric'; $('fv').maxLength = 4; },
    nogoal(v) { shut(); act('Goal taken away', () => ui.lib.setGoal(ui.side, +v, 0)); }, yearp(v) { open('year', { y: +v }); }, yearto(v) { page().y = +v; page().all = false; draw(); }, yearall() { page().all = true; draw(); },
    imfile() { $('imf').click(); }, imrow(v) { const r = I.items[+v]; I.off.has(r) ? I.off.delete(r) : I.off.add(r); draw(); }, imshelf(v) { const s = I.shelves[+v]; s.on = !s.on; draw(); }, imshelves(v) { for (const s of I.shelves) s.on = !!v; draw(); }, immore() { I.n += 200; draw(); }, imagain() { lookup(); }, imstop() { I = { ...I, busy: false, items: I.items }; draw(); }, imgo() { bringIn(); },
    csvout() { const n = { books: 'Books', movies: 'Movies' }[ui.side]; ui.acc.give(n + '-', 'csv', toCsv(ui.lib.sheetRows(ui.side)), 'text/csv').catch(() => toast('That did not save. Try again.')); },
    foundadd(v) { const s = ui.lib.foundSeries(ui.side).find(x => x.id === v); if (s) follow([s], `Added ${s.name}`); }, foundall() { const l = ui.lib.foundSeries(ui.side); follow(l, `Added ${plural(l.length, 'series')}`); }
  };
  return { home, lending, foundBtn, wire, A, PAGES: { own, pick, year, data, import: importing, found }, TITLE: { own: () => 'Do I own this?', pick: () => 'Pick my next ' + S().one, year: () => 'My year', data: () => 'Import and export', import: () => 'Check your list', found: () => 'Series in my library' } };
}
