# SagaPulse

Private, phone-first web app for tracking book and movie series: which ones are done, and what is next.

## Recent changes
- Dec 28 2026, sp-20261228a (Books and Movies v1.5), loader s12: suggestions while typing, misspelled titles, similar books and movies.
- Dec 25 2026, sp-20261225d (Books and Movies v1.4), loader s11: Sort by on more lists, Find in Libby.
- Dec 25 2026, sp-20261225c (Books and Movies v1.3.2), loader s11: an ✕ in every search box.
- Dec 25 2026, sp-20261225b (Books and Movies v1.3.1), loader s11: layout check of every screen, with fixes.
- Dec 25 2026, sp-20261225a (Books and Movies v1.3), loader s11: Borrow, don't buy.
- Dec 24 2026, sp-20261224l (Books and Movies v1.2), loader s10: the family shelf.
- Dec 24 2026, sp-20261224k (Books and Movies v1.1): badges. No server change.
- Dec 24 2026, sp-20261224j (Books and Movies v1.0): New in your series, Find at my library. No server change.
- Dec 24 2026, sp-20261224i (Books and Movies v0.9), loader s9: welcome card, Help, About and credits, Report a problem.
- Dec 24 2026, updater u4: the live site, with its own Worker, database and `live/` folder.
- Dec 24 2026, sp-20261224h (Books and Movies v0.8), loader s8: the Movies side, where to watch, Pick a movie tonight, Letterboxd import.
- Dec 24 2026, sp-20261224g (Books v0.7), loader s7: Goodreads import, CSV export, Do I own this, lending, yearly goal and summary, Pick my next book.
- Dec 24 2026, sp-20261224f (Books v0.6), loader s6, updater u3: sign-in emails through Cloudflare, sign in with Face ID.
- Dec 24 2026, sp-20261224e (Books v0.5), loader s5, updater u2: email sign-in, a library for each person, sync, dated copies and restore. Covers need a signed-in phone.
- Dec 24 2026, sp-20261224d (Books v0.4), loader s4: the books app. The proof page moved to `/proof`.
- Dec 24 2026, sp-20261224c (v0.3), loader s3: Wikidata checks TMDB's movie series lists, 5 more movie series.
- Dec 24 2026, sp-20261224b (v0.2), loader s2: better choice of series and book, holes in series numbers filled, holiday in a title counts as a tag, a movie's genres beat loose keywords, "Might belong too" for movies, 8 more series and 12 more titles.
- Dec 24 2026, sp-20261224a (Stage 1 proof v0.1), loader s1, updater u1: proof page with 12 book series, 10 movie series, 30 tag tests, 3 same-book tests, a series search and a barcode scan.

## How it works
- The app: `source/index.html` (look), `source/app.js` (screens), `source/lib.js` (every library rule, no screen code, shared by Books and Movies), `source/store.js` (saves on the phone, one database for each person), `source/sync.js` (keeps phones in step), `source/face.js` (Face ID), `source/account.js` (sign-in, people, backup screens), `source/csv.js` (reads and writes CSV lists), `source/extras.js` (import, export, Do I own this, lending, goal, year, picks), `source/badges.js` (badges), `source/family.js` (family shelf), `source/help.js` (welcome card, Help, credits, Report a problem), `source/scan.js` (barcode), `source/sw.js` (offline copy, plus shrunken covers that survive updates). The Stage 1 page is in `source/proof/`, served at `/proof`.
- What people enter (`mine`) and what comes from the web (`out`) are stored apart, so a lookup never overwrites a change. Every field has its own time stamp and the newest wins, on the phone and inside the database. A suggested tag is written with the oldest possible time, so a person's own change always beats it.
- Build: `node source/build.mjs` writes `dist/app.json` + `dist/build.txt` (needs Playwright). Copy both to `test/` to release to the test site. After the owner's yes, copy the same two files from `test/` to `live/`.
- `source/workers/` is the server: `loader.js` (pages, password, questions), `rules.js` (series order, counts, tags; shared with the page), `sources.js` (one adapter each for Hardcover, TMDB, Wikidata and Open Library, cached in D1), `checks.js` (our own reference lists and the marking), `accounts.js` (sign-in codes, people, sync, dated copies; its top comments explain the rules), `passkeys.js` (Face ID checks, from CrankPulse), `updater.js` (installs `test/` and `live/` from main, each into its own D1; checks every 5 minutes).
- New in your series: `news()` in `lib.js` works it out from the saved lists, so there is nothing to send and no server part. Out: a full release date in the last 60 days. Announced: not in the list at the last lookup (`born`, kept with the outside data). Putting one away writes `seen:<ref>` on the series record, which syncs. Lists are looked up weekly on the phone and cached for a week on the server.
- Badges: `source/badges.js` has the list, the rules and the page. Ids are permanent. `earn()` wraps every change made on a page, so a badge is saved and undone together with what earned it. Saved in the record `g:<side>:badges`; anything already true but not saved yet is written quietly at the next change. A badge is taken away only when a reading or its date was taken back.
- Family shelf: a row in the D1 table `shares` (person, list) means that list is on; no row means off. `family()` in `accounts.js` answers `/api/family`; its SQL follows the same rules as `view()` and `gone()` in `lib.js` and never reads ratings, notes or dates out. Change one, change the other: `family.test.mjs rules` compares them. `priv` on an item keeps it off. `books:own` (Owned books) is one more such list, and the only one that also gives the format. `/api/family?own=1` gives everyone's owned books at once for Borrow, don't buy; the phone keeps them in memory only, for a minute, and remembers just whether anyone shares. The same book under two numbers is matched by title and last name (`bookKey` in `rules.js`). Sharing is not in the backup copies, so a restored or moved library starts with everything off.
- Find at my library: `librarySearch()` in `lib.js` makes a plain link to the Winnipeg Public Library catalogue. The catalogue turns away automated visitors, so tests check the address only.
- Worker code changes: push, put the commit in D1 `appmeta` key `wantsrc`; the updater copies the files named in `source/workers/files.txt` into D1; then they are uploaded through Cloudflare with `keep_bindings: ['secret_text']` so no secret is lost.
- Secrets on each Worker, `sagapulsetest` and `sagapulse` (entered in the Cloudflare dashboard, never here): `HARDCOVER_KEY` (read:catalog only), `TMDB_KEY`, `ADMIN_PASSWORD`, `CONTACT_EMAIL`.
- Email: the Worker setting `EMAIL` (type send_email, no key) and the plain setting `MAIL_FROM` (`code@sagapulse.shotpulse.app`). That name has its own Cloudflare sending records and touches nothing else on shotpulse.app. Without both settings, codes show on the screen of a phone that has given the site password.
- Limits: 40 emails a day in all, 8 codes an hour for an address, 5 guesses for a code, 10 phones, 8 children, signed out after 180 days unused.
- Book questions: `/api/look`, `/api/books`, `/api/list`, `/api/code`, `/api/match` (up to 40 books from an import, or 5 with a search each), `/api/isbns` (all numbers of up to 40 books) (signed in, or the site password), `/cover` (images from Hardcover and Open Library only, with a cookie given at sign-in).
- Suggestions while typing: `/api/hint` (3 letters or more). Hardcover's own search forgives slips; the series and authors are read off the books it finds, so a list costs one question. The phone asks one at a time, always for the newest words, and shows its own library at once. `near()` in `rules.js` decides what counts as close, on the server and on the phone.
- Misspelled titles: when nothing found is `near()` what was typed, Wikipedia's title search (no key, only the typed words are sent) gives the right spelling, which is then looked up in Hardcover or TMDB. The answer says so in `fixed`. When Wikipedia is slow or down the search goes on without it.
- Similar titles: `/api/similar`, asked only when somebody scrolls near the bottom of a book or movie. Books: Hardcover's own list (`cached_similar_book_ids`), then the same author when it is short. Other people's lists are never read, which Hardcover's rules ask of public sites. Movies: TMDB's recommendations, then its similar movies. The rest of the same series is left out.
- Movie questions: the same `/api/look`, `/api/books` (up to 20), `/api/list` (with `offer`: might belong too) and `/api/match` (up to 20 titles with years), with `side=movies`, plus `/api/watch` (Canada, from JustWatch through TMDB). `/tmdb.svg` is TMDB's logo. Posters come through `/cover`.
- To check a release with real lookups, put a book question such as `look?q=dune` in D1 `appmeta` key `ask`; the timer writes the result to `answer`. For movies only `moviecheck` works: it gives counts, never TMDB's data.
- A timer runs any check that is not done yet, then goes quiet. Raising `CHECK_VER` in `checks.js` runs them all again.

## Rules to keep
- TMDB is non-commercial only, must not be kept over 6 months, and must not be used with AI. The marking is fixed code; Claude reads only the scores for movies, never TMDB's data.
- Hardcover: catalogue data only, 60 requests a minute, 5,000 a day.

- Wikidata: public domain, no key. Movies are matched by TMDB number. A movie only Wikidata lists is added when it carries the series name and is at least an hour long; others are only offered. A movie it knows but leaves out is dropped when it agrees on the rest. If it is down, TMDB's list is used alone.

## Tests
Layout: `layout.test.mjs <part>` goes through every screen and pop-up with `layout-check.mjs`, and every message (part `says`). Parts and options are at the top of the file. Add each new screen and pop-up to its list. `selftest.mjs` proves the checker and runs first. `python3 tests/untested-buttons.py "*.html *.js" "tests/*.mjs"`, in `source/`, lists buttons no test names.

`export NODE_PATH=$(npm root -g)`, then run in `source/tests/`: `hints.test.mjs rules|server|flow` (suggestions, misspellings, similar titles), `rules.test.mjs`, `lib.test.mjs`, `server.test.mjs`, `accounts.test.mjs`, and after a build `proof.test.mjs` (first, it makes the pretend barcode video) and `app.test.mjs flow|series|tags|signal|camera|big|look`. `look` measures every screen; `SLICE=0`, `1` and `2` split it, `SHOTS=<folder>` saves pictures. `signin.test.mjs first|family|phones|copies|trouble|look` does the same for accounts (`SLICE=0` to `3`), `face.test.mjs flow|look` (`SLICE=0`, `1`) tests Face ID with a pretend one, `extras.test.mjs rules|server|flow|look` (`SLICE=0` to `2`) tests import, export, goal, lending and picks, `movies.test.mjs rules|server|flow|more|boxd|big|look` (`SLICE=0` to `2`) tests the Movies side, `help.test.mjs flow|look` (`SLICE=0`, `1`) tests the welcome card and Help, `news.test.mjs flow|look` (`SLICE=0`, `1`) tests New in your series and the library link, `badges.test.mjs rules|flow|look` (`SLICE=0`, `1`) tests badges, `family.test.mjs rules|flow|borrow|look` (`SLICE=0`, `1`) tests the family shelf, who may see what, and Borrow, don't buy, `updater.test.mjs` tests that each site gets only its own folder, and `upgrade.test.mjs` updates a phone from the version before sign-in. All use made-up answers.

Barcode reader: [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) 3.1.9, MIT licence (`source/vendor`).
