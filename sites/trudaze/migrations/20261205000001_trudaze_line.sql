-- TruDaze private line: one friend and Greg (api/_lib/line.js).
-- NOT APPLIED. Apply by hand, once, in the Supabase SQL editor (project tlbqzzhhypixfbejoucr).
-- Kept OUT of supabase/migrations on purpose: that folder auto-applies on some branch pushes.
--
-- The server holds only the project's publishable (anon) key. Both tables are locked to everyone;
-- anon can only call the four functions below, and each one checks the link first.
--
-- Before running, replace the two placeholders at the bottom with the sha256 (hex) of each link code:
--   printf %s '<the link code>' | sha256sum
-- The codes themselves are never stored, only their hashes.
--
-- What is stored, and only this:
--   trudaze_line_links  token_sha256, side ('friend' | 'owner'), line
--   trudaze_line_notes  line, kind ('vision' | 'note'), author ('friend' | 'owner'), body_enc, created_at
-- body_enc is sealed with AES-256-GCM on the server; the key lives only in TRUDAZE_LINE_SECRET,
-- so the database holds ciphertext only. The friend can erase every row himself (DELETE, not hidden).

-- 1. Tables -----------------------------------------------------------------------------------

create table if not exists public.trudaze_line_links (
  token_sha256  text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  side          text not null check (side in ('friend', 'owner')),
  line          text not null default 'line-1',
  created_at    timestamptz not null default now()
);

create table if not exists public.trudaze_line_notes (
  id          uuid primary key default gen_random_uuid(),
  line        text not null,
  kind        text not null check (kind in ('vision', 'note')),
  author      text not null check (author in ('friend', 'owner')),
  body_enc    text not null check (length(body_enc) <= 8000),
  created_at  timestamptz not null default now()
);

create index if not exists trudaze_line_notes_line_idx on public.trudaze_line_notes (line, created_at);

-- RLS on, no policies: nobody reads or writes these tables directly (anon, authenticated).
alter table public.trudaze_line_links enable row level security;
alter table public.trudaze_line_notes enable row level security;
revoke all on public.trudaze_line_links from public, anon, authenticated;
revoke all on public.trudaze_line_notes from public, anon, authenticated;

-- 2. Functions (SECURITY DEFINER: they run as the owner, so only they can reach the tables) ---

-- Which side a link opens: 'friend', 'owner', or null.
create or replace function public.trudaze_line_side(p_token text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select l.side
  from public.trudaze_line_links l
  where p_token ~ '^[A-Za-z0-9_-]{22,64}$'
    and l.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  limit 1;
$$;

-- Everything on the link's line, oldest first: { side, notes: [...] }, or null for a wrong link.
create or replace function public.trudaze_line_read(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_side text;
  v_line text;
begin
  select l.side, l.line into v_side, v_line
  from public.trudaze_line_links l
  where p_token ~ '^[A-Za-z0-9_-]{22,64}$'
    and l.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if v_side is null then return null; end if;
  return jsonb_build_object(
    'side', v_side,
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'author', n.author, 'body_enc', n.body_enc, 'at', n.created_at) order by n.created_at)
      from (select * from public.trudaze_line_notes where line = v_line order by created_at limit 2000) n
    ), '[]'::jsonb)
  );
end;
$$;

-- Add a note. Vision notes: the friend only. Line notes: either side. Returns true when stored.
create or replace function public.trudaze_line_add(p_token text, p_kind text, p_body_enc text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_side text;
  v_line text;
begin
  select l.side, l.line into v_side, v_line
  from public.trudaze_line_links l
  where p_token ~ '^[A-Za-z0-9_-]{22,64}$'
    and l.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if v_side is null then return false; end if;
  if p_kind not in ('vision', 'note') then return false; end if;
  if p_kind = 'vision' and v_side <> 'friend' then return false; end if;
  if p_body_enc is null or p_body_enc !~ '^v1\.' or length(p_body_enc) > 8000 then return false; end if;
  insert into public.trudaze_line_notes (line, kind, author, body_enc) values (v_line, p_kind, v_side, p_body_enc);
  return true;
end;
$$;

-- Erase every note on the line, for good. The friend only; the owner cannot erase.
create or replace function public.trudaze_line_erase(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_side text;
  v_line text;
begin
  select l.side, l.line into v_side, v_line
  from public.trudaze_line_links l
  where p_token ~ '^[A-Za-z0-9_-]{22,64}$'
    and l.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if v_side is distinct from 'friend' then return false; end if;
  delete from public.trudaze_line_notes where line = v_line;
  return true;
end;
$$;

-- 3. Grants: execute for anon only ------------------------------------------------------------

revoke all on function public.trudaze_line_side(text) from public, anon, authenticated;
revoke all on function public.trudaze_line_read(text) from public, anon, authenticated;
revoke all on function public.trudaze_line_add(text, text, text) from public, anon, authenticated;
revoke all on function public.trudaze_line_erase(text) from public, anon, authenticated;
grant execute on function public.trudaze_line_side(text) to anon;
grant execute on function public.trudaze_line_read(text) to anon;
grant execute on function public.trudaze_line_add(text, text, text) to anon;
grant execute on function public.trudaze_line_erase(text) to anon;

-- 4. The two links (replace the placeholders with the sha256 hex of each link code) ------------

insert into public.trudaze_line_links (token_sha256, side, line) values
  ('<FRIEND_SHA256>', 'friend', 'line-1'),
  ('<OWNER_SHA256>',  'owner',  'line-1');
