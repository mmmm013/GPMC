# trudaze.com

Static site for TruDaze (Vercel project `trudaze`, output directory `src`). Not part of the gputnammusic.com build.

- `src/manifest.webmanifest` — `start_url` is `/app/`: the icon on the home screen opens the app below, not the home page. iPhone reads the manifest only when the icon is added, so an icon added before this change must be removed and added again.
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

## The home-screen app (`/app/`)

GD, 2026-12-13: "I expected to see something with the freaking weather and stuff like that, events and everything." · "Where's the freaking setup?"

- **First open: setup, one question per screen** (Step 1 of 5 to Step 5 of 5, each with Back): first name; town for the weather (Normal, Illinois by default, "Use where I am", or type a town); connect the calendar (Outlook) or "Skip for now"; connect the email the same way; "You're set". Answers are kept on the phone only (localStorage `tdz-setup`). "Set up again" is on the Today screen.
- **Then the Today screen:** "Good afternoon, {name}." and the date; the weather now, today's high and low, and the next 3 days (Open-Meteo, no key, called from the phone); today's calendar; "Who needs you today" (mail from real people); "Around Bloomington-Normal this week" (the Town of Normal's public iCalendar feeds, through `api/local.js`; shown only for a town within 30 km of Normal, left out when the feeds cannot be read). Nothing is ever made up: until Outlook is connected, the calendar and mail places show a calm "Connect your calendar" / "Connect your email" card.
- **Body today (on the Today screen):** "Rough day" (one tap, toggles for today), "Mark where" (a plain SVG front and back outline with 22 tappable spots, then one-tap symptom chips and optional "What helped" chips; the ready-made chips are general, and "+ Add my own" under each group keeps his own words on the phone only, removable by holding the chip down or from Settings), and "History" (a month strip with a dot sized by that day's marks and rough days outlined; 30- and 90-day counts; "Show my doctor", a printable page with the date range, the body shaded by how many days each spot was marked, and plain counts). Kept on the phone only (localStorage `tdz-body`), never sent; "Delete my body history" is in Settings. A day is the phone's local date, so it rolls over at local midnight. Rules in `src/app/lib.js` (`TDZ.Body`), screens in `src/app/app.js`. Promises A5 and A6; `tests/body-browser.test.mjs` drives it in Chromium and checks every request (skipped where Playwright is not installed).
- **Only the owner's data, only for the owner.** Calendar and mail come from `/api/today`, which answers only a signed-in owner (an address in `TRUDAZE_OWNER_EMAILS`); everyone else gets `{ signedIn: false }`. The setup and weather hold nothing private and work for whoever has the app.
- **Read only.** Microsoft is asked for `Mail.Read` and `Calendars.Read` only. There is no send, draft or reply code in this app.
- Files: `src/app/` (index.html, app.css, lib.js: the plain rules, app.js: the screens); `api/today.js`, `api/local.js`, `api/auth/start.js`, `api/auth/callback.js`, `api/disconnect.js`, `api/signout.js`, `api/auth/demo.js` (local only); `api/_lib/` crypto, http, session, store, providers, triage, today, local, demo. Promises and proofs: [`PROMISES.md`](PROMISES.md) (A1 to A4), `tests/app.test.mjs`.
- Local preview with a pretend account: `npm run dev:app`, then http://localhost:4318/app/ (and /api/auth/demo to pretend Outlook is connected).

### To switch calendar and mail on (Vercel project `trudaze`; values never in this repo)

1. Microsoft Entra (portal.azure.com, App registrations, New registration): name "TruDaze"; account types "any organizational directory and personal Microsoft accounts" (or single tenant, then set `MS_TENANT`); redirect URI, platform Web: `https://trudaze.com/api/auth/callback`. Under API permissions add Microsoft Graph, delegated: `openid`, `email`, `profile`, `offline_access`, `User.Read`, `Mail.Read`, `Calendars.Read` (grant admin consent for the business tenant if asked). Under Certificates & secrets, make a client secret.
2. Environment variables: `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT` (optional), `TRUDAZE_SECRET` (32+ random characters), `TRUDAZE_OWNER_EMAILS` (the owner's Outlook address), `TRUDAZE_BASE_URL` (`https://trudaze.com`), `SUPABASE_URL` (already set), `SUPABASE_SERVICE_ROLE_KEY` (used only by `api/_lib/store.js`).
3. Apply `migrations/20261130000001_trudaze_connections.sql` by hand in TruDaze's own Supabase.
