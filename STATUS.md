# Status

**Stage 1, proof page: built and tested with made-up lookups. Real lookups wait for the keys.**

- Test site: Worker `sagapulsetest`, database `sagapulsetest`. Updater: `sagapulse-updater` (installs `test/` from main, checks every 5 minutes). No live site.
- Build sp-20261224a (Stage 1 proof v0.1), loader s1, updater u1.

## Waiting on the owner
- Add four secrets to the test Worker: `HARDCOVER_KEY`, `TMDB_KEY`, `ADMIN_PASSWORD`, `CONTACT_EMAIL`.
- Yes to merge to main, which puts the page on the test site.

## Next
- Read the real scores, report what was right, wrong or missing, then stop for the owner's OK. Pass mark: 9 in 10 series fully right, 9 in 10 suggested tags right.

## Decided
- Name SagaPulse, logo 2 (half book, half film). Separate family libraries; kids without email sit under a parent. Humour is books only. 34 starting tags.
- An undated book numbered after the last dated one shows as Coming (for example a book announced with no date).
- The GitHub webhook is skipped for now. The 5-minute check is enough.

## Not tested
- A real iPhone, real camera, or real answers from the sources.
