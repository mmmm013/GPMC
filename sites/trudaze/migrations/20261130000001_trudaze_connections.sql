-- TruDaze panel (the home-screen app at /app): connected accounts.
-- Apply by hand, in TruDaze's own Supabase project (SQL editor). Never automatically.
-- Kept OUT of supabase/migrations on purpose: that folder auto-applies on some branch pushes.
--
-- What is stored, and only this:
--   owner              a random id from the person's own cookie (not an address)
--   provider           'microsoft' (Outlook mail and calendar, read only)
--   label_enc          (retired 2026-12-17: always null; see 20261217000001_trudaze_privacy_words.sql)
--   refresh_token_enc  the account's refresh token, sealed with AES-256-GCM
-- No mail, no calendar, no drafts, no bodies. The seal needs both the server's TRUDAZE_SECRET
-- and the person's own key from their phone's cookie; neither is ever in the database.

create table if not exists public.trudaze_connections (
  id                 text primary key,
  owner              text not null,
  provider           text not null check (provider in ('microsoft', 'google')),
  label_enc          text not null,
  refresh_token_enc  text not null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists trudaze_connections_owner_idx on public.trudaze_connections (owner);

-- Only the server (service role) may touch this table. No policies = no access for the
-- public (anon) key the marketing page uses for the waitlist.
alter table public.trudaze_connections enable row level security;
revoke all on public.trudaze_connections from anon, authenticated;
