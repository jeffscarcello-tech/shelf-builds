# Status

**Stage 4 is built: Goodreads import, export, Do I own this, lending, yearly goal and summary, Pick my next book. Dec 24 2026.** It is on the test site once its pull request is merged. Stage 5, the movies side, is next, in its own thread.

## Installed (Dec 24 2026)
| What | Version | How to check |
|---|---|---|
| Test site page, Worker `sagapulsetest` | sp-20261224g (Books v0.7), after the merge | Settings, Version |
| Test site server | loader s7 | `/api/health` |
| Updater `sagapulse-updater` | u3, checks main every 5 minutes | `/api/health` |

No live site.

## Stage 4: what works
- Import and export (Settings, or the empty Home page): a Goodreads file, or any CSV with a Title column. A preview shows every book, what was found online, what is already here, and turns shelves into tags. Nothing is added until "Bring in". Undo after.
- What is already in the library wins: an import only fills gaps, and the same file twice changes nothing. Books are matched by book number, then exact title and author, then one search each (up to 200).
- Series in my library (Series page): offers the series that brought-in books belong to.
- Save as CSV: every book, opens in Excel, Numbers or Google Sheets, and the app can read it back.
- Do I own this?: type a title or scan. Answers from the phone, so it works with no signal for books in the library. The phone keeps up to 80 book numbers for each book, so another edition is recognised too.
- Lend it to someone, It's back, a Lent out list on Home, and library filters I own and Lent out.
- Yearly goal with "2 behind", a year page (months, top tags, favourites, average rating), and next year's goal from December. A book counts once in a year, a reread too. "Date unknown" counts in no year.
- Pick my next book: by chance, from the want list or the next in a started series, with limits (tag, only ones I own). Never a later book of a series, or one that is not out.
- Tested with made-up books: 2,000 at once, odd files, every new screen at phone and computer size, light and dark, up to Largest text, plus every older test. Checked on the test server with real lookups.
- Not tested: a real Goodreads file, opening the file from Files on a real iPhone, the scan on "Do I own this?" on a real iPhone, saving the CSV from an iPhone.

## Stage 3: what works
- Sign in with an emailed 6-digit code, sent by Cloudflare from sagapulse.shotpulse.app. The very first sign-in also needs the site password and becomes the family owner. If an email cannot go out, the code shows on the screen, but only on a phone that has given the site password.
- Face ID (or Touch ID, a fingerprint, Windows Hello) as a second way in: offered once after a code, or in Settings. It belongs to one web address, so everyone turns it on again on the live site.
- Only invited addresses can sign in. A stranger gets the same answer as family, and no email.
- One library for each person. Children without email sit under a parent, and a phone can be kept to one child's library.
- Phones stay in step, field by field: two phones that change the same book with no signal both keep their work. Undo works across phones.
- Books saved before signing in are offered: add them to my library, or leave them out.
- Backup: a dated copy each day something changes (newest 10), 10 more by hand, restore only what is missing or go back exactly, both with Undo. Copies in a file too.
- The updater leaves the saved offline page alone, so losing signal in the middle of an update no longer stops the app from opening.
- Tested with made-up people: server and accounts, every new screen at phone and computer size, light and dark, up to Largest text, several phones at once, updating from the Stage 2 version with books on the phone, 1,000 books and 1,000 movies.
- Tried on the real test database with a made-up person, deleted afterwards: saving 1,500 fields, newest wins, the daily copy, and a real Dune lookup on the new server.
- Not tested on a real iPhone: signing in, the code filling itself in, saving and opening the backup file, two real phones, days offline, Face ID itself (tested with a pretend one), and a real sign-in email arriving.

## Stage 2: what works
- Home (reading now, next up), Library (search, filters, sort, covers or list, select several), Series (check-off, "I've read them all", "Add the rest to my list", own series, reorder, fix), Add (search, barcode, by hand), item page, tags, Settings. Undo on every change. Movies side says "coming soon".
- Works with no signal. Lookups need signal.
- Safari and the Home Screen app keep separate libraries until you sign in on both.
- Checked with real lookups on the test server: search, the Dungeon Crawler Carl series list, a Dune barcode and a cover.
- Tested with made-up answers: rules, library, server, proof page, every screen at phone sizes and computer size, upright and sideways, light and dark, up to Largest text, and 1,000 books plus 1,000 movies.
- Not tested on a real iPhone: the camera inside the new Add page, notch and home bar, the date picker, covers offline over days.

## Stage 1 results (goal: 9 in 10)
| | First run | After fixes, with 8 more series and 12 more titles |
|---|---|---|
| Book series fully right | 11 of 12 | 16 of 16 |
| Book tags right | 45 of 47 | 64 of 67 |
| Movie series fully right | 7 of 10 | 11 of 14 |
| Movie tags right | 49 of 51 | 69 of 70 |
| Different copies, one book | 3 of 3 | 3 of 3 |

- Of the 8 added series, 7 were right the first time. The Wheel of Time lacked book 4 until a fix.
- With Wikidata as a second source (Dec 24 2026, 5 more series): 17 of 19 movie series fully right, against 16 of 19 with TMDB alone. The Hunger Games and James Bond are now right. Still wrong: Home Alone (newest missing, but offered) and The Lord of the Rings (was right, now has 1 extra film).
- With TMDB alone, the movie series that fail: The Hunger Games (2 newest missing), Home Alone (2 newest missing), James Bond (1 extra film).
- Movie plan (approved, for Stage 5): keep TMDB, check it against Wikidata, offer same-name movies it leaves out ("Might belong too", finds all 4 missing ones), and let people add or remove movies, with those changes kept forever.
- The reference lists: newest entries of Reacher, Murderbot, Dungeon Crawler Carl, The Expanse, Dog Man and Wimpy Kid were checked online on Dec 24 2026, and the Shrek 5 date. The other lists were written from general knowledge.
- Barcode scan: worked on the owner's iPhone.

## Waiting on the owner
- Say yes to merging Stage 4, then try it with a real Goodreads file.
- Try sign-in on the iPhone: emailed code, Face ID, then a second phone or computer.

## Decided
- Name SagaPulse, logo 2 (half book, half film). Separate family libraries; kids without email sit under a parent. Humour is books only. 34 starting tags.
- An undated book numbered after the last dated one shows as Coming.
- Sign-in emails go through Cloudflare, not Resend. Free: 3,000 a month and 200 a day, shared with the other apps. SagaPulse stops itself at 40 a day.
- The GitHub webhook is skipped for now. The 5-minute check is enough.
- The public page for sagapulse.shotpulse.app is written (`source/workers/site.mjs`) but not set up. It waits for the live site.

## Next
- Stage 5, the movies side, as in the brief, at medium effort. Goal, year page, picks, export and lending already work by side; the import, "Do I own this?" and the number lookups are books only. Next build sp-<date>a (or h on Dec 24), loader s8, updater u4.
