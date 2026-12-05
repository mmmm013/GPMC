# trudaze.com

Static site for TruDaze (Vercel project `trudaze`, output directory `src`). Not part of the gputnammusic.com build.

- `src/index.html` — the home page, with "Add TruDaze to your phone": one tap on Android (manifest + `sw.js`), the 3 steps on iPhone (`install.js`).
- `vercel.json` — trudaze.com/christmas redirects permanently to https://www.k-kut.com/christmas. GD, 2026-12-02: "Move it." The Christmas Morning TUG belongs on the song store, not on TruDaze.
- Icons: `apple-touch-icon.png` (iPhone home screen), `favicon.ico`, `icon-192.png`, `icon-512.png`.

## The private line (`/l/<token>`)

One friend and Greg, each on his own unguessable link. No account, no password, no app, not indexed, linked from nowhere. Any other `/l/…` is a 404.

- `api/line-page.js` serves the page; `api/line.js` reads, adds and erases notes; `api/_lib/line.js` holds the locks and the store; `src/line/` holds the page's CSS and JS.
- Notes are sealed (AES-256-GCM, key in `TRUDAZE_LINE_SECRET`) before they reach our own Supabase. The server holds only the publishable (anon) key. Both tables are locked (RLS, no policies); anon can only call four SECURITY DEFINER functions, which check the sha256 of the link code against `trudaze_line_links` and enforce the sides (`migrations/20261205000001_trudaze_line.sql`, applied by hand).
- Nothing personal is in this public repo: the friend's name is an environment variable, and the link codes exist only as hashes in the database.
- Local preview: `npm run dev:line`. Tests: `npm test`.
