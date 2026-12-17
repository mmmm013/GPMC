-- TruDaze: make the code match the privacy words (GD, 2026-12-17: "Yes, fix the code and switch on both").
-- Apply by hand, in TruDaze's own Supabase project (SQL editor), BEFORE deploying the code that stops
-- writing label_enc. Never automatically. Kept OUT of supabase/migrations on purpose.
--
-- 1. trudaze_connections no longer keeps the account's address (label_enc). Settings asks Microsoft
--    for it while it is open, and nothing keeps it. Existing values are cleared; no row is deleted.
-- 2. Every stored key is the phone-held seal (v2), the owner's too. The old seal (v1), which the
--    server's secret opened alone, can no longer be stored.
-- 3. The home page's "Leave your email" form is gone. Nobody can add to trudaze_waitlist from the
--    public key any more. Its rows are left exactly as they are (deleting them is GD's decision).

alter table public.trudaze_connections alter column label_enc drop not null;
update public.trudaze_connections set label_enc = null where label_enc is not null;

alter table public.trudaze_connections drop constraint if exists trudaze_connections_no_address;
alter table public.trudaze_connections add constraint trudaze_connections_no_address check (label_enc is null);

alter table public.trudaze_connections drop constraint if exists trudaze_connections_phone_key_only;
alter table public.trudaze_connections add constraint trudaze_connections_phone_key_only check (refresh_token_enc like 'v2.%');

drop policy if exists waitlist_insert_only on public.trudaze_waitlist;
revoke all on public.trudaze_waitlist from anon, authenticated;
