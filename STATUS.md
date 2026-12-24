# Status

**Stage 3, sign-in, separate libraries, sync and backup: built and tested on branch `claude/project-thread-11sqdo`, Dec 24 2026.** The page waits for the owner's yes to merge, which puts it on the test site. Stages 1 and 2 are done.

## Installed (seen Dec 24 2026)
| What | Version | How to check |
|---|---|---|
| Test site page, Worker `sagapulsetest` | sp-20261224d (Books v0.4) | Settings, Version |
| Test site page waiting for the yes | sp-20261224e (Books v0.5) | same |
| Test site server | loader s5, commit 3f0cd85 | `/api/health` |
| Updater `sagapulse-updater` | u2, checks main every 5 minutes | `/api/health` |

No live site.

## Stage 3: what works
- Sign in with an emailed 6-digit code. The very first sign-in also needs the site password and becomes the family owner. Until email is switched on, the code shows on the screen, but only on a phone that has given the site password.
- Only invited addresses can sign in. A stranger gets the same answer as family, and no email.
- One library for each person. Children without email sit under a parent, and a phone can be kept to one child's library.
- Phones stay in step, field by field: two phones that change the same book with no signal both keep their work. Undo works across phones.
- Books saved before signing in are offered: add them to my library, or leave them out.
- Backup: a dated copy each day something changes (newest 10), 10 more by hand, restore only what is missing or go back exactly, both with Undo. Copies in a file too.
- The updater leaves the saved offline page alone, so losing signal in the middle of an update no longer stops the app from opening.
- Tested with made-up people: server and accounts, every new screen at phone and computer size, light and dark, up to Largest text, several phones at once, updating from the Stage 2 version with books on the phone, 1,000 books and 1,000 movies.
- Tried on the real test database with a made-up person, deleted afterwards: saving 1,500 fields, newest wins, the daily copy, and a real Dune lookup on the new server.
- Not tested on a real iPhone: signing in, the code filling itself in, saving and opening the backup file, two real phones, days offline. No real email has been sent.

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
- Yes to merge the Stage 3 pull request.
- Yes or no to real sign-in emails from the test site, and the Resend key as the secret `RESEND_API_KEY` on `sagapulsetest`.
- Then try it on the iPhone.

## Decided
- Name SagaPulse, logo 2 (half book, half film). Separate family libraries; kids without email sit under a parent. Humour is books only. 34 starting tags.
- An undated book numbered after the last dated one shows as Coming.
- The GitHub webhook is skipped for now. The 5-minute check is enough.
- The public page for sagapulse.shotpulse.app is written (`source/workers/site.mjs`) but not set up. It waits for the live site.

## Next
- Stage 4, as in the brief, at medium effort. Next build sp-<date>a, loader s6, updater u3.
