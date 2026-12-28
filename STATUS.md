# Status

**v1.5 (sp-20261228a): suggestions while typing, misspelled titles, and similar books and movies, all asked for by the owner. For the test site first. The live site stays on v1.4 until the owner's yes. Dec 28 2026 (Winnipeg).**

## Installed
| What | Version | How to check |
|---|---|---|
| Test site page, Worker `sagapulsetest` | sp-20261228a (Books and Movies v1.5), once it is on main | Settings, Version |
| Test site server | loader s12, works with the older page too | `/api/health` |
| Live site page, Worker `sagapulse`, sagapulse.shotpulse.app | sp-20261225d (Books and Movies v1.4) | Settings, Version |
| Live site server | loader s11 (Dec 25 files). It must get s12 before the v1.5 page goes live | `/api/health` |
| Updater `sagapulse-updater` | u4, checks main every 5 minutes: `test/` for the test site, `live/` for the live one | `/api/health` |

The live site changes only when `live/` changes on main, and that needs the owner's yes. Copy the tested `test/` files there, unchanged. Its server is updated by hand, with the same files as the test one.

## Suggestions, misspellings and similar titles (v1.5)
- Add: a list shows under the search box from 2 letters (own library, works with no signal) and 3 letters (titles, series and, for books, authors). Tapping one opens it. While filling a series, it offers the book to add to it.
- A small misspelling still finds the title, in the list, with Search, in Library and in Do I own this. A corrected search says "Showing results for".
- The bottom of every book and movie page lists similar ones: 5, then Show more, up to 12. + adds one to the want list. Left out: the rest of the same series, and what is already read, watched or given up on.
- Movies can't be searched by director: TMDB is asked for titles and series only.
- Checked with the real sources on the test server on Dec 28 2026: "harry poter", similar books for Harry Potter, and for movies the counts only (a misspelled title corrected, suggestions, 12 similar).
- Hardcover allows 5,000 questions a day. A list while typing costs 1, similar books 1 to 3, both kept for days on the server.
- Not tested: a real iPhone.

## Sorting and Libby (v1.4)
- Sort by now says so on the box. Library: newest or oldest added, title both ways, author or director, best rated, last read or watched, newest or oldest year. Series tab: started first (as before), name, newest added, fewest left, last read or watched. A family shelf: newest or oldest added, title, author. Remembered on the phone; Library and Series keep one choice for each side.
- Find in Libby, on a book's page beside Find at my library, opens libbyapp.com/search/winnipeg/search/query-<title and last name>/page-1. Checked on Dec 25 2026: the library's own link (guides.wpl.winnipeg.ca/od) leads to libbyapp.com/library/winnipeg, and a search for Dune showed its copies. No card number or PIN is asked for or kept.
- Page only, so both servers stay on loader s11.
- Not tested: a real iPhone, and whether the link opens the Libby app or its website there.

## The ✕ in search boxes (v1.3.2)
- In all five: Add, Library, Do I own this?, a family shelf and Help, Books and Movies. It shows only when something is typed, and the keyboard stays up. On Add, the results stay until the next search.
- One function makes every search box: `sbox` in app.js. Page only, so both servers stay on loader s11.
- Not tested: a real iPhone.

## Layout check (v1.3.1)
- Every screen, pop-up and message, Books and Movies, was measured from a small phone (320 px) to a computer, upright and sideways, light and dark, with a notch and home bar, with normal data and with very long names, lots of items and Largest text. The pictures were looked at too.
- Fixed: messages could lie on the buttons of an open pop-up (now above it) and grow taller than the screen; long page names were cut off on small phones; a box was drawn around some page titles; covers showed under the Select several buttons; My note showed only its first words (now all of it); the tick covered the title on plain covers; pop-ups were squeezed when the phone is sideways; the sort choice was cut off in larger text; the links to Goodreads and Letterboxd were hard to tap; words broke in the middle in Largest text.
- Page only, so both servers stay on loader s11.
- Not tested: a real iPhone (the keyboard over a box, the Home Screen app's height, how a swipe feels).

## Stage 10: Borrow, don't buy (v1.3)
- A new switch on the family shelf, Books side: Owned books. Off until a person, or a child's parent, turns it on. It shares the books marked I own it, and whether each is paper, ebook or audio. Never who one is lent to, and never a title kept off the family shelf.
- A book's page and Do I own this? (typing or scanning) then say "Sam owns it on paper. Ask before you buy." Another edition, or a book typed in by hand, is matched too.
- It never claims nobody owns a book, only that nobody is sharing a copy. With no signal it says it could not check.
- Nothing shows while nobody in the family shares what they own. Nothing of someone else's is saved on the phone. A list turned off can still show for up to a minute on a phone that has the app open.
- Books only. Movies on disc could get the same if asked.
- Tested: every suite, every new screen at all sizes, light and dark, up to Largest text, and 150 random libraries where the server and the app must agree. Not tested: a real iPhone, two real people sharing.

## Stage 9: the family shelf (v1.2)
- Each person turns on, list by list, what the family may see: Reading, Want to Read, Read, Want to Watch, Watched. Everything is off at first. A parent chooses for a child; a phone kept to a child's library can look but not change it.
- Others see title, author, year, cover and which shared list it is on. Never ratings, notes, dates, tags, lending or Didn't Finish, and owning only through its own switch (Stage 10). "Everyone" is everyone on the family list, children too.
- Keep it off the family shelf, on every book and movie, hides one title. It stays hidden after removing and adding it again, and after going back to an old copy.
- See it as the family does shows a person their own shelf through others' eyes. + puts someone's title on your own want list.
- The server decides, and nothing of someone else's is saved on the phone, so turning a list off works the next time it is opened (a shelf already open can stay up to a minute, or until it is used again). It needs a signal.
- Choices made for the owner, easy to change: each person chooses (rather than everyone sees everything), and ratings and notes always stay private.
- Tested: every suite, every new screen at all sizes, light and dark, up to Largest text, and 150 random libraries where the server and the app must agree. The shelf lookup was also run, read only, with a made-up person on the real test database, and is accepted there. Not tested: a real iPhone, two real people sharing.

## Stage 8: what works (v1.1)
- Badges, 28 on each side: how many read or watched (1 to 1,000), series finished or caught up, months in a row, a lot in one month, yearly goals, tags, decades, ratings, a second go, Christmas. Books only: one author, all three formats. Movies only: 3 hours long, watched with.
- A card on Home shows the newest and the closest. The page lists the earned ones with their day, then the rest, closest first, with how to earn them.
- A new badge shows above the normal message for a few seconds. No sound. Undo takes back the change and its badge together.
- A badge stays when a finished series gets a new book. Taking back the tick, date or book that earned it takes it away.
- Badges a library had already earned before this version show as Earned, with no day.
- Badges sync and are in the backup copies. No server change: loader s9 stays.
- Tested: every suite, every new screen at all sizes, light and dark, up to Largest text, 1,000 books. Not tested on a real iPhone.

## Stage 7: what works
- New in your series, on Home: books and movies of the owner's series that came out in the last 60 days, and ones announced since the last lookup. A number on the Home tab, a dot on the other side's button. ✕ puts one away on every phone, with Undo. No emails.
- Something out shows on its own day with no lookup. A new announcement can take up to two weeks, because lists are looked up weekly on the phone and kept a week on the server.
- Books with only a year, or a January 1 date, are never called out now, because the day is not known.
- Find at my library, on every book: opens the Winnipeg Public Library catalogue searching for the title and author. The app never sees a card number or PIN.
- No server change: both sites stay on loader s9.
- Tested: every suite, every new screen at all sizes, light and dark, up to Largest text.
- The library button works: tried by the owner on Dec 24 2026. Its site turns away automated visitors, so tests check the address only.

## Stage 6: what works
- Welcome card for somebody new: how to put the app on the Home Screen (iPhone, Android, computer), then four steps to get started. Never shown to anyone who is signed in or has a library. Help can show it again.
- Help: 14 topics, a search, works with no signal.
- About and credits: the logo, privacy in two lines, TMDB, JustWatch, Wikidata, Hardcover, Open Library and the barcode reader.
- Report a problem: two boxes, then an email with version, phone type and counts. No titles or names. The address is `CONTACT_EMAIL`, given only to signed-in people (loader s9).
- Full test pass on this build: every suite, every screen at 375, 393, 430 and 1280 px, upright and sideways, light and dark, up to Largest text.
- Not tested: a real iPhone, a real report email. The live address was not opened from here; the installed file was compared with the repo in the database.

## Stage 5: what works
- The Movies switch opens the same Home, Library, Series and Add as books. Statuses: Want to Watch, Watched, Didn't Finish.
- Series count what is out ("4 of 6 watched, 1 coming"), say "caught up" and never "complete" while more is coming. A movie with no release date is Coming. Release order at first; a person's own order is remembered, and either can be shown.
- Might belong too: movies the series list leaves out are offered. The answer, yes or no, is kept for good.
- The year shows everywhere, so remakes are never mixed up. A film with the same name as a book stays apart from it.
- Movie page: length, age rating (Canada's, or the US one marked as such), Watched with, disc or digital, and where to stream, rent or buy it in Canada (from JustWatch, asked fresh when a movie is opened).
- Pick a movie tonight: by chance, with limits for time, age rating and tag. Movies with an unknown length or rating are left out of those limits, and the page says how many.
- Letterboxd import: the zip as it is, or its CSV files. Same preview, "mine wins" and Undo as books. Export, goal and year page (with time watched) work for movies too.
- TMDB: credit and small logo in Settings. Its information is refreshed after 30 days and thrown away after 140 days on the phone; pictures go within 150 days. None of it is kept in a person's own records, apart from the title and year of movies they added.
- Choices made for the owner: moving a movie from Want to Watch to Watched, or ticking it on Home, dates it today; ticks inside a series are "date unknown"; Do I own this and lending stay books only.
- Tested with made-up movies: every new screen at phone and computer size, light and dark, up to Largest text, no signal, a source down, two phones, 1,000 books plus 1,000 movies, plus every older test.
- Not tested: a real iPhone, a real Letterboxd file.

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
- Home (reading now, next up), Library (search, filters, sort, covers or list, select several), Series (check-off, "I've read them all", "Add the rest to my list", own series, reorder, fix), Add (search, barcode, by hand), item page, tags, Settings. Undo on every change.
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
- Live site: add the secrets HARDCOVER_KEY, TMDB_KEY, ADMIN_PASSWORD and CONTACT_EMAIL to the Worker `sagapulse`, then be the first to sign in. Nobody can sign in before that.
- Move the library over: Save a file on the test site, Open a saved file on the live one. Turn on Face ID again there.
- Try a real Goodreads or Letterboxd file.

## Decided
- Name SagaPulse, logo 2 (half book, half film). Separate family libraries; kids without email sit under a parent. Humour is books only. 34 starting tags.
- An undated book numbered after the last dated one shows as Coming.
- Sign-in emails go through Cloudflare, not Resend. Free: 3,000 a month and 200 a day, shared with the other apps. SagaPulse stops itself at 40 a day.
- The GitHub webhook is skipped for now. The 5-minute check is enough.
- The separate public page is dropped: that address is now the app itself.

## Next
- v1.5 on the live site, after the owner's yes: server s12 first, then `live/`.
- Nothing else picked yet. Ideas offered before: TV shows, or use it for a while and fix what bugs the owner.
- When a page needs new server files, upload those to a site before its page is installed.
- Next names: build sp-<date>a (or b on Dec 28), loader s13, updater u5.
- Only if asked: a daily check of problem reports.
