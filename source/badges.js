/* Badges: the list, how each one is earned, and their page. The same list serves Books and Movies, but each side counts only its own.
   Ids are permanent: earned badges are saved under them. Never rename or reuse one; add new ones anywhere in the list.
   Earned badges are kept in the record g:<side>:badges as "won:<id>": the day it was earned, or 1 when it was already true before badges could notice.
   Once earned a badge stays, even when a finished series gets a new book. Only taking back the reading itself (a tick, a date, a removed book) takes it away. */
import { SIDES } from './lib.js'; import { TAGS, today } from './workers/rules.js';
/* id, what it counts, how many are needed, name, how to earn it, picture. A pair is [books, movies]; "side" keeps it to one of them */
export const BADGES = [
  ['c1', 'done', 1, 'First one done', ['Read your first book', 'Watch your first movie'], 'item'], ['c10', 'done', 10, 'Double digits', ['Read 10 books', 'Watch 10 movies'], 'item'], ['c25', 'done', 25, 'Twenty-five', ['Read 25 books', 'Watch 25 movies'], 'item'], ['c50', 'done', 50, 'Halfway to a hundred', ['Read 50 books', 'Watch 50 movies'], 'item'],
  ['c100', 'done', 100, 'One hundred', ['Read 100 books', 'Watch 100 movies'], 'item'], ['c250', 'done', 250, 'Quarter thousand', ['Read 250 books', 'Watch 250 movies'], 'item'], ['c500', 'done', 500, 'Five hundred', ['Read 500 books', 'Watch 500 movies'], 'item'], ['c1000', 'done', 1000, 'One thousand', ['Read 1,000 books', 'Watch 1,000 movies'], 'item'],
  ['s1', 'series', 1, 'First series done', 'Finish a series, or catch up on everything that is out', 'series'], ['s3', 'series', 3, 'Hat trick', 'Finish or catch up on 3 series', 'series'], ['s5', 'series', 5, 'High five', 'Finish or catch up on 5 series', 'series'], ['s10', 'series', 10, 'Ten whole series', 'Finish or catch up on 10 series', 'series'], ['s25', 'series', 25, 'Series master', 'Finish or catch up on 25 series', 'series'],
  ['l10', 'long', 10, 'The long haul', ['Finish or catch up on a series of 10 or more books', 'Finish or catch up on a series of 10 or more movies'], 'series'],
  ['m3', 'run', 3, 'Three months running', ['Finish a book in 3 months in a row', 'Watch a movie in 3 months in a row'], 'month'], ['m6', 'run', 6, 'Half a year running', ['Finish a book in 6 months in a row', 'Watch a movie in 6 months in a row'], 'month'], ['m12', 'run', 12, 'All year round', ['Finish a book in 12 months in a row', 'Watch a movie in 12 months in a row'], 'month'],
  ['b1', 'month', [5, 10], ['Page turner', 'Movie marathon'], ['Finish 5 books in one month', 'Watch 10 movies in one month'], 'month'],
  ['g1', 'goals', 1, 'Goal reached', 'Reach your yearly goal', 'goal'], ['g3', 'goals', 3, 'Three goals reached', 'Reach your yearly goal in 3 different years', 'goal'],
  ['k5', 'kinds', 5, 'Mixed bag', ['Read books with 5 different tags', 'Watch movies with 5 different tags'], 'tag'], ['k12', 'kinds', 12, 'A bit of everything', ['Read books with 12 different tags', 'Watch movies with 12 different tags'], 'tag'],
  ['d5', 'decades', 5, 'Time traveller', ['Read books from 5 different decades', 'Watch movies from 5 different decades'], 'time'], ['r25', 'rated', 25, 'The critic', ['Give 25 books a star rating', 'Give 25 movies a star rating'], 'star'], ['a1', 'again', 1, 'Worth a second go', ['Read a book again', 'Watch a movie again'], 'again'],
  ['x1', 'xmas', [3, 5], 'Christmas spirit', ['Read 3 books tagged Christmas', 'Watch 5 movies tagged Christmas'], 'tree'],
  ['w5', 'author', 5, 'Loyal reader', 'Read 5 books by the same author', 'person', 'books'], ['f3', 'formats', 3, 'Any way you like', 'Read on paper, as an ebook and as an audiobook', 'sound', 'books'],
  ['h3', 'hours', 1, 'Settled in', 'Watch a movie of 3 hours or more', 'time', 'movies'], ['p10', 'company', 10, 'Good company', 'Fill in "Watched with" for 10 movies', 'person', 'movies']
].map(([id, by, need, name, how, pic, side]) => ({ id, by, need, name, how, pic, side }));
const badgesOf = side => { const i = side === 'books' ? 0 : 1, one = x => (Array.isArray(x) ? x[i] : x); return BADGES.filter(b => !b.side || b.side === side).map(b => ({ ...b, need: one(b.need), name: one(b.name), how: one(b.how) })); };
export function makeBadgeRules(lib, day = () => today()) {
  const REC = side => 'g:' + side + ':badges', most = m => Math.max(0, ...m.values()), more = (m, k) => m.set(k, (m.get(k) || 0) + 1), seen = {};
  /* every number the badges look at, for one side. Kept until the library changes */
  function numbers(side) {
    const c = seen[side], d = day(); if (c && c.ver === lib.ver && c.d === d) return c.n;
    const done = lib.all(side).filter(it => it.done), full = lib.allSeries(side).filter(s => !s.partial && s.total > 1 && s.state !== 'going'), kinds = new Set(), real = new Set(TAGS[side].map(t => t.toLowerCase()).filter(t => !/fiction$/.test(t))), months = new Map(), by = new Map();
    for (const it of done) { for (const t of it.tags) if (real.has(t.key)) kinds.add(t.key); const a = String(it.by || '').split(',')[0].trim().toLowerCase(); if (a) more(by, a); for (const m of new Set(it.plays.map(p => p.date.slice(0, 7)).filter(Boolean))) more(months, m); }
    let run = 0, best = 0, was = NaN; for (const m of [...months.keys()].sort()) { const n = +m.slice(0, 4) * 12 + +m.slice(5, 7); run = n === was + 1 ? run + 1 : 1; was = n; best = Math.max(best, run); }
    const n = { done: done.length, series: full.length, long: Math.max(0, ...full.map(s => s.total)), run: best, month: most(months), goals: lib.years(side).filter(y => lib.goal(side, y) && lib.pace(side, y).read >= lib.goal(side, y)).length, kinds: kinds.size, decades: new Set(done.map(it => Math.floor(it.year / 10)).filter(x => x > 0)).size, rated: lib.all(side).filter(it => it.rating).length, again: done.filter(it => it.plays.length > 1).length, xmas: done.filter(it => it.tags.some(t => t.key === 'christmas')).length, author: most(by), formats: new Set(done.map(it => it.format).filter(Boolean)).size, hours: done.filter(it => it.mins >= 180).length, company: done.filter(it => it.plays.some(p => p.who)).length, plays: done.flatMap(it => it.plays.map(p => p.id + p.date)).sort() };
    seen[side] = { ver: lib.ver, d, n }; return n;
  }
  const won = side => (lib.recs.get(REC(side)) || { v: {} }).v;
  /* every badge of a side. won: a date, 1 (earned, day not known) or null */
  const list = side => { const n = numbers(side), w = won(side); return badgesOf(side).map(b => ({ ...b, have: Math.min(n[b.by], b.need), won: w['won:' + b.id] || (n[b.by] >= b.need ? 1 : null) })); };
  /* do something, and settle the badges in the same change, so Undo takes both back. Gives { undo, got }: got is what was newly earned */
  function earn(side, fn) {
    let got = []; const undo = lib.act(() => {
      const a = numbers(side); fn(); const b = numbers(side), w = won(side), all = badgesOf(side), kept = new Set(b.plays), lost = a.plays.some(p => !kept.has(p)), late = {}, now = {};
      for (const x of all) { const was = a[x.by] >= x.need, is = b[x.by] >= x.need, k = 'won:' + x.id; if (is && !w[k]) { if (was) late[k] = 1; else { now[k] = day(); got.push(x); } } else if (!is && was && w[k] && lost) now[k] = null; }
      if (Object.keys(late).length) lib.put(REC(side), late, true); if (Object.keys(now).length) lib.put(REC(side), now);
    }); return { undo, got };
  }
  return { numbers, list, earn };
}
/* ---------- the screens. Helpers come in through "ui" ---------- */
function makeBadges(ui) {
  const { esc, nice, btn, lst, text } = ui, rules = makeBadgeRules(ui.lib), big = n => (n >= 1000 ? n / 1000 + 'k' : n);
  const PIC = { series: 'M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8M12 20h8M5 20h2', month: 'M4 6h16v14H4zM4 10.500h16M8 3.500v4M16 3.500v4', goal: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 8a4 4 0 100 8 4 4 0 000-8', tag: 'M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01', time: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 7v5l3 2', star: 'M12 3.500l2.600 5.500 6 .7-4.400 4.100 1.200 6-5.400-3-5.400 3 1.200-6L3.400 9.700l6-.7z', again: 'M5 12a7 7 0 0112-5l2 2M19 4v5h-5M19 12a7 7 0 01-12 5l-2-2M5 20v-5h5', tree: 'M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5', person: 'M12 4a4 4 0 100 8 4 4 0 000-8M5 20c0-4 3-5.500 7-5.500s7 1.500 7 5.500', sound: 'M4 15v-2a8 8 0 0116 0v2M4 15h3v5H4zM17 15h3v5h-3z' };
  const pic = b => (b.pic === 'item' ? (ui.side === 'movies' ? 'M4 5h16v14H4zM10 9l5 3-5 3z' : 'M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14') : PIC[b.pic]);
  const medal = b => `<span class="md${b.won ? ' on' : ''}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${pic(b)}"/></svg>${b.need > 1 ? `<i>${big(b.need)}</i>` : ''}</span>`;
  const bar = b => (b.need > 1 ? `<span class="bar" role="img" aria-label="${b.have} of ${b.need}"><i style="width:${b.have / b.need * 100}%"></i></span><small>${b.have.toLocaleString('en-CA')} of ${b.need.toLocaleString('en-CA')}</small>` : '');
  const dated = b => (typeof b.won === 'string' ? b.won : ''), newest = l => l.filter(b => b.won).map((b, i) => ({ b, i })).sort((x, y) => dated(y.b).localeCompare(dated(x.b)) || y.i - x.i).map(x => x.b);
  const near = l => l.filter(b => !b.won && b.need > 1 && b.have).sort((a, b) => b.have / b.need - a.have / a.need)[0];
  const row = b => `<li class="it bd">${medal(b)}${text(b.name, esc(b.how), b.won ? (dated(b) ? `<small class="nx">Earned ${nice(b.won)}</small>` : '<small class="nx">Earned</small>') : bar(b))}</li>`;
  function home() { const l = rules.list(ui.side), on = newest(l), n = near(l); return `<section class="card"><h2>Badges</h2><p>${on.length} of ${l.length} earned</p>${on.length ? `<div class="mds">${on.slice(0, 5).map(medal).join('')}</div>` : ''}${n ? `<p class="sm" style="margin-top:10px"><b>Closest: ${esc(n.name)}</b><br><span class="dim">${esc(n.how)}</span></p>${bar(n).replace('<small>', '<small class="dim">')}` : ''}${btn('go', 'See all badges', { v: 'badges' })}</section>`; }
  function badges() {
    const l = rules.list(ui.side), on = newest(l), off = l.filter(b => !b.won).sort((x, y) => y.have / y.need - x.have / x.need);   // the closest first
    return `<section class="card"><h2 tabindex="-1">${ui.side === 'movies' ? 'Movie' : 'Book'} badges</h2><p class="big">${on.length} of ${l.length} earned</p><span class="bar" role="img" aria-label="${on.length} of ${l.length} earned"><i style="width:${on.length / l.length * 100}%"></i></span></section>` + (on.length ? `<section class="card"><h2>Earned</h2>${lst(on.map(row))}</section>` : '') + (off.length ? `<section class="card"><h2>Still to earn</h2>${lst(off.map(row))}</section>` : '');
  }
  /* the line that sits on top of the message at the bottom */
  const news = got => `<p class="won">${medal({ ...got[0], won: 1 }).replace(' on"', ' on pop"')}<span>${got.length > 1 ? `${got.length} new badges` : 'New badge: ' + esc(got[0].name)}</span></p>`;
  return { ...rules, home, news, PAGES: { badges }, TITLE: { badges: () => 'Badges' } };
}
