-- TruDaze private line: one friend and Greg (api/_lib/line.js).
-- NOT APPLIED. Apply by hand (Supabase SQL editor, project tlbqzzhhypixfbejoucr) once GD says yes.
-- Kept OUT of supabase/migrations on purpose: that folder auto-applies on some branch pushes.
--
-- What is stored, and only this:
--   line      which line ('line-1'); no names, no addresses
--   kind      'vision' (the friend's own ideas) or 'note' (the two-way line)
--   author    'friend' or 'owner'
--   body_enc  the words, sealed with AES-256-GCM; the key lives only in TRUDAZE_LINE_SECRET
-- The friend can erase every row himself (DELETE, not hidden).

create table if not exists public.trudaze_line_notes (
  id          uuid primary key default gen_random_uuid(),
  line        text not null,
  kind        text not null check (kind in ('vision', 'note')),
  author      text not null check (author in ('friend', 'owner')),
  body_enc    text not null,
  created_at  timestamptz not null default now()
);

create index if not exists trudaze_line_notes_line_idx on public.trudaze_line_notes (line, created_at);

-- Only the server (service role) may touch this table. No policies = no access for the
-- public (anon) key the home page uses for its waitlist.
alter table public.trudaze_line_notes enable row level security;
revoke all on public.trudaze_line_notes from anon, authenticated;
