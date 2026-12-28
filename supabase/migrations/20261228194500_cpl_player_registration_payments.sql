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

-- Atomically mark the verified payment and its season registration as paid.
create or replace function public.complete_cpl_player_registration_payment(p_reference text,p_transaction_id bigint)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_payment public.cpl_player_payments%rowtype; v_registration public.cpl_player_season_registrations%rowtype;
begin
 select * into v_payment from public.cpl_player_payments where reference=p_reference for update;
 if not found then raise exception 'Player payment reference was not found.'; end if;
 if v_payment.status='paid' then return jsonb_build_object('already_paid',true,'registration_id',v_payment.registration_id); end if;
 if v_payment.status<>'pending' then raise exception 'This payment is not pending.'; end if;
 select * into v_registration from public.cpl_player_season_registrations where id=v_payment.registration_id for update;
 if not found then raise exception 'Player registration was not found.'; end if;
 if v_registration.status<>'pending_payment' then
   if v_registration.status in ('paid','approved') then raise exception 'The player registration has already been paid.'; end if;
   raise exception 'This player registration is not payable.';
 end if;
 update public.cpl_player_payments set status='paid',paid_at=now(),paystack_transaction_id=p_transaction_id where id=v_payment.id;
 update public.cpl_player_season_registrations set status='paid',paid_at=now() where id=v_registration.id;
 return jsonb_build_object('success',true,'registration_id',v_registration.id,'player_uid',v_registration.player_uid,'season_id',v_registration.season_id);
end;
$$;
revoke all on function public.complete_cpl_player_registration_payment(text,bigint) from public,anon,authenticated;
grant execute on function public.complete_cpl_player_registration_payment(text,bigint) to service_role;
