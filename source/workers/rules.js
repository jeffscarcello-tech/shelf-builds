/* SagaPulse rules: plain logic only (no network, no database). Series order and counts, titles, and the tag table. */
export const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[\u2019'`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|a|an) /, '');

/* is what was typed close to this title or name? Every typed word has to be in it, or be a small slip away from one of its words, or from the start of one while it is still being typed.
   Slips allowed: none up to 3 letters, two swapped or one left out at 4, 1 up to 7, 2 from 8. "starwars" also finds "Star Wars" */
export function slips(a, b) { let p2, p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? p2[j - 2] + 1 : 99); p2 = p; p = c; } return p[b.length]; }
export function near(q, text) {
  const n = norm(q), t = norm(text); if (!n || !t) return false; if (t.includes(n) || (n.length > 4 && t.replace(/ /g, '').includes(n.replace(/ /g, '')))) return true; const words = t.split(' ');
  const swapped = (a, b) => a.length === b.length && slips(a, b) === 1 && [...a].sort().join() === [...b].sort().join();
  return n.split(' ').every(w => t.includes(w) || words.some(x => { if (w.length < 4 || /\d/.test(w)) return false; if (w.length === 4) return swapped(w, x.slice(0, 4)) || (x.length > 4 && slips(w, x.slice(0, 5)) === 1); const most = w.length < 8 ? 1 : 2; return [w.length - 1, w.length, w.length + 1, x.length].some(k => Math.abs(k - w.length) <= most && slips(w, x.slice(0, k)) <= most); }));
}

/* the same book under two numbers (one typed in by hand, say): the same title and the same last name. null when there is no title */
export const lastName = by => { const w = norm(String(by || '').split(',')[0]).split(' '); return w[w.length - 1] || ''; }, bookKey = (title, by) => { const n = norm(title); return n ? n + '|' + lastName(by) : null; };

/* what a saved record and a field may be called: checked by the server on the way in, and by the app when it opens a copy */
export const ID_OK = /^(i|p:i|s|t|g):(books|movies):./, FIELD_OK = /^(?!__proto__$)[^\u0000-\u001f]{1,200}$/;
/* changes to an item that bring it back when they were made after it was taken out of the library */
export const OWN = ['status', 'rating', 'note', 'owned', 'format', 'start', 'lent'];
/* the lists a person can put on the family shelf. Nothing else can be shared */
export const SHARES = ['books:now', 'books:want', 'books:done', 'books:own', 'movies:want', 'movies:done'];

/* a book number as its 13 digits, or null when a digit is wrong. Old 10-character numbers are turned into the 13-digit one */
export function isbn13(c) {
  c = String(c == null ? '' : c).replace(/[^\dXx]/g, '').toUpperCase(); const end = s => (10 - [...s].reduce((n, d, i) => n + d * (i % 2 ? 3 : 1), 0) % 10) % 10;
  if (/^97[89]\d{10}$/.test(c)) return end(c.slice(0, 12)) === +c[12] ? c : null; if (!/^\d{9}[\dX]$/.test(c) || [...c].reduce((s, d, i) => s + (d === 'X' ? 10 : +d) * (10 - i), 0) % 11) return null;
  return '978' + c.slice(0, 9) + end('978' + c.slice(0, 9));
}
export const isbn10 = c => { if (!/^978\d{10}$/.test(c)) return null; const b = c.slice(3, 12), n = (11 - [...b].reduce((s, d, i) => s + d * (10 - i), 0) % 11) % 11; return b + (n === 10 ? 'X' : n); };

/* today's date in Winnipeg, YYYY-MM-DD */
export const today = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Winnipeg', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

/* items: { id, title, year, date, pos, users, unnumbered? }.  Returns { main, extras, coming, flags }.
   Books: whole numbers from 1 up are main, the rest are extras; with no numbers at all, everything counts by date then title.
   Movies: release order. Anything not out yet goes to "coming" and is never counted. */
export function arrange(side, items, day = today()) {
  const flags = [], coming = [], byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999') || norm(a.title).localeCompare(norm(b.title));
  if (side === 'movies') {
    const main = [];
    for (const m of [...items].sort(byDate)) (!m.date || m.date > day ? coming : main).push(m);
    return { main, extras: [], coming, flags };
  }
  const key = b => b.date || (b.year ? b.year + '-01-01' : '');
  const list = items.map(b => ({ ...b, date: key(b) })), at = new Map(), loose = [];
  for (const b of list) { if (b.pos == null) loose.push(b); else { if (!at.has(b.pos)) at.set(b.pos, []); at.get(b.pos).push(b); } }
  const picked = [];
  for (const [pos, same] of [...at].sort((a, b) => a[0] - b[0])) {
    same.sort((a, b) => (b.users || 0) - (a.users || 0));   // most-shelved copy of a number wins (Hardcover's own advice)
    picked.push(same[0]);
    const other = same.slice(1).find(b => norm(b.title) !== norm(same[0].title) && (b.users || 0) >= Math.max(20, (same[0].users || 0) * 0.25));
    if (other) flags.push({ pos, kept: same[0].title, other: other.title });   // may be a second real book hidden by the one-per-number rule
  }
  const names = new Set(picked.map(b => norm(b.title))), un = [];
  for (const b of loose.sort((a, b) => (b.users || 0) - (a.users || 0))) { const n = norm(b.title); if (!names.has(n)) { names.add(n); un.push(b); } }
  const isMain = b => b.pos >= 1 && Number.isInteger(b.pos), numbered = picked.some(isMain);
  let main = numbered ? picked.filter(isMain) : [...picked, ...un].sort(byDate), extras = numbered ? [...picked.filter(b => !isMain(b)), ...un.sort(byDate)] : [];
  /* a book with no date normally counts as out (old books often lack one), but not when it is numbered after the last dated book */
  const lastDated = Math.max(-1, ...main.filter(b => b.date && b.pos != null).map(b => b.pos));
  const soon = b => b.date > day || (!b.date && numbered && b.pos != null && lastDated > 0 && b.pos > lastDated);
  for (const b of [...main, ...extras]) if (soon(b)) coming.push(b);
  return { main: main.filter(b => !soon(b)), extras: extras.filter(b => !soon(b)), coming, flags };
}

/* two sources for a movie series. ids: the first source's movies [{ id, date }]. second: { known: [ids it has heard of], lists: [{ name, ids }] }.
   Takes the second source's list that matches best. add: movies only it has. drop: movies it knows but leaves out, when it clearly agrees on the rest. */
export function joinSeries(items, second, day = today()) {
  const have = new Set(items.map(m => m.id)), rate = l => { const both = l.ids.filter(i => have.has(i)).length; return { ...l, both, score: both / (l.ids.length + have.size - both) }; };
  const best = second.lists.map(rate).filter(l => l.both >= 2 && l.both / have.size >= 0.6).sort((a, b) => b.score - a.score)[0]; if (!best) return { add: [], drop: [], from: null };
  const more = best.ids.filter(i => !have.has(i)), add = more.length <= Math.max(3, have.size / 2) ? more : [];   // far more movies means it lists a whole universe, not this series
  const recent = (+day.slice(0, 4) - 1) + day.slice(4), drop = best.both >= 5 && best.both / have.size >= 0.8 ? items.filter(m => m.date && m.date < recent && !best.ids.includes(m.id) && second.known.includes(m.id)).map(m => m.id) : [];
  return { add, drop, from: best.name };
}

/* done: a Set of item ids. Rereads never matter here, because each id is counted once. */
export function progress(a, done) {
  const n = a.main.filter(x => done.has(x.id)).length, total = a.main.length, next = a.main.find(x => !done.has(x.id)) || null;
  return { done: n, total, extrasDone: a.extras.filter(x => done.has(x.id)).length, coming: a.coming.length, next, state: total && n === total ? (a.coming.length ? 'caught up' : 'complete') : 'going' };
}

/* ---------- tags ---------- */
const BOTH = ['Mystery', 'Thriller', 'Fantasy', 'Sci-Fi', 'Romance', 'Horror', 'Historical', 'Adventure', 'Family', 'Kids', 'Teen', 'Sports', 'True Story', 'War', 'Western', 'Crime', 'Christmas', 'Halloween'];
export const TAGS = { books: [...BOTH, 'Fiction', 'Non-fiction', 'Biography', 'Self-help', 'Cooking', 'Graphic Novel', 'Classic', 'Poetry', 'Humour'], movies: [...BOTH, 'Action', 'Comedy', 'Drama', 'Animation', 'Documentary', 'Musical', 'Superhero'] };
/* the one mapping table: outside word -> my tag. Words that are not here are dropped. */
const MAP = {};
const add = (tag, words) => words.split(',').forEach(w => { MAP[norm(w)] = tag; });
add('Mystery', 'mystery,mysteries,detective,mystery fiction,detective and mystery stories,whodunit'); add('Thriller', 'thriller,thrillers,suspense,psychological thriller');
add('Fantasy', 'fantasy,epic fantasy,high fantasy,fantasy fiction,urban fantasy'); add('Sci-Fi', 'science fiction,sci-fi,scifi,sci fi,space opera,dystopian,dystopia');
add('Romance', 'romance,romance fiction,love stories,romantic comedy'); add('Horror', 'horror,horror fiction,horror tales');
add('Historical', 'historical,historical fiction,history'); add('Adventure', 'adventure,adventure fiction,adventure stories,action and adventure');
add('Family', 'family'); add('Kids', 'childrens,children,childrens fiction,childrens books,childrens literature,childrens stories,picture books,picture book,middle grade,juvenile fiction,juvenile,kids');
add('Teen', 'young adult,young adult fiction,teen,ya,teen movie'); add('Sports', 'sports,sport,sports film,american football,baseball,basketball,ice hockey,boxing,soccer');
add('True Story', 'based on true story,based on a true story,true story'); add('War', 'war,world war ii,military fiction,war stories'); add('Western', 'western,westerns');
add('Crime', 'crime,crime fiction,true crime'); add('Christmas', 'christmas,christmas stories,christmas film,holiday christmas'); add('Halloween', 'halloween');
add('Fiction', 'fiction'); add('Non-fiction', 'nonfiction,non-fiction,non fiction'); add('Biography', 'biography,autobiography,memoir,biographies,biography and autobiography,biography memoir');
add('Self-help', 'self help,self-help,personal development,self improvement'); add('Cooking', 'cooking,cookbooks,cookbook,cookery,food and drink'); add('Graphic Novel', 'graphic novel,graphic novels,comics,comics and graphic novels,manga');
add('Classic', 'classics,classic,classic literature'); add('Poetry', 'poetry,poems'); add('Humour', 'humor,humour,humorous stories,humorous fiction,funny,comedy fiction');
add('Action', 'action'); add('Comedy', 'comedy'); add('Drama', 'drama'); add('Animation', 'animation'); add('Documentary', 'documentary'); add('Musical', 'musical'); add('Superhero', 'superhero,superhero film,dc comics,marvel comic,marvel cinematic universe (mcu)');
export const tagOf = w => MAP[norm(w)] || null;
/* words: outside words; fiction: 1 fiction, 2 non-fiction, anything else unsure; title: a holiday in the title counts as its tag */
export function suggest(side, words, fiction, title) {
  const ok = new Set(TAGS[side]), out = new Set();
  for (const w of words) { let t = MAP[norm(w)]; if (side === 'books' && norm(w) === 'comedy') t = 'Humour'; if (t && ok.has(t)) out.add(t); }
  for (const t of ['Christmas', 'Halloween']) if ((' ' + norm(title) + ' ').includes(' ' + t.toLowerCase() + ' ')) out.add(t);
  if (side === 'books') {
    const f = fiction === 1, nf = fiction === 2;
    out.delete('Fiction'); out.delete('Non-fiction');
    if (f) { out.add('Fiction'); out.delete('Biography'); out.delete('Self-help'); out.delete('Cooking'); }   // a made-up story is none of these
    if (nf) out.add('Non-fiction');
  }
  return TAGS[side].filter(t => out.has(t));
}
/* Hardcover genres carry a count of how many people used them. Keep the ones that are clearly agreed on. */
export function strongGenres(list) {
  const g = (list || []).filter(x => x && x.tag).map(x => ({ tag: x.tag, n: +x.count || 1 })), top = Math.max(0, ...g.map(x => x.n));
  return g.filter(x => x.n >= Math.max(top >= 3 ? 2 : 1, top * 0.1)).map(x => x.tag);
}

/* age ratings, mildest first: Canada's own, Quebec's, and the American one when a movie has no Canadian rating. null when it is not one of these */
const RATED = { G: 0, PG: 1, '14A': 2, '13+': 2, 'PG-13': 2, '18A': 3, '16+': 3, R: 4, A: 4, '18+': 4, 'NC-17': 4 };
export const certLevel = (c, land) => (c === 'R' && land === 'US' ? 3 : RATED[c] ?? null);
