-- "Recognize a hero" (gputnammusic.com/heroes/recognition). GD, 2026-11-29: MIP1 was "supposed to be nurses,
-- doctors, police, ambulance, whatever" -- the heroes audience, apart from music supervisors.
-- Until now the story form on /heroes said "received" and saved nothing. Stories are kept here, read only by the
-- server (row level security on, no policy), and never shown publicly. No ID, badge or verification: a trust system.
create table if not exists public.hero_recognitions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  from_name text not null check (char_length(from_name) between 1 and 120),
  hero_name text not null check (char_length(hero_name) between 1 and 120),
  category text not null check (category in ('medical', 'first_responder', 'military', 'educator', 'other')),
  story text not null check (char_length(story) between 1 and 4000),
  -- Optional, on trust (GD, 2026-11-29: "generally we go on a trust system for heroes"). Never shown publicly.
  work_place text check (work_place is null or char_length(work_place) <= 300),
  status text not null default 'new'
);
alter table public.hero_recognitions enable row level security;
