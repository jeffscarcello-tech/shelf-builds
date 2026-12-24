# Status

**Stage 2, books app: built and tested on branch `claude/project-thread-984rx1`, Dec 24 2026.** It waits for the owner's yes to merge, which puts it on the test site. Stage 1 (proof page) is done.

## Installed (seen Dec 24 2026)
| What | Version | How to check |
|---|---|---|
| Test site page, Worker `sagapulsetest` | sp-20261224c (Stage 1 proof v0.3) | Settings, Version |
| Test site page waiting for the yes | sp-20261224d (Books v0.4) | same |
| Test site server | loader s4, commit aeee306 | `/api/health` |
| Updater `sagapulse-updater` | u1, checks main every 5 minutes | `/api/health` |

No live site.

## Stage 2: what works
- Home (reading now, next up), Library (search, filters, sort, covers or list, select several), Series (check-off, "I've read them all", "Add the rest to my list", own series, reorder, fix), Add (search, barcode, by hand), item page, tags, Settings. Undo on every change. Movies side says "coming soon".
- Works with no signal. Lookups need signal.
- The library is on one phone only until Stage 3. Safari and the Home Screen app keep separate libraries.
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
- Yes to merge the Stage 2 pull request.
- Then try the app on the iPhone.

## Decided
- Name SagaPulse, logo 2 (half book, half film). Separate family libraries; kids without email sit under a parent. Humour is books only. 34 starting tags.
- An undated book numbered after the last dated one shows as Coming.
- The GitHub webhook is skipped for now. The 5-minute check is enough.
- The public page for sagapulse.shotpulse.app is written (`source/workers/site.mjs`) but not set up. It waits for the live site.

## Next
- Stage 3: email sign-in, separate libraries, sync, backup and restore. Remind the owner to switch to high effort first. Next build sp-<date>a, loader s5.
