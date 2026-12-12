# trudaze.com

Static site for TruDaze (Vercel project `trudaze`, output directory `src`). Not part of the gputnammusic.com build.

- `src/index.html` — the home page, with "Add TruDaze to your phone": one tap on Android (manifest + `sw.js`), the 3 steps on iPhone (`install.js`).
- `vercel.json` — trudaze.com/christmas redirects permanently to https://www.k-kut.com/christmas. GD, 2026-12-02: "Move it." The Christmas Morning TUG belongs on the song store, not on TruDaze.
- Icons: `apple-touch-icon.png` (iPhone home screen), `favicon.ico`, `icon-192.png`, `icon-512.png`.

## The private page (`/l/<token>`)

A page that belongs to one friend, on their own unguessable link. GD, 2026-12-05: "I just want it to be for them. They can invite me like I did with [the first friend]." · "The only decider is the owner, is the brain." No account, no password, no app, not indexed, linked from nowhere. Any other `/l/…` is a 404.

- **Theirs alone by default.** Greg has a link to each line too, but it shows only that the page exists until the friend taps **Invite Greg**. Invited, Greg can read the page and write in "You and Greg". **Stop sharing with Greg** hides it all again, any time. The database functions decide this, not the page: Greg's link gets no notes from the database unless the line is shared.
- **Solo pages.** A line marked `solo` (Greg's own page) has no second person: its one link opens it, an owner link on it opens nothing, and it cannot be shared.
- **The friend decides everything.** The page stores and shows exactly what was written (typed, or dictated with the phone's own keyboard microphone). It never suggests, ranks, rewrites or summarizes, and calls no outside service or AI.
- **Promises and their proof:** [`PROMISES.md`](PROMISES.md) lists every promise sentence on the page with the tests that prove it, and what the tests cannot prove. `npm test` fails if the page and that list drift apart.
- `api/line-page.js` serves the page; `api/line.js` reads, adds, shares and erases; `api/_lib/line.js` holds the seal and the store; `src/line/` holds the page's CSS and JS.
- Notes are sealed (AES-256-GCM, key in `TRUDAZE_LINE_SECRET`) before they reach our own Supabase. The server holds only the publishable (anon) key. All tables are locked (RLS, no policies); anon can only call the SECURITY DEFINER functions, which check the sha256 of the link code against `trudaze_line_links`.
- **Migrations, applied by hand, in order** (kept out of `supabase/migrations`, which auto-applies): `migrations/20261205000001_trudaze_line.sql`, then `migrations/20261205000002_trudaze_line_theirs_alone.sql`. Apply the second **before** deploying the page code that calls `trudaze_line_open` / `trudaze_line_share`. It starts every line NOT shared: notes written before it stay readable by their friend and become friend-only until that friend invites Greg.
- Nothing personal is in this public repo: friend names (`trudaze_lines.friend_name`) and line ids are set by an uncommitted UPDATE, and the link codes exist only as hashes in the database.
- Local preview: `npm run dev:line`. Tests: `npm test` (the SQL tests need Postgres server binaries; CI sets `TRUDAZE_REQUIRE_SQL_TESTS=1`).
