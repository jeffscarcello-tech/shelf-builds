# SagaPulse

Private, phone-first web app for tracking book and movie series: which ones are done, and what is next.

## Recent changes
- Dec 24 2026, sp-20261224d (Books v0.4), loader s4: the books app. The proof page moved to `/proof`.
- Dec 24 2026, sp-20261224c (v0.3), loader s3: Wikidata checks TMDB's movie series lists, 5 more movie series.
- Dec 24 2026, sp-20261224b (v0.2), loader s2: better choice of series and book, holes in series numbers filled, holiday in a title counts as a tag, a movie's genres beat loose keywords, "Might belong too" for movies, 8 more series and 12 more titles.
- Dec 24 2026, sp-20261224a (Stage 1 proof v0.1), loader s1, updater u1: proof page with 12 book series, 10 movie series, 30 tag tests, 3 same-book tests, a series search and a barcode scan.

## How it works
- The app: `source/index.html` (look), `source/app.js` (screens), `source/lib.js` (every library rule, no screen code, shared by Books and Movies), `source/store.js` (saves on the phone), `source/scan.js` (barcode), `source/sw.js` (offline copy, plus shrunken covers that survive updates). The Stage 1 page is in `source/proof/`, served at `/proof`.
- What people enter (`mine`) and what comes from the web (`out`) are stored apart, so a lookup never overwrites a change. Every field has its own time stamp and the newest wins, ready for sync.
- Build: `node source/build.mjs` writes `dist/app.json` + `dist/build.txt` (needs Playwright). Copy both to `test/` to release to the test site.
- `source/workers/` is the server: `loader.js` (pages, password, questions), `rules.js` (series order, counts, tags; shared with the page), `sources.js` (one adapter each for Hardcover, TMDB, Wikidata and Open Library, cached in D1), `checks.js` (our own reference lists and the marking), `updater.js` (installs `test/` from main into D1; checks every 5 minutes).
- Worker code changes: push, put the commit in D1 `appmeta` key `wantsrc`; the updater copies the files into D1; then they are uploaded through Cloudflare with `keep_bindings: ['secret_text']` so no secret is lost.
- Secrets on the test Worker (entered in the Cloudflare dashboard, never here): `HARDCOVER_KEY` (read:catalog only), `TMDB_KEY`, `ADMIN_PASSWORD`, `CONTACT_EMAIL`.
- Book questions: `/api/look`, `/api/books`, `/api/list`, `/api/code` (password), `/cover` (images from Hardcover and Open Library only).
- To check a release with real lookups, put a book question such as `look?q=dune` in D1 `appmeta` key `ask`; the timer writes the result to `answer`. Books only.
- A timer runs any check that is not done yet, then goes quiet. Raising `CHECK_VER` in `checks.js` runs them all again.

## Rules to keep
- TMDB is non-commercial only, must not be kept over 6 months, and must not be used with AI. The marking is fixed code; Claude reads only the scores for movies, never TMDB's data.
- Hardcover: catalogue data only, 60 requests a minute, 5,000 a day.

- Wikidata: public domain, no key. Movies are matched by TMDB number. A movie only Wikidata lists is added when it carries the series name and is at least an hour long; others are only offered. A movie it knows but leaves out is dropped when it agrees on the rest. If it is down, TMDB's list is used alone.

## Tests
`export NODE_PATH=$(npm root -g)`, then run in `source/tests/`: `rules.test.mjs`, `lib.test.mjs`, `server.test.mjs`, and after a build `proof.test.mjs` (first, it makes the pretend barcode video) and `app.test.mjs flow|series|tags|signal|camera|big|look`. `look` measures every screen; `SLICE=0`, `1` and `2` split it, `SHOTS=<folder>` saves pictures. All use made-up answers.

`source/workers/site.mjs` is a separate, not yet installed public page about the app.

Barcode reader: [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) 3.1.9, MIT licence (`source/vendor`).
