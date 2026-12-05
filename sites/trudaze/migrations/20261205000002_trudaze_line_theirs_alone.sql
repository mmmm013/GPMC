-- TruDaze private line, part 2: THEIRS ALONE BY DEFAULT.
-- NOT APPLIED. Apply by hand, once, in the Supabase SQL editor, AFTER 20261205000001_trudaze_line.sql,
-- and BEFORE the page code that calls trudaze_line_open / trudaze_line_share is deployed.
-- Kept OUT of supabase/migrations on purpose: that folder auto-applies on some branch pushes.
-- Additive: one new table, two new functions, three functions replaced in place. No column is dropped,
-- no note is changed or deleted, and trudaze_line_side is left exactly as it was.
--
-- What changes:
--   * Each line gets one row in trudaze_lines: the friend's first name (shown on Greg's side only) and
--     whether the friend has invited Greg (shared_with_owner). It starts false for every line.
--   * Greg's (owner) link no longer reads a line's notes unless the friend has invited him. Uninvited, it
--     learns only that the page exists (and the name he gave the line). It cannot add notes either.
--   * The friend alone can invite Greg and stop sharing, any time (trudaze_line_share).
--   * Erase (friend only) deletes every note on the line and also stops sharing.
--   * A line can be SOLO: a page with no second person (the owner's own page). Its friend link is its only
--     key; an owner link on a solo line opens nothing, and a solo line cannot be shared.
--
-- Notes written before this change: they stay exactly as they are and stay readable by their friend.
-- Because every line starts NOT shared, they become friend-only until that friend invites Greg; Greg's own
-- earlier notes are hidden from his link too until then. Inviting Greg shows him everything on the line,
-- old and new; stopping hides it again. Nothing is deleted by this file.
--
-- Names are NOT in this file (the repository is public). Set them with a separate, uncommitted UPDATE:
--   update public.trudaze_lines set friend_name = '<first name>' where line = '<line>';
-- A solo line (no second person) is made the same way, uncommitted:
--   insert into public.trudaze_lines (line, friend_name, solo) values ('<line>', '<first name>', true);
--   insert into public.trudaze_line_links (token_sha256, side, line) values ('<sha256 of its link>', 'friend', '<line>');

-- 1. One row per line ------------------------------------------------------------------------

create table if not exists public.trudaze_lines (
  line               text primary key,
  friend_name        text check (friend_name is null or length(friend_name) between 1 and 40),
  shared_with_owner  boolean not null default false,
  solo               boolean not null default false,
  shared_changed_at  timestamptz,
  created_at         timestamptz not null default now()
);

alter table public.trudaze_lines enable row level security;
revoke all on public.trudaze_lines from public, anon, authenticated;

-- Every line that already has a link gets its row, NOT shared.
insert into public.trudaze_lines (line)
select distinct l.line from public.trudaze_line_links l
on conflict (line) do nothing;

-- 2. Functions (SECURITY DEFINER, as before: only they reach the tables) -----------------------

-- What a link opens, before any note is read: { side, shared } for the friend,
-- { side, shared, name } for Greg. Null for a wrong link. The friend's side is never sent a name.
create or replace function public.trudaze_line_open(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_side text;
  v_line text;
  v_shared boolean;
  v_solo boolean;
  v_name text;
begin
  select l.side, l.line into v_side, v_line
  from public.trudaze_line_links l
  where p_token ~ '^[A-Za-z0-9_-]{22,64}$'
    and l.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if v_side is null then return null; end if;
  select x.shared_with_owner, x.solo, x.friend_name into v_shared, v_solo, v_name
  from public.trudaze_lines x where x.line = v_line;
  v_solo := coalesce(v_solo, false);
  v_shared := coalesce(v_shared, false) and not v_solo;
  if v_side = 'friend' then
    return jsonb_build_object('side', 'friend', 'shared', v_shared, 'solo', v_solo);
  end if;
  if v_solo then return null; end if;
  return jsonb_build_object('side', 'owner', 'shared', v_shared, 'name', v_name);
end;
$$;

-- Everything the link may see, oldest first. The friend: every note on the line, always.
-- Greg: every note on the line only while invited; otherwise an empty list.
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
  v_shared boolean;
  v_solo boolean;
  v_name text;
  v_notes jsonb;
begin
  select l.side, l.line into v_side, v_line
  from public.trudaze_line_links l
  where p_token ~ '^[A-Za-z0-9_-]{22,64}$'
    and l.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if v_side is null then return null; end if;
  select x.shared_with_owner, x.solo, x.friend_name into v_shared, v_solo, v_name
  from public.trudaze_lines x where x.line = v_line;
  v_solo := coalesce(v_solo, false);
  v_shared := coalesce(v_shared, false) and not v_solo;
  if v_side = 'owner' and v_solo then return null; end if;
  if v_side = 'owner' and not v_shared then
    return jsonb_build_object('side', 'owner', 'shared', false, 'name', v_name, 'notes', '[]'::jsonb);
  end if;
  v_notes := coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'author', n.author, 'body_enc', n.body_enc, 'at', n.created_at) order by n.created_at)
    from (select * from public.trudaze_line_notes where line = v_line order by created_at limit 2000) n
  ), '[]'::jsonb);
  if v_side = 'friend' then
    return jsonb_build_object('side', 'friend', 'shared', v_shared, 'solo', v_solo, 'notes', v_notes);
  end if;
  return jsonb_build_object('side', 'owner', 'shared', true, 'name', v_name, 'notes', v_notes);
end;
$$;

-- Add a note. Vision: the friend only. 'You and Greg' notes: the friend always; Greg only while invited.
create or replace function public.trudaze_line_add(p_token text, p_kind text, p_body_enc text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_side text;
  v_line text;
  v_shared boolean;
begin
  select l.side, l.line into v_side, v_line
  from public.trudaze_line_links l
  where p_token ~ '^[A-Za-z0-9_-]{22,64}$'
    and l.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if v_side is null then return false; end if;
  if p_kind is null or p_kind not in ('vision', 'note') then return false; end if;
  if p_kind = 'vision' and v_side <> 'friend' then return false; end if;
  if v_side = 'owner' then
    select x.shared_with_owner and not x.solo into v_shared from public.trudaze_lines x where x.line = v_line;
    if not coalesce(v_shared, false) then return false; end if;
  end if;
  if p_body_enc is null or p_body_enc !~ '^v1\.' or length(p_body_enc) > 8000 then return false; end if;
  insert into public.trudaze_line_notes (line, kind, author, body_enc) values (v_line, p_kind, v_side, p_body_enc);
  return true;
end;
$$;

-- Invite Greg (p_on true) or stop sharing (p_on false). The friend only. A solo line is never shared.
create or replace function public.trudaze_line_share(p_token text, p_on boolean)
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
  if v_side is distinct from 'friend' or p_on is null then return false; end if;
  if exists (select 1 from public.trudaze_lines x where x.line = v_line and x.solo) then return false; end if;
  insert into public.trudaze_lines (line, shared_with_owner, shared_changed_at) values (v_line, p_on, now())
  on conflict (line) do update set shared_with_owner = excluded.shared_with_owner, shared_changed_at = now();
  return true;
end;
$$;

-- Erase every note on the line, for good, and stop sharing. The friend only; Greg cannot erase.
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
  update public.trudaze_lines set shared_with_owner = false, shared_changed_at = now() where line = v_line;
  return true;
end;
$$;

-- 3. Grants: execute for anon only ------------------------------------------------------------

revoke all on function public.trudaze_line_open(text) from public, anon, authenticated;
revoke all on function public.trudaze_line_read(text) from public, anon, authenticated;
revoke all on function public.trudaze_line_add(text, text, text) from public, anon, authenticated;
revoke all on function public.trudaze_line_share(text, boolean) from public, anon, authenticated;
revoke all on function public.trudaze_line_erase(text) from public, anon, authenticated;
grant execute on function public.trudaze_line_open(text) to anon;
grant execute on function public.trudaze_line_read(text) to anon;
grant execute on function public.trudaze_line_add(text, text, text) to anon;
grant execute on function public.trudaze_line_share(text, boolean) to anon;
grant execute on function public.trudaze_line_erase(text) to anon;
