/* SagaPulse Stage 1 proof page. The series and tag rules come from workers/rules.js, shared with the server. */
(() => {
const BUILD = '__BUILD__', LABEL = '__LABEL__', $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const mem = { get: k => { try { return localStorage.getItem('sagapulse-' + k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem('sagapulse-' + k) : localStorage.setItem('sagapulse-' + k, v); } catch (e) {} } };
let side = mem.get('side') === 'movies' ? 'movies' : 'books', tab = 'results', pass = mem.get('pass'), data = null, busy = false, found = { books: null, movies: null }, asked = { books: '', movies: '' };
const verb = () => (side === 'books' ? 'read' : 'watched'), one = () => (side === 'books' ? 'book' : 'movie');
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
let tt; const toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, 3500); };
async function api(path, opt) {
  let r; try { r = await fetch('/api/' + path, { ...opt, headers: { ...(pass ? { Authorization: 'Bearer ' + pass } : {}) } }); } catch (e) { throw new Error('No connection. Check your signal and try again.'); }
  const d = await r.json().catch(() => ({ error: 'The server sent something odd. Try again.' }));
  if (r.status === 401 && d.locked) { pass = null; mem.set('pass', null); lock(); }
  if (!r.ok) throw new Error(d.error || 'Something went wrong.');
  return d;
}
/* ---------- password ---------- */
function lock() { shut(); $('app').hidden = true; $('lock').hidden = false; }
$('inForm').onsubmit = async e => {
  e.preventDefault(); $('inBtn').disabled = true; $('inErr').hidden = true;
  try { const r = await fetch('/api/in', { method: 'POST', body: JSON.stringify({ pw: $('pw').value }) }), d = await r.json(); if (!r.ok) throw new Error(d.error); pass = d.pass; mem.set('pass', pass); $('pw').value = ''; open(); }
  catch (x) { $('inErr').textContent = x instanceof TypeError ? 'No connection. Check your signal and try again.' : x.message; $('inErr').hidden = false; }
  $('inBtn').disabled = false;
};
function open() { $('lock').hidden = true; $('app').hidden = false; draw(); load(); }
async function load() { try { data = await api('state'); } catch (e) { if (!data) data = { error: e.message }; else toast(e.message); } if (tab === 'results') draw(); }
/* ---------- pages ---------- */
function go(s, t) { side = s; tab = s === 'movies' && t === 'scan' ? 'results' : t; mem.set('side', side); draw(); document.querySelector('.main').scrollTop = 0; }
$('toBooks').onclick = () => go('books', tab); $('toMovies').onclick = () => go('movies', tab);
$('tabResults').onclick = () => { go(side, 'results'); load(); }; $('tabTry').onclick = () => go(side, 'try'); $('tabScan').onclick = () => go('books', 'scan');
function draw() {
  document.documentElement.dataset.side = side; $('toBooks').setAttribute('aria-pressed', side === 'books'); $('toMovies').setAttribute('aria-pressed', side === 'movies'); $('tabScan').hidden = side === 'movies';
  for (const [b, t] of [['tabResults', 'results'], ['tabTry', 'try'], ['tabScan', 'scan']]) tab === t ? $(b).setAttribute('aria-current', 'page') : $(b).removeAttribute('aria-current');
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  ({ results, try: tryIt, scan })[tab]();
}
const MARK = { pass: ['✓', 'Right'], close: ['~', 'Nearly right'], fail: ['✕', 'Not right'], error: ['!', 'Could not check'], waiting: ['…', 'Not checked yet'] };
const mark = v => `<span class="mk ${v}" role="img" aria-label="${MARK[v][1]}">${MARK[v][0]}</span>`;
const line = c => {
  if (c.verdict === 'waiting') return 'Not checked yet'; if (c.verdict === 'error') return c.error; const s = c.score;
  if (s.notFound) return 'Not found'; if (c.kind === 'tags') return `${s.right} of ${plural(s.total, 'tag')} right` + (s.missing.length ? ', ' + s.missing.length + ' missing' : '');
  if (c.kind === 'isbn') return s.right === s.total ? (s.sameBook ? 'Both copies are one book' : 'Found, but as two different books') : `${s.right} of ${s.total} copies found`;
  return `${s.right} of ${s.total} in the right place` + (s.missing.length ? ', ' + s.missing.length + ' missing' : '') + (s.surplus ? ', ' + s.surplus + ' that should not be there' : '');
};
const rows = l => `<ul class="list">${l.map(c => `<li><button class="item" data-check="${c.id}">${mark(c.verdict)}<span class="l"><b>${esc(c.name)}${c.side === 'movies' && c.kind === 'tags' ? ' (' + c.by + ')' : ''}</b><small>${esc(line(c))}</small></span></button></li>`).join('')}</ul>`;
function results() {
  if (!data) { $('view').innerHTML = '<div class="card"><p>Loading the results.</p></div>'; return; }
  if (data.error) { $('view').innerHTML = `<div class="card"><p class="err" style="margin:0 0 10px">${esc(data.error)}</p><button class="btn pri" id="again">Try again</button></div>`; $('again').onclick = () => { data = null; draw(); load(); }; return; }
  const my = data.checks.filter(c => c.side === side), src = data.sources.filter(s => s.side === side), main = src[0], of = k => my.filter(c => c.kind === k), done = l => l.filter(c => c.score);
  const se = of('series'), ta = done(of('tags')), all = ta.reduce((n, c) => n + c.score.total, 0), good = ta.reduce((n, c) => n + c.score.right, 0), left = my.filter(c => c.verdict === 'waiting' || c.verdict === 'error');
  let h = '';
  for (const s of src) if (!s.key || s.err) h += `<div class="card"><h2>${esc(s.name)} needs a look</h2><p>${esc(s.key ? s.err : 'Its key has not been added in Cloudflare yet, so nothing on this side can be checked.')}</p></div>`;
  h += `<div class="card"><h2>How the ${one()} lookups did</h2><div class="nums"><div><b>${se.filter(c => c.verdict === 'pass').length} of ${se.length}</b><span>series fully right</span></div><div><b>${all ? Math.round(good / all * 100) + '%' : '–'}</b><span>of suggested tags right</span></div></div>`;
  if (left.length && main.key) h += `<button class="btn pri" id="runAll" style="margin-top:12px"${busy ? ' disabled' : ''}>${busy ? 'Checking, ' + left.length + ' to go' : 'Run ' + plural(left.length, 'check')}</button>`;
  h += `</div><div class="card"><h2>Series</h2><p class="sm dim">Tap one to see what came back.</p>${rows(se)}</div><div class="card"><h2>Suggested tags</h2>${rows(of('tags'))}</div>`;
  if (of('isbn').length) h += `<div class="card"><h2>Different copies, one book</h2>${rows(of('isbn'))}</div>`;
  h += side === 'books' ? `<div class="card sm dim"><p>Book information from <a href="https://hardcover.app" target="_blank" rel="noopener">Hardcover</a> and <a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>.${main.daily ? ' Hardcover lookups: ' + esc(main.daily) + '.' : ''}</p><p>Version ${esc(LABEL)} (${BUILD})</p></div>`
    : `<div class="card sm dim"><img class="tm" src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB"><p>This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</p><p>Which movies belong to a series is double-checked with <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a>.</p><p>Version ${esc(LABEL)} (${BUILD})</p></div>`;
  $('view').innerHTML = h; if ($('runAll')) $('runAll').onclick = runAll;
}
async function runAll() {
  if (busy) return; busy = true; const s = side;
  for (const c of data.checks.filter(c => c.side === s && (c.verdict === 'waiting' || c.verdict === 'error'))) {
    if (tab === 'results') draw();
    try { Object.assign(c, { error: null }, await api('run?id=' + c.id, { method: 'POST' })); } catch (e) { toast(e.message); break; }
  }
  busy = false; load();
}
const cover = b => (b.cover ? `<img class="cov" src="${esc(b.cover)}" alt="" loading="lazy">` : `<span class="cov t" aria-hidden="true">${esc((b.title || '?')[0])}</span>`);
const when = b => (b.date ? b.date.slice(0, 4) : b.year || 'No date');
const num = (b, i) => (b.pos != null ? b.pos : i != null ? i + 1 : '·');   // movies are numbered by their order
const plain = (l, count) => `<ul class="list">${l.map((b, i) => `<li class="item"><span class="no">${num(b, count ? i : null)}</span>${cover(b)}<span class="l"><b>${esc(b.title)}</b><small>${when(b)}</small></span></li>`).join('')}</ul>`;
/* ---------- pop-up ---------- */
let back = null; const sheet = h => { if ($('sheet').hidden) back = document.activeElement; $('sb').innerHTML = h; $('sheet').hidden = false; $('sb').scrollTop = 0; const t = $('sb').querySelector('h3'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } };
function shut() { stopCam(); if ($('sheet').hidden) return; $('sheet').hidden = true; $('sb').innerHTML = ''; if (back && back.isConnected) back.focus({ preventScroll: true }); }
$('x').onclick = shut; $('sheet').onclick = e => { if (e.target === $('sheet')) shut(); }; document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
document.addEventListener('error', e => { const t = e.target; if (t.classList && t.classList.contains('cov')) { const s = document.createElement('span'); s.className = 'cov t'; s.textContent = '?'; t.replaceWith(s); } }, true);
function detail(c) {
  const s = c.score || {}; let h = `<h3>${esc(c.name)}</h3><p class="${c.verdict === 'pass' ? 'dim' : 'note'}">${MARK[c.verdict][1]}. ${esc(line(c))}.</p>`;
  if (c.why) h += `<p class="sm dim">Why it is here: ${esc(c.why)}.${c.foundAs && c.foundAs !== c.name ? ' Listed there as ' + esc(c.foundAs) + '.' : ''}</p>`;
  if (c.kind === 'series' && c.got) {
    const add = (t, l) => { if (l && l.length) h += `<p><b>${t}</b> ${esc(l.join(', '))}</p>`; };
    add('Missing:', s.missing); add('In the wrong place:', s.moved); if (s.altOrder) h += '<p class="sm">It uses the story order, which is also accepted.</p>'; if (s.extras) h += `<p class="sm">Novellas and extras found: ${s.extras.found} of ${s.extras.total}.</p>`;
    for (const x of s.soon || []) h += `<p class="sm">${esc(x.name)}: ${x.coming ? 'shown as Coming, as it should be' : x.listed ? 'listed, but not as Coming' : 'not listed'}.</p>`;
    h += `<h4>What came back, in order</h4>${plain(c.got.main, true)}`; if (c.got.coming.length) h += `<h4>Coming, not counted</h4>${plain(c.got.coming)}`; if (c.got.extras.length) h += `<h4>Extras, not counted</h4>${plain(c.got.extras)}`; if ((c.got.dropped || []).length) h += `<h4>Left out</h4><p class="sm dim">Wikidata says these are not part of the series.</p>${plain(c.got.dropped)}`; if ((c.got.maybe || []).length) h += `<h4>Might belong too</h4><p class="sm dim">Same name, but not on the source's series list. The real app would offer these for you to add.</p>${plain(c.got.maybe)}`;
  } else if (c.kind === 'tags' && c.tags) h += `<div class="item" style="border:0;padding:10px 0">${cover(c)}<span class="l"><b>${esc(c.title)}</b><small>${c.year || ''}</small></span></div><div class="chips">${c.tags.map(t => `<span class="chip${s.wrong.includes(t) ? ' bad' : ''}">${t}</span>`).join('')}${s.missing.map(t => `<span class="chip miss">missing: ${t}</span>`).join('')}</div>`;
  else if (c.kind === 'isbn' && c.got) h += `<ul class="list">${c.got.map(g => `<li class="item"><span class="l"><b>${esc(g.title || 'Not found')}</b><small>${g.code}${g.ol ? '. Backup source says: ' + esc(g.ol) : ''}</small></span></li>`).join('')}</ul>`;
  h += '<button class="btn" id="redo" style="margin-top:16px">Check again</button><p class="err" id="redoErr" role="alert" hidden></p>'; sheet(h);
  $('redo').onclick = async () => { $('redo').disabled = true; $('redo').textContent = 'Checking'; try { Object.assign(c, { error: null }, await api('run?id=' + c.id, { method: 'POST' })); if (tab === 'results') draw(); if ($('redo')) detail(c); } catch (e) { if ($('redo')) { $('redo').disabled = false; $('redo').textContent = 'Check again'; $('redoErr').textContent = e.message; $('redoErr').hidden = false; } } };
}
$('view').addEventListener('click', e => { const b = e.target.closest('[data-check],[data-series]'); if (!b) return; if (b.dataset.check) detail(data.checks.find(c => c.id === b.dataset.check)); else series(+b.dataset.series, b.querySelector('b').textContent); });
/* ---------- try any series ---------- */
function tryIt() {
  const f = found[side];
  $('view').innerHTML = `<form class="card" id="ff"><label for="fq">${side === 'books' ? 'Book' : 'Movie'} series name</label><input class="field" id="fq" type="search" enterkeyhint="search" autocomplete="off" placeholder="${side === 'books' ? 'Dungeon Crawler Carl' : 'The Hunger Games'}" value="${esc(asked[side])}"><p class="err" id="fe" role="alert" hidden></p><button class="btn pri" id="fb">Search</button></form>` +
    (f ? `<div class="card"><h2>${f.length ? plural(f.length, 'match').replace('matchs', 'matches') : 'No series found'}</h2>${f.length ? `<ul class="list">${f.map(s => `<li><button class="item" data-series="${s.id}"><span class="l"><b>${esc(s.name)}</b><small>${[s.by, s.main ? plural(s.main, 'main book') : ''].filter(Boolean).map(esc).join(', ') || 'Tap to see it in order'}</small></span></button></li>`).join('')}</ul>` : '<p class="dim">Check the spelling, or try fewer words.</p>'}</div>` : '');
  $('ff').onsubmit = async e => { e.preventDefault(); const s = side, q = asked[s] = $('fq').value.trim(); $('fq').blur(); $('fb').disabled = true; $('fb').textContent = 'Searching'; try { found[s] = (await api('find?side=' + s + '&q=' + encodeURIComponent(q))).list; if (tab === 'try' && side === s) tryIt(); } catch (x) { if (tab === 'try' && side === s) { $('fb').disabled = false; $('fb').textContent = 'Search'; $('fe').textContent = x.message; $('fe').hidden = false; } } };
}
async function series(id, name) {
  sheet(`<h3>${esc(name)}</h3><p class="dim">Loading.</p>`); let a; const s = side;
  try { a = await api('series?side=' + s + '&id=' + id); } catch (e) { if (!$('sheet').hidden) sheet(`<h3>${esc(name)}</h3><p class="err">${esc(e.message)}</p>`); return; }
  if ($('sheet').hidden) return; const done = new Set();
  const item = (b, nx, i) => `<li class="item${nx ? ' nxt' : ''}"><span class="no">${num(b, i)}</span>${cover(b)}<span class="l"><b>${esc(b.title)}</b><small>${when(b)}${nx ? '. Next up' : ''}</small></span><button class="chk" data-id="${b.id}" aria-pressed="${done.has(b.id)}" aria-label="${esc(b.title)}, ${verb()}">✓</button></li>`;
  const paint = first => {
    const p = progress(a, done), top = $('sb').scrollTop; let h = `<h3>${esc(name)}</h3><p style="font-size:22px;font-weight:900">${p.done} of ${p.total} ${verb()}</p><span class="bar"><i style="width:${p.total ? p.done / p.total * 100 : 0}%"></i></span><p class="sm dim">${[p.extrasDone ? plural(p.extrasDone, 'extra') + ' ' + verb() : '', p.coming ? p.coming + ' coming' : '', p.state === 'going' ? (p.next ? 'Next: ' + esc(p.next.title) : '') : p.state === 'complete' ? 'Complete!' : 'All caught up'].filter(Boolean).join('. ')}</p><p class="sm dim">Just for trying. Ticks here are not saved.</p>`;
    h += `<ul class="list">${a.main.map((b, i) => item(b, p.next && p.next.id === b.id, i)).join('')}</ul>`; if (a.coming.length) h += `<h4>Coming, not counted</h4>${plain(a.coming)}`; if (a.extras.length) h += `<h4>Extras, not counted</h4><ul class="list">${a.extras.map(b => item(b)).join('')}</ul>`;
    if (first) sheet(h); else { $('sb').innerHTML = h; $('sb').scrollTop = top; }
  };
  paint(true); $('sb').onclick = e => { const b = e.target.closest('.chk'); if (!b) return; const i = b.dataset.id; done.has(i) ? done.delete(i) : done.add(i); paint(); const n = $('sb').querySelector(`[data-id="${i}"]`); if (n) n.focus({ preventScroll: true }); };
}
/* ---------- barcode ---------- */
let got = null;
function scan() {
  $('view').innerHTML = `<div class="card"><h2>Scan a book</h2><p class="dim">Point the camera at the barcode on the back cover.</p><button class="btn pri" id="scanBtn">Scan a barcode</button></div><form class="card" id="cf"><label for="code">Or type the number</label><input class="field" id="code" inputmode="numeric" autocomplete="off" placeholder="978..."><p class="err" id="ce" role="alert" hidden></p><button class="btn" id="cb">Look it up</button></form>${got || ''}`;
  $('scanBtn').onclick = startCam; $('cf').onsubmit = e => { e.preventDefault(); $('code').blur(); lookup($('code').value); };
}
async function lookup(code, how) {
  got = null; if (tab !== 'scan') return; $('code').value = code; $('cb').disabled = true; $('cb').textContent = 'Looking'; $('ce').hidden = true;
  try {
    const d = await api('isbn?code=' + encodeURIComponent(code)), b = d.book;
    got = `<div class="card" id="hit"><h2>${how ? 'Scanned and found' : 'Found'}</h2><div class="item" style="border:0;padding:8px 0">${cover(b)}<span class="l"><b>${esc(b.title)}</b><small>${[b.by, b.year].filter(Boolean).map(esc).join(', ')}</small></span></div>${(b.series || []).map(s => `<p>${s.pos != null ? 'Number ' + s.pos + ' in ' : 'Part of '}<b>${esc(s.name)}</b></p>`).join('')}<p class="sm dim">From ${d.from}. Number ${esc(code)}.${how ? ' Read with ' + how + '.' : ''} <a href="${esc(b.link)}" target="_blank" rel="noopener">See it there</a></p></div>`;
    if (tab === 'scan') scan();
  } catch (e) { if (tab === 'scan') { $('cb').disabled = false; $('cb').textContent = 'Look it up'; $('ce').textContent = e.message; $('ce').hidden = false; } }
}
let stream = null, camOn = 0;
function stopCam() { camOn++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
let lib = null; const reader = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/zxing-reader.js?v=__BUILD__'; s.onload = () => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => (f.endsWith('.wasm') ? '/zxing_reader.wasm?v=__BUILD__' : f) } }); ok(ZXingWASM); }; s.onerror = () => { lib = null; no(new Error('The barcode reader could not load. Check your signal.')); }; document.head.append(s); }));
async function finder() {   // the phone's own reader when it has one, else the bundled one
  try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) { const d = new BarcodeDetector({ formats: ['ean_13'] }); return { how: "the phone's own reader", read: async c => (await d.detect(c)).map(x => x.rawValue) }; } } catch (e) {}
  const z = await reader(); return { how: 'the built-in reader', read: async c => (await z.readBarcodes(c.getContext('2d').getImageData(0, 0, c.width, c.height), { formats: ['EAN13'], tryHarder: true, maxNumberOfSymbols: 4 })).map(x => x.text) };
}
async function startCam() {
  sheet('<h3>Scan a barcode</h3><video id="cam" playsinline muted autoplay></video><p id="camMsg" role="status">Starting the camera.</p>'); const me = ++camOn, say = m => { if ($('camMsg')) $('camMsg').textContent = m; };
  try {
    if (!navigator.mediaDevices) throw new Error('This browser does not offer the camera here. Type the number instead.');
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (me !== camOn) { s.getTracks().forEach(t => t.stop()); return; } stream = s; const v = $('cam'); v.srcObject = s; await v.play().catch(() => {});
    const f = await finder(); say('Hold the barcode steady in the picture.'); const c = document.createElement('canvas'), t0 = Date.now(); let last = '';
    while (me === camOn) {
      if (v.videoWidth) {
        const k = Math.min(1, 1280 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; c.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height);
        const hits = await f.read(c); if (me !== camOn) return; const code = hits.find(x => /^97[89]\d{10}$/.test(x));
        if (code && code === last) { shut(); if (navigator.vibrate) navigator.vibrate(60); lookup(code, f.how); return; }   // the same number twice in a row, so a blurry misread is not used
        last = code || ''; if (!code && hits.length) say('That is not a book barcode. Look for one that starts with 978.'); else if (!code && Date.now() - t0 > 12000) say('Still looking. Try more light, or hold it a bit further away. You can also type the number.');
      }
      await new Promise(r => setTimeout(r, 160));
    }
  } catch (e) { if (me === camOn) { stopCam(); say(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site in your phone settings, or type the number instead.' : e.name === 'NotFoundError' ? 'No camera was found. Type the number instead.' : e.message); } }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && stream) shut(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
document.documentElement.dataset.side = side; pass ? open() : lock();
})();
