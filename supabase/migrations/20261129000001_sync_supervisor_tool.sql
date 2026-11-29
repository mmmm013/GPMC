-- Music supervisor tool (gputnammusic.com/sync). GD, 2026-11-29: "yes, build it that way."
-- Accounts, team seats, saved lists and license requests. Read and written only by the server with the
-- service role: row level security is on and no policy is granted, so the public keys reach nothing here.
-- NOT APPLIED by the build that added it. Apply it before SYNC_TOOL is turned on. Safe to run twice.

create table if not exists public.sync_accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  owner_email text not null,
  plan text not null check (plan in ('solo', 'team', 'studio')),
  billing_interval text not null check (billing_interval in ('month', 'year')),
  seats int not null check (seats > 0),
  stripe_customer_id text,
  stripe_subscription_id text unique,
  stripe_checkout_session_id text unique,
  status text not null default 'incomplete',
  trial_end timestamptz,
  current_period_end timestamptz,
  status_checked_at timestamptz
);

create table if not exists public.sync_members (
  account_id uuid not null references public.sync_accounts (id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null default 'member' check (role in ('owner', 'member')),
  added_at timestamptz not null default now(),
  primary key (account_id, email)
);
-- One account per person: an email belongs to one supervisor account at a time.
create unique index if not exists sync_members_email_once on public.sync_members (email);

create table if not exists public.sync_lists (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  account_id uuid not null references public.sync_accounts (id) on delete cascade,
  owner_email text not null,
  name text not null check (char_length(name) between 1 and 80),
  shared boolean not null default false
);

create table if not exists public.sync_list_items (
  id bigint generated always as identity primary key,
  list_id uuid not null references public.sync_lists (id) on delete cascade,
  track_id text not null,
  label text,
  start_sec numeric,
  end_sec numeric,
  added_by text not null,
  added_at timestamptz not null default now()
);

create table if not exists public.sync_license_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null default 'license' check (kind in ('license', 'pull')),
  account_id uuid references public.sync_accounts (id) on delete set null,
  plan text,
  priority boolean not null default false,
  email text not null,
  name text,
  company text,
  project text,
  use_type text,
  territory text,
  term text,
  budget_range text,
  track_id text,
  track_title text,
  start_sec numeric,
  end_sec numeric,
  notes text,
  status text not null default 'new'
);

alter table public.sync_accounts enable row level security;
alter table public.sync_members enable row level security;
alter table public.sync_lists enable row level security;
alter table public.sync_list_items enable row level security;
alter table public.sync_license_requests enable row level security;

-- One-time sign-in links (lib/sync/session.ts): join links from an account owner (14 days) and links made
-- on a signed-in device for another device (30 minutes). Only the sha256 of a link is stored.
create table if not exists public.sync_sign_in_links (
  token_hash text primary key,
  kind text not null check (kind in ('invite', 'device', 'recovery')),
  email text not null check (email = lower(email)),
  account_id uuid not null references public.sync_accounts (id) on delete cascade,
  created_by text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table public.sync_sign_in_links enable row level security;

-- License requests and custom pulls are queued to reachus@gputnammusic.com through the outbox, where this
-- database has one (k-kut's project does; gputnammusic.com's own project, tlbqzzhhypixfbejoucr, does not, and
-- there the request is stored in sync_license_requests only). Its kind check is widened by these two kinds;
-- every kind already allowed stays.
do $$
begin
  if to_regclass('public.email_outbox_v1') is not null then
    alter table public.email_outbox_v1 drop constraint if exists email_outbox_v1_kind_check;
    alter table public.email_outbox_v1 add constraint email_outbox_v1_kind_check
      check (kind = any (array['buyer_receipt_element', 'buyer_receipt_video', 'buyer_receipt_atmosphere', 'save_the_date_reminder',
                               'anniversary_invite', 'anniversary_delivery', 'sync_license_request', 'sync_custom_pull']));
  end if;
end $$;
