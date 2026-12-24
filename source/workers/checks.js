/* The Stage 1 proof: our own reference lists (from publishers, Wikipedia and Fantastic Fiction, Dec 24 2026) and the code that marks each lookup against them.
   A title is a list of accepted wordings split by "/". "=" in front means the whole title must match, otherwise the words must appear in it. Movies are "title|year". */
import { norm, arrange, suggest, today } from './rules.js';
import { hardcover, tmdb, openlibrary, SourceError } from './sources.js';
export const CHECK_VER = '2';
const L = s => s.trim().split(/\s*;\s*/);
const S = (id, name, by, main, o) => ({ id: 'bs-' + id, side: 'books', kind: 'series', name, by, main: L(main), ...o });
const M = (id, name, main, o) => ({ id: 'ms-' + id, side: 'movies', kind: 'series', name, by: '', main: L(main), ...o });
const T = (side, id, name, by, must, ok) => ({ id: (side === 'books' ? 'bt-' : 'mt-') + id, side, kind: 'tags', name, by, must: must.split(','), ok: ok ? ok.split(',') : [] });
export const CHECKS = [
  S('dcc', 'Dungeon Crawler Carl', 'Dinniman', "=Dungeon Crawler Carl; Carl's Doomsday Scenario; Dungeon Anarchist's Cookbook; Gate of the Feral Gods; Butcher's Masquerade; Eye of the Bedlam Bride; This Inevitable Ruin; Parade of Horribles", { why: 'Your pick', ref: 'Penguin Random House' }),
  S('hp', 'Harry Potter', 'Rowling', "Philosopher's Stone/Sorcerer's Stone; Chamber of Secrets; Prisoner of Azkaban; Goblet of Fire; Order of the Phoenix; Half-Blood Prince; Deathly Hallows", { why: 'Finished, many editions', ref: 'publisher list' }),
  S('storm', 'The Stormlight Archive', 'Sanderson', 'Way of Kings; Words of Radiance; Oathbringer; Rhythm of War; Wind and Truth', { extras: L('Edgedancer; Dawnshard'), why: 'Unfinished, with novellas', ref: 'author list' }),
  S('expanse', 'The Expanse', 'Corey', "Leviathan Wakes; Caliban's War; Abaddon's Gate; Cibola Burn; Nemesis Games; Babylon's Ashes; Persepolis Rising; Tiamat's Wrath; Leviathan Falls", { extras: L('Butcher of Anderson Station; Gods of Risk; The Churn; Vital Abyss; Strange Dogs; Auberon; Sins of Our Fathers; =Drive'), why: 'Many novellas', ref: 'Wikipedia' }),
  S('asoiaf', 'A Song of Ice and Fire', 'Martin', 'Game of Thrones; Clash of Kings; Storm of Swords; Feast for Crows; Dance with Dragons', { soon: L('Winds of Winter'), why: 'Unfinished', ref: 'publisher list' }),
  S('reacher', 'Jack Reacher', 'Child', "Killing Floor; Die Trying; Tripwire; Running Blind/The Visitor; Echo Burning; Without Fail; Persuader; The Enemy; One Shot; The Hard Way; Bad Luck and Trouble; Nothing to Lose; Gone Tomorrow; 61 Hours; Worth Dying For; The Affair; A Wanted Man; Never Go Back; Personal; Make Me; Night School; The Midnight Line; Past Tense; Blue Moon; The Sentinel; Better Off Dead; No Plan B; The Secret; In Too Deep; Exit Strategy; Chain Reaction", { why: 'Very long', ref: 'Fantastic Fiction' }),
  S('disc', 'Discworld', 'Pratchett', "Colour of Magic/Color of Magic; Light Fantastic; Equal Rites; Mort; Sourcery; Wyrd Sisters; Pyramids; Guards! Guards!; Eric; Moving Pictures; Reaper Man; Witches Abroad; Small Gods; Lords and Ladies; Men at Arms; Soul Music; Interesting Times; Maskerade; Feet of Clay; Hogfather; Jingo; Last Continent; Carpe Jugulum; Fifth Elephant; The Truth; Thief of Time; Last Hero; Amazing Maurice; Night Watch; Wee Free Men; Monstrous Regiment; Hat Full of Sky; Going Postal; Thud!; Wintersmith; Making Money; Unseen Academicals; I Shall Wear Midnight; Snuff; Raising Steam; Shepherd's Crown", { why: 'Very long, series inside a series', ref: 'publisher list' }),
  S('narnia', 'The Chronicles of Narnia', 'Lewis', "Lion, the Witch and the Wardrobe; Prince Caspian; Voyage of the Dawn Treader; Silver Chair; Horse and His Boy; Magician's Nephew; Last Battle", { alt: L("Magician's Nephew; Lion, the Witch and the Wardrobe; Horse and His Boy; Prince Caspian; Voyage of the Dawn Treader; Silver Chair; Last Battle"), why: 'Two accepted reading orders', ref: 'publisher list' }),
  S('wimpy', 'Diary of a Wimpy Kid', 'Kinney', '=Diary of a Wimpy Kid/Greg Heffley; Rodrick Rules; Last Straw; Dog Days; Ugly Truth; Cabin Fever; Third Wheel; Hard Luck; Long Haul; Old School; Double Down; Getaway; Meltdown; Wrecking Ball; Deep End; Big Shot; Diper Överlöde; No Brainer; Hot Mess; Partypooper; Fight or Flight', { why: "Kids, a new one every year", ref: 'publisher list' }),
  S('dogman', 'Dog Man', 'Pilkey', '=Dog Man; Unleashed; Tale of Two Kitties; Dog Man and Cat Kid; Lord of the Fleas; Brawl of the Wild; For Whom the Ball Rolls; Fetch-22; Grime and Punishment; Mothering Heights; Twenty Thousand Fleas; Scarlet Shedder; Big Jim Begins; Big Jim Believes; Sprinkle in Time', { why: 'Kids, comics', ref: 'Wikipedia' }),
  S('percy', 'Percy Jackson and the Olympians', 'Riordan', "Lightning Thief; Sea of Monsters; Titan's Curse; Battle of the Labyrinth; Last Olympian; Chalice of the Gods; Wrath of the Triple Goddess", { why: 'New books added years later', ref: 'publisher list' }),
  S('murder', 'The Murderbot Diaries', 'Wells', 'All Systems Red; Artificial Condition; Rogue Protocol; Exit Strategy; Network Effect; Fugitive Telemetry; System Collapse; Platform Decay', { extras: L('Compulsory; Home'), why: 'Short books that are the main books', ref: 'Fantastic Fiction' }),
  S('wheel', 'The Wheel of Time', 'Jordan', "Eye of the World; Great Hunt; Dragon Reborn; Shadow Rising; Fires of Heaven; Lord of Chaos; Crown of Swords; Path of Daggers; Winter's Heart; Crossroads of Twilight; Knife of Dreams; Gathering Storm; Towers of Midnight; Memory of Light", { extras: L('New Spring'), why: 'Added after the fixes, long' }),
  S('dark', 'His Dark Materials', 'Pullman', 'Northern Lights/Golden Compass; Subtle Knife; Amber Spyglass', { why: 'Added after the fixes, two titles for one book' }),
  S('snicket', 'A Series of Unfortunate Events', 'Snicket', 'Bad Beginning; Reptile Room; Wide Window; Miserable Mill; Austere Academy; Ersatz Elevator; Vile Village; Hostile Hospital; Carnivorous Carnival; Slippery Slope; Grim Grotto; Penultimate Peril; =The End', { why: 'Added after the fixes, kids' }),
  S('glass', 'Throne of Glass', 'Maas', '=Throne of Glass; Crown of Midnight; Heir of Fire; Queen of Shadows; Empire of Storms; Tower of Dawn; Kingdom of Ash', { why: 'Added after the fixes, teen' }),
  M('hunger', 'The Hunger Games', '=The Hunger Games|2012; Catching Fire|2013; Mockingjay Part 1|2014; Mockingjay Part 2|2015; Ballad of Songbirds|2023; Sunrise on the Reaping|2026', { why: 'Your pick' }),
  M('hp', 'Harry Potter', "Philosopher's Stone/Sorcerer's Stone|2001; Chamber of Secrets|2002; Prisoner of Azkaban|2004; Goblet of Fire|2005; Order of the Phoenix|2007; Half-Blood Prince|2009; Deathly Hallows Part 1|2010; Deathly Hallows Part 2|2011", { why: 'Finished' }),
  M('sw', 'Star Wars', '=Star Wars/New Hope|1977; Empire Strikes Back|1980; Return of the Jedi|1983; Phantom Menace|1999; Attack of the Clones|2002; Revenge of the Sith|2005; Force Awakens|2015; Last Jedi|2017; Rise of Skywalker|2019', { why: 'The nine main films' }),
  M('bond', 'James Bond', "Dr. No|1962; From Russia with Love|1963; Goldfinger|1964; Thunderball|1965; You Only Live Twice|1967; On Her Majesty's Secret Service|1969; Diamonds Are Forever|1971; Live and Let Die|1973; Man with the Golden Gun|1974; Spy Who Loved Me|1977; Moonraker|1979; For Your Eyes Only|1981; Octopussy|1983; View to a Kill|1985; Living Daylights|1987; Licence to Kill|1989; GoldenEye|1995; Tomorrow Never Dies|1997; World Is Not Enough|1999; Die Another Day|2002; Casino Royale|2006; Quantum of Solace|2008; Skyfall|2012; Spectre|2015; No Time to Die|2021", { why: 'Very long' }),
  M('toy', 'Toy Story', '=Toy Story|1995; Toy Story 2|1999; Toy Story 3|2010; Toy Story 4|2019; Toy Story 5|2026', { why: 'Kids, still going' }),
  M('shrek', 'Shrek', '=Shrek|2001; Shrek 2|2004; Shrek the Third|2007; Shrek Forever After|2010', { soon: L('Shrek 5'), why: 'One coming in 2027' }),
  M('mi', 'Mission: Impossible', '=Mission: Impossible|1996; Impossible II|2000; Impossible III|2006; Ghost Protocol|2011; Rogue Nation|2015; Fallout|2018; Dead Reckoning|2023; Final Reckoning|2025', { why: 'Long' }),
  M('lotr', 'The Lord of the Rings', 'Fellowship of the Ring|2001; Two Towers|2002; Return of the King|2003', { why: 'Three films, more planned' }),
  M('home', 'Home Alone', '=Home Alone|1990; Lost in New York|1992; Home Alone 3|1997; Home Alone 4/Taking Back the House|2002; Holiday Heist|2012; Home Sweet Home Alone|2021', { why: 'Christmas, with TV sequels' }),
  M('jp', 'Jurassic Park', '=Jurassic Park|1993; Lost World|1997; Jurassic Park III|2001; =Jurassic World|2015; Fallen Kingdom|2018; Dominion|2022; Rebirth|2025', { why: 'Name changed partway' }),
  M('indy', 'Indiana Jones', 'Raiders of the Lost Ark|1981; Temple of Doom|1984; Last Crusade|1989; Crystal Skull|2008; Dial of Destiny|2023', { why: 'Added after the fixes' }),
  M('matrix', 'The Matrix', '=The Matrix|1999; Matrix Reloaded|2003; Matrix Revolutions|2003; Matrix Resurrections|2021', { why: 'Added after the fixes' }),
  M('rocky', 'Rocky', '=Rocky|1976; Rocky II|1979; Rocky III|1982; Rocky IV|1985; Rocky V|1990; Rocky Balboa|2006', { why: 'Added after the fixes' }),
  M('pirates', 'Pirates of the Caribbean', "Black Pearl|2003; Dead Man's Chest|2006; At World's End|2007; On Stranger Tides|2011; Dead Men Tell No Tales/Salazar's Revenge|2017", { why: 'Added after the fixes' }),
  M('hard', 'Die Hard', '=Die Hard|1988; Die Hard 2|1990; With a Vengeance|1995; Live Free or Die Hard/Die Hard 4|2007; Good Day to Die Hard|2013', { why: 'Added for the second source' }),
  M('bourne', 'Bourne', 'Bourne Identity|2002; Bourne Supremacy|2004; Bourne Ultimatum|2007; Bourne Legacy|2012; =Jason Bourne|2016', { why: 'Added for the second source' }),
  M('desp', 'Despicable Me', '=Despicable Me|2010; Despicable Me 2|2013; Despicable Me 3|2017; Despicable Me 4|2024', { why: 'Added for the second source, Minions films are a separate series' }),
  M('scream', 'Scream', '=Scream|1996; Scream 2|1997; Scream 3|2000; Scream 4|2011; =Scream|2022; Scream VI|2023; Scream 7|2026', { why: 'Added for the second source, two films with one name' }),
  M('santa', 'The Santa Clause', '=The Santa Clause|1994; Santa Clause 2|2002; Santa Clause 3|2006', { why: 'Added for the second source, Christmas' }),
  T('books', 'carol', 'A Christmas Carol', 'Dickens', 'Fiction,Classic,Christmas', 'Fantasy,Historical,Horror,Family'),
  T('books', 'grinch', 'How the Grinch Stole Christmas!', 'Seuss', 'Fiction,Kids,Christmas', 'Poetry,Humour,Classic,Family,Fantasy'),
  T('books', 'polar', 'The Polar Express', 'Van Allsburg', 'Fiction,Kids,Christmas', 'Fantasy,Family,Classic,Adventure'),
  T('books', 'hp1', "Harry Potter and the Philosopher's Stone", 'Rowling', 'Fiction,Fantasy', 'Kids,Teen,Adventure,Classic,Mystery,Family'),
  T('books', 'hobbit', 'The Hobbit', 'Tolkien', 'Fiction,Fantasy', 'Adventure,Classic,Kids,Teen'),
  T('books', 'dune', 'Dune', 'Herbert', 'Fiction,Sci-Fi', 'Classic,Fantasy,Adventure'),
  T('books', 'gone', 'Gone Girl', 'Flynn', 'Fiction,Thriller', 'Mystery,Crime'),
  T('books', 'none', 'And Then There Were None', 'Christie', 'Fiction,Mystery', 'Crime,Classic,Thriller'),
  T('books', 'shining', 'The Shining', 'King', 'Fiction,Horror', 'Thriller,Classic'),
  T('books', 'pride', 'Pride and Prejudice', 'Austen', 'Fiction,Romance,Classic', 'Historical,Humour'),
  T('books', 'light', 'All the Light We Cannot See', 'Doerr', 'Fiction,Historical', 'War'),
  T('books', 'educated', 'Educated', 'Westover', 'Non-fiction,Biography', 'True Story'),
  T('books', 'habits', 'Atomic Habits', 'Clear', 'Non-fiction,Self-help', ''),
  T('books', 'dogman', 'Dog Man', 'Pilkey', 'Fiction,Kids,Graphic Novel', 'Humour,Adventure,Family'),
  T('books', 'salt', 'Salt, Fat, Acid, Heat', 'Nosrat', 'Non-fiction,Cooking', ''),
  T('books', 'hunger', 'The Hunger Games', 'Collins', 'Fiction,Sci-Fi', 'Teen,Adventure,Fantasy,Thriller,War'),
  T('books', 'it', 'It', 'King', 'Fiction,Horror', 'Thriller,Fantasy,Mystery,Classic'),
  T('books', 'web', "Charlotte's Web", 'White', 'Fiction,Kids', 'Classic,Fantasy,Family'),
  T('books', 'becoming', 'Becoming', 'Obama', 'Non-fiction,Biography', 'Historical'),
  T('books', 'tattoo', 'The Girl with the Dragon Tattoo', 'Larsson', 'Fiction,Mystery', 'Crime,Thriller'),
  T('books', 'skip', 'Skipping Christmas', 'Grisham', 'Fiction,Christmas', 'Humour,Family'),
  T('movies', 'die', 'Die Hard', 1988, 'Action', 'Thriller,Christmas,Crime'), T('movies', 'frozen', 'Frozen', 2013, 'Animation,Family', 'Musical,Fantasy,Adventure,Kids,Comedy,Drama'),
  T('movies', 'alien', 'Alien', 1979, 'Horror,Sci-Fi', 'Thriller'), T('movies', 'titanic', 'Titanic', 1997, 'Romance,Drama', 'Historical,True Story'),
  T('movies', 'rocky', 'Rocky', 1976, 'Sports,Drama', 'Romance'), T('movies', 'grinch', 'The Grinch', 2018, 'Animation,Christmas', 'Family,Comedy,Fantasy,Kids'),
  T('movies', 'elf', 'Elf', 2003, 'Comedy,Christmas', 'Family,Fantasy'), T('movies', 'home', 'Home Alone', 1990, 'Comedy,Christmas', 'Family'),
  T('movies', 'polar', 'The Polar Express', 2004, 'Animation,Christmas', 'Family,Adventure,Fantasy,Kids'), T('movies', 'lion94', 'The Lion King', 1994, 'Animation,Family', 'Drama,Adventure,Musical,Kids'),
  T('movies', 'lion19', 'The Lion King', 2019, 'Family', 'Animation,Drama,Adventure,Musical,Kids'), T('movies', 'toy', 'Toy Story', 1995, 'Animation,Comedy', 'Family,Adventure,Fantasy,Kids'),
  T('movies', 'dark', 'The Dark Knight', 2008, 'Action,Superhero', 'Crime,Drama,Thriller'), T('movies', 'getout', 'Get Out', 2017, 'Horror', 'Thriller,Mystery'),
  T('movies', 'note', 'The Notebook', 2004, 'Romance,Drama', ''), T('movies', 'ryan', 'Saving Private Ryan', 1998, 'War,Drama', 'Historical,Action'),
  T('movies', 'tomb', 'Tombstone', 1993, 'Western', 'Action,Drama,Historical,Adventure,Crime,True Story'), T('movies', 'hidden', 'Hidden Figures', 2016, 'Drama,Historical', 'True Story'),
  T('movies', 'mamma', 'Mamma Mia!', 2008, 'Musical,Comedy', 'Romance'), T('movies', 'solo', 'Free Solo', 2018, 'Documentary', 'Sports,True Story,Adventure'),
  T('movies', 'titans', 'Remember the Titans', 2000, 'Sports,Drama', 'True Story,Teen,Historical'),
  { id: 'bi-hp', side: 'books', kind: 'isbn', name: 'Harry Potter 1, UK and US copies', want: "Philosopher's Stone/Sorcerer's Stone", codes: ['9780747532743', '9780590353427'] },
  { id: 'bi-dune', side: 'books', kind: 'isbn', name: 'Dune, two paperbacks', want: '=Dune', codes: ['9780441013593', '9780441172719'] },
  { id: 'bi-hobbit', side: 'books', kind: 'isbn', name: 'The Hobbit, US and UK copies', want: 'Hobbit', codes: ['9780547928227', '9780261102217'] }
];

export function fits(want, got) {
  const [t, year] = want.split('|'), g = norm(got.title);
  if (year && Math.abs(+year - (got.year || 0)) > 1) return false;
  return t.split('/').some(w => (w[0] === '=' ? g === norm(w.slice(1)) : (' ' + g + ' ').includes(' ' + norm(w) + ' ')));
}
const nice = w => w.replace(/^=/, '').replace(/\/=?/g, ' / ').replace('|', ' (') + (w.includes('|') ? ')' : '');
/* right: in its place. moved: found, but at another number. missing: not found. surplus: main items that are not on our list */
export function markSeries(c, a) {
  const at = i => (c.side === 'books' && a.main.some(x => x.pos != null) ? a.main.find(x => x.pos === i + 1) : a.main[i]);
  const one = list => { const s = { right: 0, total: list.length, moved: [], missing: [], surplus: 0 }, used = new Set();
    list.forEach((w, i) => { const here = at(i); if (here && fits(w, here)) { s.right++; used.add(here.id); return; } const other = a.main.find(x => fits(w, x) && !used.has(x.id)); if (other) { used.add(other.id); s.moved.push(nice(w)); } else s.missing.push(nice(w)); });
    s.surplus = a.main.filter(x => !used.has(x.id)).length; return s; };
  let s = one(c.main); if (c.alt) { const t = one(c.alt); if (t.right > s.right) { s = t; s.altOrder = true; } }
  const rest = [...a.extras, ...a.coming, ...a.main];
  s.extras = c.extras ? { found: c.extras.filter(w => a.extras.some(x => fits(w, x))).length, total: c.extras.length } : null;
  s.soon = c.soon ? c.soon.map(w => ({ name: nice(w), coming: a.coming.some(x => fits(w, x)), listed: rest.some(x => fits(w, x)) })) : null;
  s.flags = a.flags.length;
  const verdict = s.right === s.total && !s.surplus ? 'pass' : s.right / s.total >= 0.9 && s.surplus <= Math.max(1, s.total * 0.1) ? 'close' : 'fail';
  return { score: s, verdict };
}
export function markTags(c, got) {
  const wrong = got.filter(t => !c.must.includes(t) && !c.ok.includes(t)), missing = c.must.filter(t => !got.includes(t));
  return { score: { right: got.length - wrong.length, total: got.length, wrong, missing }, verdict: !got.length ? 'fail' : wrong.length ? 'fail' : missing.length ? 'close' : 'pass' };
}
export function pickSeries(list, name, by) {
  const near = list.filter(s => !by || !s.by || norm(s.by).includes(norm(by))), strip = s => norm(String(s).replace(/\([^)]*\)/g, '')).replace(/ (collection|series|saga|trilogy|universe)$/, '');
  const same = near.filter(s => strip(s.name) === strip(name));
  return (same.length ? same : near).sort((a, b) => (same.length ? (b.readers || 0) - (a.readers || 0) : 0))[0] || null;
}
export async function run(env, c, fresh) {
  let out, verdict;
  if (c.kind === 'series') {
    const src = c.side === 'books' ? hardcover : tmdb, found = pickSeries(await src.findSeries(env, c.name, fresh), c.name, c.by);
    if (!found) { verdict = 'fail'; out = { score: { right: 0, total: c.main.length, moved: [], missing: c.main.map(nice), surplus: 0, notFound: true }, got: null }; }
    else {
      const full = c.side === 'movies' ? await tmdb.full(env, found.id, fresh) : null, got = arrange(c.side, full ? full.items : await src.series(env, found.id, fresh), today()), m = markSeries(c, got); verdict = m.verdict;
      if (c.side === 'movies') { const near = await tmdb.near(env, c.name, [...got.main, ...got.coming], fresh); got.maybe = [...full.offer, ...near.filter(m => !full.offer.some(o => o.id === m.id))]; const lost = c.main.filter(w => m.score.missing.includes(nice(w))); m.score.offered = lost.filter(w => got.maybe.some(x => fits(w, x))).map(nice); m.score.maybe = got.maybe.length;
        const first = markSeries(c, arrange('movies', full.alone, today())); m.score.alone = { right: first.score.right, total: first.score.total, surplus: first.score.surplus, verdict: first.verdict }; m.score.second = full.trouble ? 'down' : full.from ? 'used' : 'no list'; m.score.added = full.added.length; m.score.dropped = full.dropped.length; got.dropped = full.dropped; }
      out = { score: m.score, foundAs: found.name, sid: found.id, got }; }
  } else if (c.kind === 'tags') {
    const b = c.side === 'books' ? await hardcover.book(env, c.name, c.by, fresh) : await tmdb.movie(env, c.name, c.by, fresh);
    const got = b ? suggest(c.side, b.words, b.fiction, b.title) : [], m = markTags(c, got); verdict = b ? m.verdict : 'fail';
    out = { score: { ...m.score, notFound: !b }, title: b && b.title, year: b && b.year, cover: b && b.cover, link: b && b.link, tags: got, words: b ? b.words : [], all: b && b.allWords };
  } else {
    const got = []; for (const code of c.codes) { const h = await hardcover.isbn(env, code, fresh); let o = null; try { o = await openlibrary.isbn(env, code, fresh); } catch (e) { if (!(e instanceof SourceError)) throw e; } got.push({ code, title: h && h.title, id: h && h.id, ol: o && o.title, olid: o && o.id }); }
    const hit = got.filter(g => g.title && fits(c.want, g)).length, one = new Set(got.map(g => g.id)).size === 1;
    verdict = hit === got.length && one ? 'pass' : hit ? 'close' : 'fail'; out = { score: { right: hit, total: got.length, sameBook: one, backup: got.filter(g => g.ol && fits(c.want, { title: g.ol })).length }, got };
  }
  await save(env, c, verdict, out); return { verdict, ...out };
}
export const save = (env, c, verdict, out) => env.DB.prepare('INSERT OR REPLACE INTO checks (id, side, kind, ver, verdict, v, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(c.id, c.side, c.kind, CHECK_VER, verdict, JSON.stringify(out), Date.now()).run();
/* the timer: does a few checks that are not done yet, and stops by itself once they all are */
export async function tick(env, max = 6) {
  const rows = (await env.DB.prepare('SELECT id, ver, verdict, at FROM checks').all()).results, by = new Map(rows.map(r => [r.id, r])), skip = new Set(); let n = 0;
  for (const c of CHECKS) {
    const r = by.get(c.id); if (n >= max || skip.has(c.side) || !(c.side === 'books' ? env.HARDCOVER_KEY : env.TMDB_KEY)) continue;
    if (r && r.ver === CHECK_VER && !(r.verdict === 'error' && Date.now() - r.at > 1800000)) continue;
    n++;
    try { await run(env, c); } catch (e) { await save(env, c, 'error', { error: e instanceof SourceError ? e.message : 'Something went wrong: ' + String(e && e.message || e).slice(0, 200) }); if (e instanceof SourceError) skip.add(c.side); }
  }
  return n;
}
