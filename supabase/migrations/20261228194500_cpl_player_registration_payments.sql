-- Independent CPL player identity, season registration and payment ledger.
create table if not exists public.cpl_player_profiles (
  firebase_uid text primary key,
  email text not null,
  full_name text not null,
  phone text,
  preferred_position text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists cpl_player_profiles_email_unique on public.cpl_player_profiles(lower(email));
create table if not exists public.cpl_player_season_registrations (
  id uuid primary key default gen_random_uuid(),
  player_uid text not null references public.cpl_player_profiles(firebase_uid) on delete cascade,
  season_id uuid not null references public.cpl_seasons(id) on delete restrict,
  team_id uuid not null references public.cpl_competition_teams(id) on delete restrict,
  fee_kes integer not null default 100 check(fee_kes >= 0),
  status text not null default 'pending_payment' check(status in ('pending_payment','paid','approved','rejected','withdrawn')),
  registered_at timestamptz not null default now(),
  paid_at timestamptz,
  unique(player_uid,season_id)
);
create index if not exists cpl_player_registrations_team_idx on public.cpl_player_season_registrations(team_id,season_id,status);
create table if not exists public.cpl_player_payments (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.cpl_player_season_registrations(id) on delete restrict,
  player_uid text not null references public.cpl_player_profiles(firebase_uid) on delete restrict,
  payer_uid text not null,
  payer_role text not null check(payer_role in ('player','coach')),
  amount_kes integer not null check(amount_kes=100),
  amount_subunits integer not null check(amount_subunits=10000),
  currency text not null default 'KES' check(currency='KES'),
  reference text not null unique,
  status text not null default 'pending' check(status in ('pending','paid','failed')),
  authorization_url text,
  paystack_transaction_id bigint,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists cpl_player_payments_player_idx on public.cpl_player_payments(player_uid,created_at desc);
alter table public.cpl_player_profiles enable row level security;
alter table public.cpl_player_season_registrations enable row level security;
alter table public.cpl_player_payments enable row level security;
revoke all on public.cpl_player_profiles,public.cpl_player_season_registrations,public.cpl_player_payments from anon,authenticated;
grant all on public.cpl_player_profiles,public.cpl_player_season_registrations,public.cpl_player_payments to service_role;
