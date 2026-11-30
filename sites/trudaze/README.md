# trudaze.com

Static site plus the TruDaze panel (Vercel project `trudaze`, root `sites/trudaze`, output directory `src`). Not part of the gputnammusic.com build.

- `src/index.html` — the home page, with "Add TruDaze to your phone": one tap on Android (manifest + `sw.js`), the 3 steps on iPhone (`install.js`).
- `src/christmas/index.html` — the Christmas Morning TUG page as it was live on 2026-11-30, plus the icon, manifest and Google (schema.org) tags in its head.
- Icons: `apple-touch-icon.png` (iPhone home screen), `favicon.ico`, `icon-192.png`, `icon-512.png`.

## The panel (version 1, one user: the owner)

`/app/` — "Who needs you today", "Say what you want done", a preview card ("Nothing goes out until you say yes."), and Settings with "Disconnect and delete everything". One screen at a time; the day, the time, and "You are on:" are always at the top; nothing moves or flashes.

- `src/app/` — the panel page (plain HTML, CSS, and JS; no framework, no build step).
- `api/` — Vercel server functions. `api/_lib/` is shared code, not routes.
  - `auth/start`, `auth/callback` — sign in and connect accounts with Microsoft 365 (Outlook mail and calendar) and Google (Gmail and Calendar), OAuth code flow with PKCE.
  - `today` — reads mail and calendar live, keeps nothing, returns people grouped with one suggested action each.
  - `draft` — turns what he said into a reply and a signed ticket naming exactly what "Yes" will send.
  - `send` — sends that ticket, and only that, from the right account.
  - `disconnect`, `signout`.
- `migrations/` — the one table (`trudaze_connections`). Applied by hand, never automatically.
- `tests/unit.test.mjs` (`npm test`) and `tests/panel.e2e.mjs` (iPhone 13 walk with Playwright against `npm run dev`, which uses pretend accounts).

### What is stored

Only `trudaze_connections`: an opaque owner id, the provider, and the account's address and refresh token, both sealed with AES-256-GCM. The key comes from `TRUDAZE_SECRET` and is never in the database. No mail, calendar, drafts, or bodies are ever written anywhere.

The wording step is plain rules by default and runs only on our server. It asks Claude only if `TRUDAZE_AI=on` and `ANTHROPIC_API_KEY` are both set; then the words he said and the subject line go to Anthropic for that one draft. Leave it off unless the owner says yes.

### Environment variables (Vercel project `trudaze`)

`TRUDAZE_SECRET`, `TRUDAZE_OWNER_EMAILS`, `TRUDAZE_BASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT` (optional), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`; optional `TRUDAZE_AI`, `ANTHROPIC_API_KEY`.

Redirect address for both Microsoft and Google: `https://trudaze.com/api/auth/callback`.
