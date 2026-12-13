-- TruDaze panel (the home-screen app at /app): connected accounts.
-- Apply by hand, in TruDaze's own Supabase project (SQL editor). Never automatically.
-- Kept OUT of supabase/migrations on purpose: that folder auto-applies on some branch pushes.
--
-- What is stored, and only this:
--   owner              an opaque id for the owner (HMAC of his address; not the address)
--   provider           'microsoft' (Outlook mail and calendar, read only)
--   label_enc          the account's address, sealed with AES-256-GCM (shown in Settings)
--   refresh_token_enc  the account's refresh token, sealed with AES-256-GCM
-- No mail, no calendar, no drafts, no bodies. The key lives only in the server's
-- TRUDAZE_SECRET environment variable, never in the database.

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
