/* Reading and writing lists of books or movies as CSV (Goodreads exports, and our own). No screens and no network, so it can be tested by itself. */
import { tagOf, TAGS, isbn13 } from './workers/rules.js';
/* a file's bytes as text: UTF-8 as Goodreads writes it, or what an older Excel writes */
export function decodeText(buf) {
  const b = new Uint8Array(buf); if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
}
/* rows of cells. Handles quotes, commas and line breaks inside quotes, doubled quotes, and files that use ; or tabs */
export function parseCsv(t) {
  t = String(t).replace(/^\uFEFF/, ''); const n = { ',': 0, ';': 0, '\t': 0 }; let q = false; for (const c of t) { if (c === '"') q = !q; else if (!q && c === '\n') break; else if (!q && c in n) n[c]++; }
  const sep = Object.keys(n).sort((a, b) => n[b] - n[a])[0], rows = []; let row = [], cell = '', on = false; const cut = () => { row.push(cell); cell = ''; }, line = () => { cut(); if (row.some(c => c.trim())) rows.push(row); row = []; };
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (on) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else on = false; } else if (c === '"' && /^[\s=]*$/.test(cell)) { on = true; cell = ''; } else if (c === sep) cut(); else if (c === '\n') line(); else if (c !== '\r') cell += c; }
  if (cell || row.length) line(); return rows;
}
const COLS = { title: 'title,booktitle,name', by: 'author,authors,director', year: 'originalpublicationyear,year,yearpublished', isbn: 'isbn13,isbn,isbnuid', isbn2: 'isbn', rating: 'myrating,rating,starrating', dates: 'dateread,datesread,datesfinished,lastdateread', added: 'dateadded,added', shelves: 'bookshelves,tags', status: 'exclusiveshelf,status,readstatus', times: 'readcount,timesread', owned: 'ownedcopies,iownit,owned', format: 'binding,format', note: 'privatenotes,note', review: 'myreview,review', lent: 'lentto', lentat: 'lenton' };
const STATE = [['done', /^(read|finished|watched)$/], ['now', /^(currently reading|reading)$/], ['want', /^(to read|want to read|want to watch|tbr)$/], ['quit', /^(did ?n[o']?t finish|dnf|abandoned|unfinished|gave up|quit)$/]], words = s => String(s || '').normalize('NFKC').replace(/\u2019/g, "'").replace(/[-_\s]+/g, ' ').trim();
const stateOf = s => (STATE.find(([, r]) => r.test(words(s).toLowerCase())) || [])[0] || null;
/* a shelf name as a tag: ours when the mapping table knows it, else the name tidied up */
export function shelfTag(side, name) { const w = words(name), t = side === 'books' && /^comedy$/i.test(w) ? 'Humour' : tagOf(w); return t && TAGS[side].includes(t) ? t : (w[0] || '').toUpperCase() + w.slice(1, 30); }
/* 2020/05/13, 2020-5-13 or Excel's 5/13/2020. Anything else, or a day that does not exist or is still to come, is "date unknown" */
export function dateOf(s, day) {
  s = String(s || '').trim(); let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\D|$)/.exec(s), y, a, b; if (m) [, y, a, b] = m; else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s))) { [, a, b, y] = m; if (+a > 12) [a, b] = [b, a]; } else return '';
  const d = `${y}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`, x = new Date(d + 'T12:00:00Z'); return isNaN(x) || x.toISOString().slice(0, 10) !== d || +y < 1900 || d > day ? '' : d;
}
const line1 = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/* the rows as books. null when there is no title column. */
export function readList(rows, side, day) {
  const head = (rows[0] || []).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, '')), at = {}; for (const [k, l] of Object.entries(COLS)) at[k] = l.split(',').map(n => head.indexOf(n)).filter(i => i >= 0); if (!at.title.length) return null;
  const gr = head.includes('exclusiveshelf'), items = [], shelves = new Map(); let skipped = 0, cut = 0;
  for (const r of rows.slice(1)) {
    const get = k => { for (const i of at[k]) { const v = String(r[i] || '').trim().replace(/^="(.*)"$/, '$1').replace(/^'(?=[=@+-])/, '').trim(); if (v) return v; } return ''; };
    let title = line1(get('title')); const m = /^(.+?)\s*\(([^()]*?),?\s*#\s*([\d.]+)[^()]*\)\s*$/.exec(title); if (m) title = m[1]; if (!title) { skipped++; continue; }
    const ex = get('status'), sh = get('shelves').split(/[,;]/).map(s => s.trim()).filter(Boolean), dates = get('dates').split(/[;,]/).map(d => dateOf(d, day)).filter(Boolean).sort(), quit = sh.some(s => stateOf(s) === 'quit');
    let status = stateOf(ex) || (at.status.length && ex ? null : dates.length ? 'done' : null); if (quit) status = 'quit'; if (ex && !stateOf(ex) && !sh.includes(ex)) sh.push(ex);
    const n = Math.min(50, Math.round(+get('times')) || 0), rd = Math.round(parseFloat(get('rating').replace(',', '.')) * 2) / 2, f = get('format'), full = line1(get('note')) || line1(get('review')), own = get('owned'), y = parseInt(get('year'), 10), tags = sh.filter(s => !stateOf(s)), add = dateOf(get('added'), day);
    if (full.length > 200) cut++; for (const s of tags) shelves.set(s, (shelves.get(s) || 0) + 1);
    items.push({ title: title.slice(0, 200), by: line1(get('by')).slice(0, 120), year: y > 0 && y < 2200 ? y : null, isbn: isbn13(get('isbn')) || isbn13(get('isbn2')), status, dates: gr && status === 'quit' ? [] : dates, times: gr && status === 'quit' ? 0 : Math.max(dates.length, gr && status !== 'done' ? 0 : n, status === 'done' ? 1 : 0), rating: rd >= .5 && rd <= 5 ? rd : 0, note: full.length > 200 ? full.slice(0, 199).trim() + '\u2026' : full, owned: +own > 0 || /^(y|yes|true)$/i.test(own), format: /audio|audible/i.test(f) ? 'audio' : /kindle|ebook|nook|kobo|digital/i.test(f) ? 'ebook' : /paper|hard|board|bound|library/i.test(f) ? 'paper' : null, shelves: tags, added: add ? Date.parse(add + 'T12:00:00Z') : 0, lent: get('lent').slice(0, 40), lentAt: dateOf(get('lentat'), day) });
  }
  return { items, skipped, cut, goodreads: gr, shelves: [...shelves].map(([name, n]) => ({ name, n, tag: shelfTag(side, name), on: true })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)) };
}
/* cells that a spreadsheet would run as a sum get a ' in front, which it does not show */
export const toCsv = rows => '\uFEFF' + rows.map(r => r.map(c => { let s = String(c == null ? '' : c); if (/^[=@+-]/.test(s) && isNaN(+s)) s = "'" + s; return /[",;\n\r\t]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n') + '\r\n';
